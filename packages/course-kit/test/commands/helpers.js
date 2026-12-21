/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll } from "vitest";
import { initWorkspace } from "../../lib/commands/init.js";

/** @type {string[]} */
const made = [];
afterEach(async () => {
	await Promise.all(made.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

// A git identity of the tests' own, so commits work on CI runners that have none, and no
// developer's global settings change the results.
/** @type {string} */
let home;
beforeAll(async () => {
	home = await mkdtemp(path.join(os.tmpdir(), "course-kit-git-"));
	const config = path.join(home, ".gitconfig");
	await writeFile(config, "[user]\n\tname = Test Teacher\n\temail = teacher@example.com\n[init]\n\tdefaultBranch = main\n[protocol \"file\"]\n\tallow = always\n");
	process.env.GIT_CONFIG_GLOBAL = config;
	process.env.GIT_CONFIG_NOSYSTEM = "1";
});
afterAll(() => rm(home, { recursive: true, force: true }));

/** A throwaway folder, removed after each test. */
export async function tempDir() {
	const dir = await mkdtemp(path.join(os.tmpdir(), "course-kit-commands-"));
	made.push(dir);
	return dir;
}

/** A new, empty workspace. */
export async function newWorkspace() {
	const root = await tempDir();
	await initWorkspace({ dir: root, name: "Test Teacher" });
	return root;
}

/** An empty bare repository on disk, standing in for GitHub. */
export async function bareRepo() {
	const dir = path.join(await tempDir(), "remote.git");
	execFileSync("git", ["init", "--quiet", "--bare", "--initial-branch=main", dir]);
	return dir;
}

/**
 * Runs git and returns its output.
 * @param {string} cwd
 * @param {...string} args
 */
export const gitOut = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

/**
 * A fake `fetch` that answers every request with one status and body.
 * @param {number} status
 * @param {unknown} [body]
 * @returns {typeof fetch & { calls: { url: string, init?: RequestInit }[] }}
 */
export function fakeFetch(status, body = {}) {
	/** @type {{ url: string, init?: RequestInit }[]} */
	const calls = [];
	const fn = async (/** @type {string | URL | Request} */ url, /** @type {RequestInit | undefined} */ init) => {
		calls.push({ url: String(url), init });
		return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
	};
	return Object.assign(fn, { calls });
}

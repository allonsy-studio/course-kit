/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { CORE, coreSpec, main, run, type Runner } from "../src/index.js";

/** The real core package in this repository, installed by the fake package manager. */
const CORE_DIR = fileURLToPath(new URL("../../course-kit/", import.meta.url));

const made: string[] = [];
afterEach(async () => {
	await Promise.all(made.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function tempDir() {
	const dir = await mkdtemp(path.join(os.tmpdir(), "create-course-kit-"));
	made.push(dir);
	return dir;
}

interface Call {
	command: string;
	args: string[];
	cwd: string;
}

/**
 * A package manager that links the repository's core instead of downloading it, and runs every
 * other command for real.
 * @param install what the install does
 */
function fakeRunner(install: (cwd: string) => Promise<{ code: number; output: string }> = linkCore): Runner & { calls: Call[] } {
	const calls: Call[] = [];
	const runner: Runner = async (command, args, options) => {
		calls.push({ command, args, cwd: options.cwd });
		return command === process.execPath ? run(command, args, { ...options, inherit: false }) : install(options.cwd);
	};
	return Object.assign(runner, { calls });
}

async function linkCore(cwd: string) {
	await mkdir(path.join(cwd, "node_modules", "@allons-y"), { recursive: true });
	await symlink(CORE_DIR, path.join(cwd, "node_modules", CORE), "junction");
	return { code: 0, output: "" };
}

async function create(cwd: string, argv: string[], runner: Runner, extra: { nodeVersion?: string; env?: NodeJS.ProcessEnv } = {}) {
	let stdout = "";
	let stderr = "";
	const out = new PassThrough().on("data", (chunk) => (stdout += chunk));
	const err = new PassThrough().on("data", (chunk) => (stderr += chunk));
	const code = await main(argv, { stdin: new PassThrough(), stdout: out, stderr: err, cwd, env: { NO_COLOR: "1", ...extra.env }, nodeVersion: extra.nodeVersion ?? "24.4.0", run: runner });
	return { code, stdout, stderr };
}

describe("create-course-kit", () => {
	it("sets up a workspace with core pinned and its files in place", async () => {
		const cwd = await tempDir();
		const runner = fakeRunner();
		const result = await create(cwd, ["my courses", "--name", "Ana", "--no-git"], runner, { env: { npm_config_user_agent: "pnpm/10.1.0 npm/? node/v24.4.0" } });
		expect(result.stderr).toBe("");
		expect(result.code).toBe(0);
		expect(result.stdout).toContain('cd "my courses" && npx course-kit add');
		expect(result.stdout).toMatch(/Dashboard is coming in a later version.*pnpm start/);
		const dir = path.join(cwd, "my courses");
		expect(runner.calls[0]).toEqual({ command: "pnpm", args: ["add", "--save-exact", `${CORE}@latest`], cwd: dir });
		expect(runner.calls[1].args.slice(1)).toEqual(["init", "--name", "Ana", "--no-git"]);
		const config = JSON.parse(await readFile(path.join(dir, "course-kit.json"), "utf8"));
		expect(config).toMatchObject({ schemaVersion: 1, name: "Ana", courses: [] });
		const pkg = JSON.parse(await readFile(path.join(dir, "package.json"), "utf8"));
		expect(pkg).toMatchObject({ name: "my-courses", private: true, scripts: { start: "course-kit start" } });
	});

	it("makes the folder its own Yarn project with the node-modules linker", async () => {
		const cwd = await tempDir();
		const result = await create(cwd, ["ws", "--kit", "1.0.0", "--no-git"], fakeRunner(), { env: { npm_config_user_agent: "yarn/4.18.1 npm/? node/v24.4.0" } });
		expect(result.code).toBe(0);
		expect(await readFile(path.join(cwd, "ws", ".yarnrc.yml"), "utf8")).toBe("nodeLinker: node-modules\n");
		expect(await readFile(path.join(cwd, "ws", "yarn.lock"), "utf8")).toBe("");
	});

	it("never uses a folder that has files", async () => {
		const cwd = await tempDir();
		await mkdir(path.join(cwd, "ws"));
		await writeFile(path.join(cwd, "ws", "keep.txt"), "mine");
		const runner = fakeRunner();
		expect(await create(cwd, ["ws"], runner)).toMatchObject({ code: 1, stderr: expect.stringContaining("already has files in it (keep.txt)") });
		expect(runner.calls).toEqual([]);
		expect(await readdir(path.join(cwd, "ws"))).toEqual(["keep.txt"]);
	});

	it("leaves nothing behind when the install fails", async () => {
		const cwd = await tempDir();
		const runner = fakeRunner(async () => ({ code: 1, output: "npm ERR! 404 Not Found" }));
		const result = await create(cwd, ["ws"], runner);
		expect(result).toMatchObject({ code: 1, stderr: expect.stringMatching(/npm couldn't install @allons-y\/course-kit:\nnpm ERR! 404[\s\S]*Nothing was left behind in ws/) });
		expect(await readdir(cwd)).toEqual([]);
	});

	it("explains a core version without the course-kit command", async () => {
		const cwd = await tempDir();
		const runner = fakeRunner(async (dir) => {
			await mkdir(path.join(dir, "node_modules", CORE), { recursive: true });
			await writeFile(path.join(dir, "node_modules", CORE, "package.json"), JSON.stringify({ version: "0.11.4" }));
			return { code: 0, output: "" };
		});
		expect(await create(cwd, ["ws"], runner)).toMatchObject({ code: 1, stderr: expect.stringContaining("0.11.4 has no course-kit command") });
	});

	it("refuses old Node, bad options and unknown package managers", async () => {
		const cwd = await tempDir();
		expect(await create(cwd, ["ws"], fakeRunner(), { nodeVersion: "22.11.0" })).toMatchObject({ code: 1, stderr: expect.stringContaining("needs Node 24 or later") });
		expect(await create(cwd, ["ws", "--pm", "deno"], fakeRunner())).toMatchObject({ code: 1, stderr: expect.stringContaining("--pm must be") });
		expect(await create(cwd, ["ws", "--kit", "1.0 && rm -rf /"], fakeRunner())).toMatchObject({ code: 1, stderr: expect.stringContaining("is not a version") });
		expect(await create(cwd, ["--nope"], fakeRunner())).toMatchObject({ code: 2 });
		expect(await create(cwd, ["--help"], fakeRunner())).toMatchObject({ code: 0, stdout: expect.stringContaining("Usage: npm create @allons-y/course-kit") });
		expect(await readdir(cwd)).toEqual([]);
	});

	it("runs a real command and collects its output", async () => {
		const cwd = await tempDir();
		const result = await run(process.execPath, ["-e", "console.log('hi'); console.error('err')"], { cwd });
		expect(result).toEqual({ code: 0, output: expect.stringMatching(/hi\n[\s\S]*err\n|err\n[\s\S]*hi\n/) });
	});
});

describe("coreSpec", () => {
	it("defaults to latest and accepts versions, tags and .tgz files", () => {
		expect(coreSpec(undefined, "/w")).toBe(`${CORE}@latest`);
		expect(coreSpec("1.0.0", "/w")).toBe(`${CORE}@1.0.0`);
		expect(coreSpec("next", "/w")).toBe(`${CORE}@next`);
		expect(coreSpec("./core.tgz", "/w")).toBe(`${CORE}@file:${path.resolve("/w", "core.tgz")}`);
	});
});

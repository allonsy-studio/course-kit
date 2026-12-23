/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach } from "vitest";
import { openPrivateStore } from "../../lib/private/store.js";

export { COURSE, FIXTURE, sample } from "../workspace/helpers.js";

export const OFFERING = "cs-210-spring-2027-01-wpr894";
export const PASSPHRASE = "correct horse battery staple";
/** A low scrypt cost keeps backup tests fast; real backups use the default. */
export const COST = 2 ** 12;

/** @type {{ close(): void }[]} */
const stores = [];
/** @type {string[]} */
const dirs = [];
afterEach(async () => {
	for (const store of stores.splice(0)) store.close();
	await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

/** An empty folder, removed after each test. */
export async function tempDir() {
	const dir = await mkdtemp(path.join(os.tmpdir(), "course-kit-private-"));
	dirs.push(dir);
	return dir;
}

/**
 * A fresh store in a temporary folder, closed after each test.
 * @param {Partial<import("../../lib/private/store.js").OpenOptions>} [options]
 */
export async function tempStore(options = {}) {
	const folder = options.folder ?? path.join(await tempDir(), "private");
	const store = openPrivateStore({ folder, ...options });
	stores.push(store);
	return store;
}

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { cp, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach } from "vitest";
import { loadWorkspace } from "../../lib/workspace/index.js";

/** The sample workspace: one institution from a pack, one course, one offering. */
export const FIXTURE = fileURLToPath(new URL("../fixtures/workspace/", import.meta.url));

export const COURSE = "cs-210-web-k4m9qz";
export const TERM = "2027-spring";
export const INSTITUTION = "example-college";

/** @type {string[]} */
const made = [];
afterEach(async () => {
	await Promise.all(made.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

/** A throwaway copy of the sample workspace, removed after each test. */
export async function copyFixture() {
	const dir = await mkdtemp(path.join(os.tmpdir(), "course-kit-workspace-"));
	made.push(dir);
	await cp(FIXTURE, dir, { recursive: true });
	return dir;
}

/** The sample workspace, loaded fresh so a test can change it freely. */
export const sample = () => loadWorkspace(FIXTURE);

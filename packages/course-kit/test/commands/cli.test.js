/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { mkdir } from "node:fs/promises";
import path from "node:path";
import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { main } from "../../lib/cli/index.js";
import { readConfig } from "../../lib/commands/workspace.js";
import { saveFile } from "../../lib/workspace/files.js";
import { bareRepo, tempDir } from "./helpers.js";

/**
 * Runs the command line with captured, non-interactive streams.
 * @param {string} cwd
 * @param {...string} argv
 */
async function cli(cwd, ...argv) {
	let stdout = "";
	let stderr = "";
	const out = new PassThrough().on("data", (chunk) => (stdout += chunk));
	const err = new PassThrough().on("data", (chunk) => (stderr += chunk));
	const code = await main(argv, { stdin: new PassThrough(), stdout: out, stderr: err, cwd, env: { NO_COLOR: "1" } });
	return { code, stdout, stderr };
}

describe("course-kit command line", () => {
	it("prints help and the version", async () => {
		const dir = await tempDir();
		expect(await cli(dir)).toMatchObject({ code: 0, stdout: expect.stringContaining("Usage: course-kit <command>") });
		expect(await cli(dir, "add", "--help")).toMatchObject({ code: 0, stdout: expect.stringContaining("--repo <address>") });
		expect((await cli(dir, "--version")).stdout).toMatch(/^\d+\.\d+\.\d+/);
	});

	it("exits 2 for usage mistakes", async () => {
		const dir = await tempDir();
		expect(await cli(dir, "nope")).toMatchObject({ code: 2, stderr: expect.stringContaining('Unknown command "nope"') });
		expect(await cli(dir, "init", "--bogus")).toMatchObject({ code: 2 });
		await cli(dir, "init");
		expect(await cli(dir, "add")).toMatchObject({ code: 2, stderr: expect.stringContaining("Missing the course title") });
		expect(await cli(dir, "fetch", "--jobs", "0")).toMatchObject({ code: 2 });
	});

	it("sets up a workspace, adds a course from a subfolder, pushes it and checks it", async () => {
		const dir = await tempDir();
		expect(await cli(dir, "init", "--name", "Ana")).toMatchObject({ code: 0, stdout: expect.stringContaining("✔ Wrote course-kit.json") });
		const sub = path.join(dir, "notes");
		await mkdir(sub);
		const added = await cli(sub, "add", "Web Design", "--code", "CS 210");
		expect(added).toMatchObject({ code: 0, stdout: expect.stringContaining("is in your workspace") });
		const [course] = (await readConfig(dir)).courses;
		const remote = await bareRepo();
		expect(await cli(dir, "repo", course.id, remote)).toMatchObject({ code: 0, stdout: expect.stringContaining("now has its own repo") });
		expect(await cli(dir, "check")).toMatchObject({ code: 0, stdout: "✔ No problems found\n" });
		expect(await cli(dir, "fetch")).toMatchObject({ code: 0, stdout: expect.stringContaining("Fetched 0, already here 1") });
	});

	it("reports check errors with exit code 1", async () => {
		const dir = await tempDir();
		await cli(dir, "init", "--no-git");
		await saveFile("course-kit", path.join(dir, "course-kit.json"), { ...(await readConfig(dir)), courses: [{ id: "ghost-123456", path: "ghost" }] });
		const result = await cli(dir, "check");
		expect(result).toMatchObject({ code: 1, stderr: expect.stringContaining("ghost/course.json: is missing") });
	});

	it("fails outside a workspace", async () => {
		const dir = await tempDir();
		expect(await cli(dir, "check")).toMatchObject({ code: 1, stderr: expect.stringContaining("is not inside a course-kit workspace") });
	});

	it("refuses to start the dashboard on a port that is not one, or outside a workspace", async () => {
		const dir = await tempDir();
		expect(await cli(dir, "start")).toMatchObject({ code: 1, stderr: expect.stringContaining("is not inside a course-kit workspace") });
		await cli(dir, "init", "--no-git");
		expect(await cli(dir, "start", "--port", "0")).toMatchObject({ code: 2, stderr: expect.stringContaining("--port must be a whole number") });
	});
});

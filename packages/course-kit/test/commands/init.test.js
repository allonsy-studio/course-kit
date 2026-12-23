/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { initWorkspace, WORKSPACE_SCRIPTS } from "../../lib/commands/init.js";
import { checkWorkspace, loadWorkspace } from "../../lib/workspace/index.js";
import { gitOut, tempDir } from "./helpers.js";

describe("initWorkspace", () => {
	it("writes a workspace that loads and checks clean, and commits it", async () => {
		const dir = await tempDir();
		/** @type {import("../../lib/commands/progress.js").Step[]} */
		const steps = [];
		const { id } = await initWorkspace({ dir, name: "Ana Lopez", onStep: (step) => steps.push(step) });
		expect(id).toMatch(/^ana-lopez-[0-9a-z]{6}$/);
		const workspace = await loadWorkspace(dir);
		expect(workspace.config).toMatchObject({ id, name: "Ana Lopez", courses: [], plugins: [] });
		expect(checkWorkspace(workspace)).toEqual([]);
		expect(await readFile(path.join(dir, ".gitignore"), "utf8")).toContain("*-private/");
		expect(gitOut(dir, "log", "--format=%s")).toBe("Set up the course-kit workspace");
		expect(gitOut(dir, "branch", "--show-current")).toBe("main");
		expect(steps.map((s) => s.status)).toEqual(["done", "done", "done"]);
	});

	it("names the workspace after its folder when no name is given", async () => {
		const parent = await tempDir();
		const dir = path.join(parent, "instructor-cnroberts");
		await (await import("node:fs/promises")).mkdir(dir);
		const { id } = await initWorkspace({ dir, git: false });
		expect(id).toMatch(/^instructor-cnroberts-[0-9a-z]{6}$/);
		expect((await loadWorkspace(dir)).config.name).toBeUndefined();
	});

	it("adds the scripts to an existing package.json without replacing its own", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "package.json"), JSON.stringify({ name: "ws", scripts: { start: "my-start" } }));
		await initWorkspace({ dir, git: false });
		const pkg = JSON.parse(await readFile(path.join(dir, "package.json"), "utf8"));
		expect(pkg.scripts).toEqual({ ...WORKSPACE_SCRIPTS, start: "my-start" });
	});

	it("never writes over a file, and changes nothing when one is there", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "README.md"), "mine");
		await expect(initWorkspace({ dir })).rejects.toThrow(/already has README.md\. course-kit never writes over a file/);
		expect(await readFile(path.join(dir, "README.md"), "utf8")).toBe("mine");
		await expect(readFile(path.join(dir, "course-kit.json"))).rejects.toThrow();
	});

	it("warns about a sync folder and skips git when asked", async () => {
		const dir = path.join(await tempDir(), "Dropbox");
		await (await import("node:fs/promises")).mkdir(dir);
		/** @type {import("../../lib/commands/progress.js").Step[]} */
		const steps = [];
		await initWorkspace({ dir, git: false, onStep: (step) => steps.push(step) });
		expect(steps).toContainEqual({ status: "warning", message: expect.stringContaining("inside Dropbox") });
		expect(steps).toContainEqual({ status: "skipped", message: "Git repository (turned off)" });
	});
});

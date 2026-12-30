/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { addCourse } from "../../lib/commands/add.js";
import { initRepo } from "../../lib/commands/git.js";
import { checkWorkspace, loadWorkspace, saveFile } from "../../lib/workspace/index.js";
import { bareRepo, gitOut, newWorkspace, tempDir } from "./helpers.js";

/**
 * A remote course repo holding the given files.
 * @param {Record<string, string>} files
 */
async function remoteWith(files) {
	const remote = await bareRepo();
	const work = await tempDir();
	await Promise.all(Object.entries(files).map(([name, text]) => writeFile(path.join(work, name), text)));
	await initRepo(work, "Course");
	gitOut(work, "push", "--quiet", remote, "main");
	return remote;
}

describe("addCourse", () => {
	it("starts a course with its own history, lists it and git-ignores its folder", async () => {
		const root = await newWorkspace();
		const added = await addCourse({ root, title: "Web Design", code: "CS 210" });
		expect(added).toMatchObject({ id: expect.stringMatching(/^cs-210-[0-9a-z]{6}$/), cloned: false });
		expect(added.folder).toBe(added.id);
		const workspace = await loadWorkspace(root);
		expect(workspace.config.courses).toEqual([{ id: added.id, path: added.folder }]);
		expect(workspace.courses[0].data).toMatchObject({ id: added.id, title: "Web Design", code: "CS 210" });
		expect(checkWorkspace(workspace)).toEqual([]);
		expect(await readFile(path.join(root, ".gitignore"), "utf8")).toContain(`/${added.folder}/`);
		expect(await readFile(path.join(added.dir, "README.md"), "utf8")).toMatch(/^# CS 210: Web Design/);
		expect(gitOut(added.dir, "log", "--format=%s")).toBe("Start Web Design");
		// The workspace commits only its own two files.
		expect(gitOut(root, "log", "-1", "--name-only", "--format=%s")).toBe(`Add ${added.id} to the course list\n\n.gitignore\ncourse-kit.json`);
		expect(gitOut(root, "status", "--porcelain")).toBe("");
	});

	it("links an institution, and refuses one that isn't there", async () => {
		const root = await newWorkspace();
		await saveFile("institutions", path.join(root, "institutions.json"), { institutions: [{ id: "example-college", name: "Example College", timezone: "America/New_York" }] });
		const added = await addCourse({ root, title: "Databases", institutionId: "example-college", folder: "databases" });
		expect((await loadWorkspace(root)).courses[0].data.institutionId).toBe("example-college");
		expect(added.folder).toBe("databases");
		await expect(addCourse({ root, title: "X", institutionId: "nowhere" })).rejects.toThrow(/No institution "nowhere"/);
	});

	it("refuses a folder that exists or isn't one plain name", async () => {
		const root = await newWorkspace();
		await mkdir(path.join(root, "taken"));
		await expect(addCourse({ root, title: "A", folder: "taken" })).rejects.toThrow(/taken is already in the workspace/);
		await expect(addCourse({ root, title: "A", folder: "../out" })).rejects.toThrow(/can't be a course folder/);
		await expect(addCourse({ root, title: "  " })).rejects.toThrow(/needs a title/);
		expect((await loadWorkspace(root)).config.courses).toEqual([]);
	});

	it("keeps lines the instructor added to .gitignore", async () => {
		const root = await newWorkspace();
		await writeFile(path.join(root, ".gitignore"), "notes/\n");
		const a = await addCourse({ root, title: "A", git: false });
		const b = await addCourse({ root, title: "B", git: false });
		const text = await readFile(path.join(root, ".gitignore"), "utf8");
		expect(text.startsWith("notes/\n")).toBe(true);
		expect(text.match(/course-kit: course folders/g)).toHaveLength(1);
		expect(text).toContain(`/${a.folder}/\n/${b.folder}/`.split("\n").sort().join("\n"));
	});

	it("clones a repo that already has a course.json and keeps its ID", async () => {
		const root = await newWorkspace();
		const remote = await remoteWith({ "course.json": JSON.stringify({ id: "cs-180-abc123", title: "Intro" }) });
		const added = await addCourse({ root, remote });
		expect(added).toMatchObject({ id: "cs-180-abc123", folder: "cs-180-abc123", cloned: true });
		expect((await loadWorkspace(root)).config.courses).toEqual([{ id: "cs-180-abc123", path: "cs-180-abc123", remote }]);
		await expect(addCourse({ root, remote, folder: "again" })).rejects.toThrow(/"cs-180-abc123" is already used/);
		expect((await readdir(root)).filter((n) => n.startsWith(".course-kit-clone"))).toEqual([]);
	});

	it("writes and commits a course.json for a repo that has none", async () => {
		const root = await newWorkspace();
		const remote = await remoteWith({ "README.md": "old course" });
		const added = await addCourse({ root, remote, title: "Algorithms" });
		expect(JSON.parse(await readFile(path.join(added.dir, "course.json"), "utf8"))).toMatchObject({ id: added.id, title: "Algorithms" });
		expect(gitOut(added.dir, "log", "-1", "--format=%s")).toBe("Add course.json for course-kit");
	});

	it("leaves nothing behind when a clone fails", async () => {
		const root = await newWorkspace();
		await expect(addCourse({ root, remote: path.join(root, "missing.git"), title: "X" })).rejects.toThrow(/git clone failed/);
		expect((await readdir(root)).sort()).toEqual([".git", ".gitignore", "README.md", "course-kit.json", "institutions.json", "settings.json"]);
	});

	it("turns the student website on for a fetched course that has one, once", async () => {
		const root = await newWorkspace();
		/** @type {string[]} */
		const steps = [];
		const site = { "package.json": JSON.stringify({ dependencies: { "@allons-y/course-kit-website": "1.0.0" } }) };
		await addCourse({ root, title: "A", remote: await remoteWith(site), onStep: (step) => steps.push(step.message) });
		await addCourse({ root, title: "B", remote: await remoteWith(site) });
		expect((await loadWorkspace(root)).config.plugins).toEqual(["@allons-y/course-kit-website"]);
		expect(steps.join("\n")).toMatch(/Turned on the student website.*npm install @allons-y\/course-kit-website/);
	});

	it("warns that a website from before 1.0.0 needs the migration", async () => {
		const root = await newWorkspace();
		/** @type {import("../../lib/commands/progress.js").Step[]} */
		const steps = [];
		const remote = await remoteWith({ "package.json": JSON.stringify({ dependencies: { "@allons-y/course-kit": "0.12.1" } }), "eleventy.config.js": "" });
		await addCourse({ root, title: "A", remote, onStep: (step) => steps.push(step) });
		expect((await loadWorkspace(root)).config.plugins).toEqual(["@allons-y/course-kit-website"]);
		expect(steps.filter((step) => step.status === "warning").map((step) => step.message).join()).toMatch(/1\.0\.0 migration guide/);
	});

	it("leaves the website off for a course without one", async () => {
		const root = await newWorkspace();
		await addCourse({ root, title: "A" });
		await addCourse({ root, title: "B", remote: await remoteWith({ "package.json": JSON.stringify({ dependencies: { "@allons-y/course-kit": "1.0.0" } }) }) });
		expect((await loadWorkspace(root)).config.plugins ?? []).toEqual([]);
	});
});

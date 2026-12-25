/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "vitest";

import { addCourse, initWorkspace } from "@allons-y/course-kit/commands";
import { loadPlugins } from "@allons-y/course-kit/plugin-api";
import { loadWorkspace } from "@allons-y/course-kit/workspace";

import { setUpWebsite } from "../lib/setup.js";

const temp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "course-kit-site-")));
const json = (...parts) => JSON.parse(fs.readFileSync(path.join(...parts), "utf8"));

test("a new folder gets the starter, a package.json pinned to the installed versions, and a .gitignore", async () => {
	const dir = path.join(temp(), "CS 101");
	const { written, workspace } = await setUpWebsite(dir);
	expect(written).toEqual(expect.arrayContaining(["eleventy.config.js", path.join("_data", "course.json"), path.join("content", "index.webc"), "package.json", ".gitignore"]));
	expect(workspace).toBe(undefined);
	const pkg = json(dir, "package.json");
	expect(pkg).toMatchObject({ name: "cs-101", private: true, type: "module", scripts: { start: "eleventy --serve", build: "eleventy" } });
	expect(pkg.dependencies["@allons-y/course-kit-website"]).toBe(json(import.meta.dirname, "..", "package.json").version);
	expect(pkg.dependencies["@allons-y/course-kit"]).toMatch(/^\d+\.\d+\.\d+/);
	expect(fs.readFileSync(path.join(dir, ".gitignore"), "utf8")).toBe("node_modules/\npublic/\n.env\n");
	await expect(setUpWebsite(dir)).rejects.toThrow(/already has a website \(eleventy\.config\.js\)/);
});

test("a course keeps its own files, and its package.json only gains what is missing", async () => {
	const dir = temp();
	fs.mkdirSync(path.join(dir, "_data"));
	fs.writeFileSync(path.join(dir, "_data", "course.json"), '{"code":"MINE"}');
	fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "mine", type: "module", scripts: { start: "mine" }, dependencies: { "@allons-y/course-kit": "9.9.9" } }));
	const { kept } = await setUpWebsite(dir);
	expect(kept).toEqual(["_data"]);
	expect(fs.readdirSync(path.join(dir, "_data"))).toEqual(["course.json"]);
	expect(json(dir, "_data", "course.json")).toEqual({ code: "MINE" });
	expect(json(dir, "package.json")).toMatchObject({ name: "mine", scripts: { start: "mine", build: "eleventy" }, dependencies: { "@allons-y/course-kit": "9.9.9" } });
});

test("in a workspace, the course's code and title carry over and the plugin loads as on", async () => {
	const root = temp();
	await initWorkspace({ dir: root, git: false });
	const course = await addCourse({ root, title: "Web Design", code: "CS 210", git: false });
	const scope = path.join(root, "node_modules", "@allons-y");
	fs.mkdirSync(scope, { recursive: true });
	fs.symlinkSync(path.resolve(import.meta.dirname, ".."), path.join(scope, "course-kit-website"), "dir");
	expect((await setUpWebsite(course.dir)).workspace).toBe(root);
	expect(json(course.dir, "_data", "course.json")).toMatchObject({ code: "CS 210", name: "Web Design", term: { season: "fall" } });
	const { statuses, plugins } = await loadPlugins(await loadWorkspace(root));
	expect(statuses).toMatchObject([{ id: "website", title: "Student website", state: "on" }]);
	expect(plugins).toHaveLength(1);
	await expect(setUpWebsite(root)).rejects.toThrow(/is the workspace, not a course/);
});

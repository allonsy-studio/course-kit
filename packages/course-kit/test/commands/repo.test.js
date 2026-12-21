/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { addCourse } from "../../lib/commands/add.js";
import { findCourse, giveRepo, suggestedRepoName, UnverifiedRemoteError } from "../../lib/commands/repo.js";
import { readConfig } from "../../lib/commands/workspace.js";
import { bareRepo, fakeFetch, gitOut, newWorkspace } from "./helpers.js";

/** A workspace with one new, unpushed course. */
async function withCourse() {
	const root = await newWorkspace();
	const course = await addCourse({ root, title: "Web Design", code: "CS 210" });
	return { root, course };
}

describe("giveRepo", () => {
	it("pushes the history, sets the upstream and records the address", async () => {
		const { root, course } = await withCourse();
		const remote = await bareRepo();
		await writeFile(path.join(course.dir, "notes.md"), "unsaved");
		expect(await giveRepo({ root, course: course.id, remote })).toEqual({ remote, branch: "main" });
		expect(gitOut(remote, "log", "--format=%s", "main")).toBe("Save changes before the first push\nStart Web Design");
		expect(gitOut(course.dir, "rev-parse", "--abbrev-ref", "main@{upstream}")).toBe("origin/main");
		expect(findCourse(await readConfig(root), course.folder).remote).toBe(remote);
		expect(gitOut(root, "log", "-1", "--format=%s")).toBe(`Record the repo for ${course.id}`);
		await expect(giveRepo({ root, course: course.id, remote })).rejects.toThrow(/already has a repo/);
	});

	it("refuses to push student data or keys", async () => {
		const { root, course } = await withCourse();
		await writeFile(path.join(course.dir, "roster.sqlite"), "");
		await writeFile(path.join(course.dir, ".env"), "KEY=1");
		const remote = await bareRepo();
		// The course .gitignore keeps both out, so force them in as a careless commit would.
		gitOut(course.dir, "add", "--force", "roster.sqlite", ".env");
		await expect(giveRepo({ root, course: course.id, remote })).rejects.toThrow(/must stay on this computer[\s\S]*\.env: a key file[\s\S]*roster\.sqlite: a database file/);
		expect(gitOut(remote, "rev-list", "--all")).toBe("");
		expect(findCourse(await readConfig(root), course.id).remote).toBeUndefined();
	});

	it("refuses a public GitHub repo before touching git", async () => {
		const { root, course } = await withCourse();
		const fetch = fakeFetch(200, { private: false });
		await expect(giveRepo({ root, course: course.id, remote: "git@github.com:ana/instructor-cs-210.git", fetch, env: {} })).rejects.toThrow(/ana\/instructor-cs-210 is public\. Course repos hold lesson plans/);
		expect(gitOut(course.dir, "remote")).toBe("");
	});

	it("asks for confirmation on a host it can't check", async () => {
		const { root, course } = await withCourse();
		const error = await giveRepo({ root, course: course.id, remote: "https://gitlab.example.edu/ana/cs-210.git" }).catch((e) => e);
		expect(error).toBeInstanceOf(UnverifiedRemoteError);
		expect(error.detail).toBe("course-kit can't check whether a repository on gitlab.example.edu is private");
	});

	it("puts everything back when the push fails", async () => {
		const { root, course } = await withCourse();
		const remote = path.join(root, "nowhere.git");
		await expect(giveRepo({ root, course: course.id, remote })).rejects.toThrow(/The push failed, so .* is as it was/);
		expect(gitOut(course.dir, "remote")).toBe("");
		expect(findCourse(await readConfig(root), course.id).remote).toBeUndefined();
	});

	it("names unknown courses and suggests a repo name", async () => {
		const { root } = await withCourse();
		await expect(giveRepo({ root, course: "nope", remote: "/x" })).rejects.toThrow(/No course "nope"/);
		expect(suggestedRepoName("cs-210-k4m9qz")).toBe("instructor-cs-210");
	});
});

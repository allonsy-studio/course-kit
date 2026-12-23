/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { addCourse } from "../../lib/commands/add.js";
import { fetchCourses } from "../../lib/commands/fetch.js";
import { giveRepo } from "../../lib/commands/repo.js";
import { readConfig, saveConfig } from "../../lib/commands/workspace.js";
import { bareRepo, newWorkspace } from "./helpers.js";

describe("fetchCourses", () => {
	it("fetches missing courses, leaves present ones and reports the rest", async () => {
		const root = await newWorkspace();
		// One at a time, as the workspace's course list is one file.
		const pushed = [];
		for (const title of ["A", "B", "C"]) {
			const course = await addCourse({ root, title });
			await giveRepo({ root, course: course.id, remote: await bareRepo() });
			pushed.push(course);
		}
		const local = await addCourse({ root, title: "Local only" });
		const broken = await addCourse({ root, title: "Broken" });
		const archived = await addCourse({ root, title: "Old" });
		const config = await readConfig(root);
		await saveConfig(root, {
			...config,
			courses: config.courses.map((c) => (c.id === broken.id ? { ...c, remote: path.join(root, "gone.git") } : c.id === archived.id ? { ...c, archived: true, remote: "/x" } : c)),
		});
		// A new computer: only the workspace files are here.
		await Promise.all([pushed[0], pushed[1], local, broken, archived].map((c) => rm(c.dir, { recursive: true })));

		const result = await fetchCourses({ root, jobs: 2 });
		expect(result).toEqual({
			fetched: [pushed[0].id, pushed[1].id].sort(),
			present: [pushed[2].id],
			noRemote: [local.id],
			failed: [{ id: broken.id, reason: "the repo wasn't found, or you don't have access to it" }],
		});
		expect(JSON.parse(await readFile(path.join(pushed[0].dir, "course.json"), "utf8")).title).toBe("A");
		expect((await readdir(root)).filter((n) => n.startsWith(".course-kit-clone"))).toEqual([]);
	});
});

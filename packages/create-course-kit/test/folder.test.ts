/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { packageName, prepareFolder, undoFolder } from "../src/folder.js";

const made: string[] = [];
afterEach(async () => {
	await Promise.all(made.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function tempDir() {
	const dir = await mkdtemp(path.join(os.tmpdir(), "create-course-kit-"));
	made.push(dir);
	return dir;
}

describe("prepareFolder", () => {
	it("makes a missing folder and removes it on undo", async () => {
		const dir = path.join(await tempDir(), "a", "b");
		const folder = await prepareFolder(dir);
		expect(folder).toEqual({ dir, created: true });
		await writeFile(path.join(dir, "package.json"), "{}");
		await undoFolder(folder);
		await expect(readdir(dir)).rejects.toThrow();
	});

	it("uses an empty folder, ignoring system files, and empties it again on undo", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, ".DS_Store"), "");
		const folder = await prepareFolder(dir);
		expect(folder.created).toBe(false);
		await mkdir(path.join(dir, "node_modules"));
		await undoFolder(folder);
		expect(await readdir(dir)).toEqual([".DS_Store"]);
	});

	it("refuses a folder with files, or a file", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "notes.txt"), "");
		await expect(prepareFolder(dir)).rejects.toThrow(/already has files in it \(notes\.txt\)/);
		await expect(prepareFolder(path.join(dir, "notes.txt"))).rejects.toThrow(/is a file/);
	});
});

describe("packageName", () => {
	it.each([
		["/home/ana/My Courses", "my-courses"],
		["/home/ana/Cursos Señora", "cursos-senora"],
		["/home/ana/___", "course-kit-workspace"],
	])("%s → %s", (dir, name) => {
		expect(packageName(dir)).toBe(name);
	});
});

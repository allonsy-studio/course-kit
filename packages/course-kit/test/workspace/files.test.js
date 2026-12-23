/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FILES, loadWorkspace, offeringFile, saveFile, writeJson } from "../../lib/workspace/files.js";
import { createOffering } from "../../lib/workspace/model.js";
import { COURSE, TERM, copyFixture } from "./helpers.js";

describe("loadWorkspace", () => {
	it("says when a folder is not a workspace", async () => {
		const dir = await copyFixture();
		await rm(path.join(dir, FILES.config));
		await expect(loadWorkspace(dir)).rejects.toThrow(/course-kit.json is missing. Is this a course-kit workspace\?/);
	});

	it("treats settings.json, settings.local.json and institutions.json as optional", async () => {
		const dir = await copyFixture();
		await Promise.all([FILES.settings, FILES.institutions].map((f) => rm(path.join(dir, f))));
		const workspace = await loadWorkspace(dir);
		expect(workspace).toMatchObject({ settings: {}, machine: {}, institutions: [] });
		expect(workspace.issues).toEqual([]);
	});

	it("collects broken JSON, schema problems and missing course files instead of throwing", async () => {
		const dir = await copyFixture();
		await writeFile(path.join(dir, FILES.settings), "{ nope");
		await writeFile(path.join(dir, FILES.machine), JSON.stringify({ extensionLimit: "two" }));
		const config = JSON.parse(await readFile(path.join(dir, FILES.config), "utf8"));
		config.courses.push({ id: "ghost", path: "ghost" }, { id: "old", path: "old", archived: true });
		await writeFile(path.join(dir, FILES.config), JSON.stringify(config));
		const workspace = await loadWorkspace(dir);
		expect(workspace.issues).toEqual([
			{ severity: "error", file: "ghost/course.json", path: "", message: "is missing" },
			{ severity: "error", file: "settings.json", path: "", message: expect.stringMatching(/^is not valid JSON/) },
			{ severity: "error", file: "settings.local.json", path: "/extensionLimit", message: "must be a whole number" },
		]);
		expect(workspace.courses).toHaveLength(1);
	});

	it("reads only .json files from offerings/, in name order", async () => {
		const dir = await copyFixture();
		const offerings = path.join(dir, COURSE, FILES.offerings);
		await writeFile(path.join(offerings, "notes.md"), "# not an offering");
		const workspace = await loadWorkspace(dir);
		expect(workspace.courses[0].offerings).toHaveLength(1);
		await rm(offerings, { recursive: true });
		expect((await loadWorkspace(dir)).courses[0].offerings).toEqual([]);
	});
});

describe("saving", () => {
	it("writes a new offering that loads back the same", async () => {
		const dir = await copyFixture();
		const workspace = await loadWorkspace(dir);
		const offering = createOffering(workspace, { courseId: COURSE, termId: TERM, section: "02", today: "2026-12-20", meetingTimes: [{ label: "Seminar", days: ["fri"], startTime: "15:00", endTime: "16:15", meetingUrl: "https://example.org/s" }] });
		const file = offeringFile(workspace.courses[0], offering);
		await saveFile("offering", file, offering);
		const text = await readFile(file, "utf8");
		expect(text.startsWith('{\n\t"id"')).toBe(true);
		expect(text.endsWith("}\n")).toBe(true);
		const reloaded = await loadWorkspace(dir);
		expect(reloaded.issues).toEqual([]);
		expect(reloaded.courses[0].offerings.find((o) => o.data.id === offering.id)?.data).toEqual(offering);
	});

	it("refuses to save a file that fails its schema, and writes nothing", async () => {
		const dir = await copyFixture();
		const file = path.join(dir, "bad.json");
		await expect(saveFile("course", file, { id: "Bad ID" })).rejects.toThrow(/^bad.json was not saved:\n {2}\(file\) is missing "title"\n {2}\/id is not in the expected form/);
		expect(await readdir(dir)).not.toContain("bad.json");
	});

	it("replaces a file in one step and leaves no temporary file behind", async () => {
		const dir = await copyFixture();
		const file = path.join(dir, "data.json");
		await writeJson(file, { a: 1 });
		await writeJson(file, { a: 2 });
		expect(JSON.parse(await readFile(file, "utf8"))).toEqual({ a: 2 });
		expect((await readdir(dir)).filter((n) => n.endsWith(".tmp"))).toEqual([]);
	});

	it("cleans up the temporary file when the rename fails", async () => {
		const dir = await copyFixture();
		const target = path.join(dir, "folder");
		await mkdir(target);
		await writeFile(path.join(target, "keep"), "");
		await expect(writeJson(target, {})).rejects.toThrow();
		expect((await readdir(dir)).filter((n) => n.endsWith(".tmp"))).toEqual([]);
	});
});

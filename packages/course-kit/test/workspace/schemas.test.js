/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";
import { validate, validateSettings } from "../../lib/workspace/schemas.js";
import { settingDefaults, settingSchemas } from "../../lib/workspace/settings.js";
import { COURSE, FIXTURE } from "./helpers.js";

const read = async (/** @type {string} */ file) => JSON.parse(await readFile(path.join(FIXTURE, file), "utf8"));

const time = { id: "lecture", label: "Lecture", days: ["mon"], startTime: "09:00", endTime: "10:00" };
const offering = (/** @type {object} */ extra) => ({ id: "o", courseId: "c", termId: "t", section: "01", status: "planned", ...extra });

describe("workspace schemas", () => {
	it("accept every file in the sample workspace", async () => {
		expect(validate("course-kit", await read("course-kit.json"))).toEqual([]);
		expect(validate("settings", await read("settings.json"))).toEqual([]);
		expect(validate("institutions", await read("institutions.json"))).toEqual([]);
		expect(validate("course", await read(`${COURSE}/course.json`))).toEqual([]);
		const [file] = await readdir(path.join(FIXTURE, COURSE, "offerings"));
		expect(validate("offering", await read(`${COURSE}/offerings/${file}`))).toEqual([]);
	});

	it("validate one institution as a college pack", async () => {
		const { institutions } = await read("institutions.json");
		expect(validate("institution", institutions[0])).toEqual([]);
		expect(validate("institution", { id: "x", name: "X" })).toEqual([{ path: "", message: 'is missing "timezone"' }]);
	});

	it("let a meeting time meet in a room or online, any day of the week, but not both", () => {
		expect(validate("offering", offering({ meetingTimes: [{ ...time, days: ["sat", "sun"], building: "Main", room: "101" }] }))).toEqual([]);
		expect(validate("offering", offering({ meetingTimes: [{ ...time, meetingUrl: "https://example.org/j/1" }] }))).toEqual([]);
		expect(validate("offering", offering({ meetingTimes: [time] }))).toEqual([]);
		expect(validate("offering", offering({ meetingTimes: [{ ...time, room: "101", building: "Main", meetingUrl: "https://example.org" }] }))).toEqual([{ path: "/meetingTimes/0", message: "cannot have both a meeting link and a building or room" }]);
		expect(validate("offering", offering({ meetingTimes: [{ ...time, building: "Main" }] }))).toEqual([{ path: "/meetingTimes/0", message: 'has "building" without "room"' }]);
	});

	it("reject bad days, times and repeated days", () => {
		const errors = validate("offering", offering({ meetingTimes: [{ ...time, days: ["monday", "mon", "mon"], startTime: "9:00", endTime: "24:00" }] }));
		expect(errors.map((e) => e.path)).toEqual(expect.arrayContaining(["/meetingTimes/0/days/0", "/meetingTimes/0/days", "/meetingTimes/0/startTime", "/meetingTimes/0/endTime"]));
	});

	it("reject IDs that are not permanent-ID shaped and unknown fields", () => {
		expect(validate("course", { id: "CS 210", title: "Web" })[0]).toMatchObject({ path: "/id" });
		expect(validate("course", { id: "cs", title: "Web", colour: "red" })).toEqual([{ path: "", message: 'has "colour", which is not a known field' }]);
	});

	it("keep course folders directly inside the workspace", () => {
		const config = (/** @type {string} */ p) => ({ schemaVersion: 1, id: "w", courses: [{ id: "c", path: p }] });
		expect(validate("course-kit", config("cs-210"))).toEqual([]);
		for (const p of ["../elsewhere", "a/b", ".hidden"]) expect(validate("course-kit", config(p))).toHaveLength(1);
	});

	it("refuse a pasted key where an environment variable name belongs", () => {
		expect(validate("settings", { teachingAssistantKey: "OPENAI_KEY" })).toEqual([]);
		expect(validate("settings", { teachingAssistantKey: "sk-ant-api03-abc" })[0]).toMatchObject({ path: "/teachingAssistantKey" });
	});

	it("check setting values but allow settings owned by plugins", () => {
		expect(validate("settings", { extensionLimit: 11 })[0]).toMatchObject({ path: "/extensionLimit" });
		expect(validate("settings", { instructorFilePrefix: "a/b" })[0]).toMatchObject({ path: "/instructorFilePrefix" });
		expect(validate("settings", { somePluginSetting: true })).toEqual([]);
	});

	it("throw for an unknown file kind", () => {
		expect(() => validate(/** @type {any} */ ("nope"), {})).toThrow(/No workspace schema/);
	});
});

describe("validateSettings", () => {
	const schemas = [...settingSchemas(), { key: "grading.lateDays", default: 0, title: "Late days", description: "", schema: { type: "integer", minimum: 0, default: 0, "x-plugin": "Grading" } }];

	it("says what is wrong with each value, core or plugin, and nothing about valid ones", () => {
		expect(validateSettings(schemas, { extensionLimit: 11, instructorFilePrefix: "a/b", privateDataFolder: "  ", backupFolder: "", "grading.lateDays": -1 })).toEqual({
			extensionLimit: "must be 10 or less",
			instructorFilePrefix: expect.stringMatching(/^cannot contain .* file names cannot use$/),
			privateDataFolder: "cannot be empty",
			"grading.lateDays": "must be 0 or more",
		});
		expect(validateSettings(schemas, { instructorFilePrefix: "", extensionLimit: 0 })).toEqual({});
	});

	it("refuses an emptied number field and an unknown setting", () => {
		expect(validateSettings(schemas, { extensionLimit: Number.NaN, nope: 1 })).toEqual({ extensionLimit: "must be a whole number", nope: "is not a known setting" });
	});
});

describe("browser entry points", () => {
	it.each(["settings", "validate"])("./%s bundles for the browser without Node built-ins", async (name) => {
		const entry = `@allons-y/course-kit/${name}`;
		const result = await build({ stdin: { contents: `export * from "${entry}";`, resolveDir: import.meta.dirname }, bundle: true, write: false, platform: "browser", format: "esm", logLevel: "silent" });
		expect(result.errors).toEqual([]);
	});
});

describe("setting definitions", () => {
	it("give every setting a title, description and a default that passes its own schema", () => {
		for (const setting of settingSchemas()) {
			expect(setting.title, setting.key).toBeTruthy();
			expect(setting.description, setting.key).toBeTruthy();
			expect(validate("settings", { [setting.key]: setting.default }), setting.key).toEqual([]);
		}
	});

	it("hand out defaults that callers can change safely", () => {
		const a = settingDefaults();
		/** @type {any} */ (a.gradeScale).bands.length = 0;
		expect(/** @type {any} */ (settingDefaults().gradeScale).bands.length).toBeGreaterThan(0);
	});
});

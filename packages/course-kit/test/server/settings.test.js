/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { execFileSync } from "node:child_process";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveSettings, settingDefaults } from "../../lib/settings.js";
import { CANVAS, COURSE, dashboard, GRADING, INSTITUTION, OFFERING } from "./helpers.js";

const WORKSPACE = "instructor-sample-7hq2xd";
const forCourse = `/settings?course=${COURSE}`;
/** @param {any} snapshot @param {"layers" | "offeringLayers"} which @param {string} key */
const resolved = (snapshot, which, key) => resolveSettings(settingDefaults(snapshot.settings), snapshot[which])[key];

describe("GET /courses and /setup", () => {
	it("lists courses and says how far setup has got", async () => {
		const { api, root } = await dashboard();
		expect((await api("GET", "/courses")).json).toEqual([{ id: COURSE, shortName: "CS 210" }]);
		expect((await api("GET", "/setup")).json).toEqual({
			steps: [
				{ key: "details", filled: 1, total: 1 },
				{ key: "institution", filled: 4, total: 4 },
				{ key: "course", filled: 3, total: 3 },
			],
			warnings: [],
		});
		await writeFile(path.join(root, "course-kit.json"), JSON.stringify({ schemaVersion: 1, id: WORKSPACE, courses: [] }));
		await writeFile(path.join(root, "institutions.json"), JSON.stringify({ institutions: [{ id: "a", name: "A", timezone: "UTC" }] }));
		expect((await api("GET", "/setup")).json.steps.map((/** @type {any} */ s) => s.filled)).toEqual([0, 2, 0]);
	});

	it("warns when the private data folder is in a sync folder", async () => {
		const { api, root, home } = await dashboard();
		await writeFile(path.join(root, "settings.local.json"), JSON.stringify({ privateDataFolder: path.join(home, "Dropbox", "private") }));
		expect((await api("GET", "/setup")).json.warnings).toEqual([{ kind: "cloud-sync", what: "private-data", service: "Dropbox", folder: path.join(home, "Dropbox", "private") }]);
	});
});

describe("GET /settings", () => {
	it("shows the workspace level alone until a course is chosen", async () => {
		const { api } = await dashboard();
		const { json } = await api("GET", "/settings");
		expect(json.scope).toEqual([{ level: "instructor", id: WORKSPACE, name: "Workspace" }]);
		expect(json.offerings).toEqual([]);
		expect(json.institution).toMatchObject({ id: INSTITUTION, name: "Example College", pack: { name: "Example College pack 3.0.0", locks: ["grade scale"] } });
		expect(json.institution.terms).toEqual([{ id: "2027-spring", name: "Spring 2027", startsOn: "2027-01-11", endsOn: "2027-05-07", holidays: 2 }]);
		expect(json.institution.lms[1]).toMatchObject({ name: "Moodle", deprecated: true, deprecatedOn: "2026-06-01" });
		expect(json.packs).toEqual([{ id: INSTITUTION, name: "Example College", version: "3.0.0", lastTerm: "Spring 2027" }]);
		expect(json.problems).toEqual([]);
	});

	it("adds the course and its offering, by term and section", async () => {
		const { api } = await dashboard();
		const { json } = await api("GET", forCourse);
		expect(json.scope.slice(1)).toEqual([
			{ level: "course", id: COURSE, name: "CS 210" },
			{ level: "offering", id: OFFERING, name: "Spring 2027, section 01" },
		]);
		expect(json.offerings).toEqual([{ id: OFFERING, name: "Spring 2027, section 01" }]);
		expect((await api("GET", "/settings?course=nope")).status).toBe(404);
		expect((await api("GET", `/settings?offering=${OFFERING}`)).status).toBe(404);
	});

	it("shows live values for the workspace and course, and the copy in force for the offering", async () => {
		const { api } = await dashboard();
		const before = resolved((await api("GET", forCourse)).json, "offeringLayers", "instructorFilePrefix").value;
		await api("PUT", "/settings", { level: "instructor", id: WORKSPACE, set: { instructorFilePrefix: "NEW_" } });
		const { json } = await api("GET", forCourse);
		expect(resolved(json, "layers", "instructorFilePrefix")).toMatchObject({ value: "NEW_", source: "Workspace" });
		expect(resolved(json, "offeringLayers", "instructorFilePrefix").value).toBe(before);
	});

	it("reads live values for a plugin turned on after the offering's copy was made", async () => {
		const { api } = await dashboard({ installed: ["grading"], listed: [GRADING] });
		await api("PUT", "/settings", { level: "course", id: COURSE, set: { "grading.lateDays": 6 } });
		const { json } = await api("GET", forCourse);
		expect(json.settings.at(-1)).toMatchObject({ key: "grading.lateDays", title: "Late days" });
		expect(resolved(json, "offeringLayers", "grading.lateDays")).toMatchObject({ value: 6, source: "CS 210" });
	});

	it("names files it could not read", async () => {
		const { api, root } = await dashboard();
		await writeFile(path.join(root, "institutions.json"), "{ oops");
		expect((await api("GET", "/settings")).json.problems).toEqual([expect.stringMatching(/^institutions\.json: is not valid JSON/)]);
	});

	it("still answers when the private data folder cannot be used", async () => {
		const { api, root } = await dashboard();
		await writeFile(path.join(root, "settings.local.json"), JSON.stringify({ privateDataFolder: path.join(root, "private") }));
		expect((await api("GET", "/settings")).json.backups).toEqual({ location: null, recent: [], problem: expect.stringContaining("where git could commit student data") });
	});
});

describe("PUT /settings", () => {
	it("saves at each level and takes an override away again", async () => {
		const { api, readJson } = await dashboard();
		const courseFile = [COURSE, "course.json"];
		const offeringFile = [COURSE, "offerings", `${OFFERING}.json`];
		const before = await readJson(...offeringFile);
		expect((await api("PUT", "/settings", { level: "offering", id: OFFERING, set: { extensionLimit: 4 } })).status).toBe(204);
		expect(await readJson(...offeringFile)).toEqual({ ...before, settings: { ...before.settings, extensionLimit: 4 } });
		await api("PUT", "/settings", { level: "course", id: COURSE, set: { extensionLimit: 3 } });
		expect((await readJson(...courseFile)).settings.extensionLimit).toBe(3);
		await api("PUT", "/settings", { level: "course", id: COURSE, clear: ["extensionLimit"] });
		expect((await readJson(...courseFile)).settings?.extensionLimit).toBeUndefined();
	});

	it("answers 422 with a message for each value, and writes nothing", async () => {
		const { api, readJson } = await dashboard();
		const before = await readJson("settings.json");
		const set = { extensionLimit: 11, nope: 1, privateDataFolder: "/x", instructorFilePrefix: "ok" };
		const { status, json } = await api("PUT", "/settings", { level: "instructor", id: WORKSPACE, set, machine: { showTimeEstimates: true } });
		expect(status).toBe(422);
		expect(json.fields).toEqual({ extensionLimit: "must be 10 or less", nope: "is not a known setting", privateDataFolder: "is saved on this computer only", showTimeEstimates: "is not a setting for this computer only" });
		expect(await readJson("settings.json")).toEqual(before);
	});

	it("refuses a value the institution locks", async () => {
		const { api } = await dashboard();
		const gradeScale = { bands: [{ letter: "P", minPercent: 50 }, { letter: "F", minPercent: 0 }] };
		for (const [level, id] of [["course", COURSE], ["offering", OFFERING]]) expect((await api("PUT", "/settings", { level, id, set: { gradeScale } })).json.fields, level).toEqual({ gradeScale: expect.stringMatching(/^is locked by /) });
	});

	it("refuses a level or record that is not there", async () => {
		const { api } = await dashboard();
		for (const body of [{ level: "instructor", id: "other" }, { level: "course", id: OFFERING }, { level: "kit", id: WORKSPACE }, {}]) expect((await api("PUT", "/settings", { ...body, set: { extensionLimit: 1 } })).status).toBe(404);
	});

	it("never writes over a file it could not read", async () => {
		const { api, root } = await dashboard();
		await writeFile(path.join(root, "settings.json"), '{ "extensionLimit": 4, }');
		const { status, json } = await api("PUT", "/settings", { level: "instructor", id: WORKSPACE, set: { extensionLimit: 1 } });
		expect(status).toBe(409);
		expect(json.error).toMatch(/^Nothing was saved, because settings\.json has a problem/);
		expect(await readFile(path.join(root, "settings.json"), "utf8")).toBe('{ "extensionLimit": 4, }');
	});
});

describe("the private data folder", () => {
	const save = (/** @type {any} */ api, /** @type {string} */ privateDataFolder) => api("PUT", "/settings", { level: "instructor", id: WORKSPACE, machine: { privateDataFolder } });

	it("must be outside the workspace", async () => {
		const { api, root } = await dashboard();
		expect((await save(api, path.join(root, "private"))).json.fields).toEqual({ privateDataFolder: expect.stringContaining("must be a folder outside your workspace") });
	});

	it("cannot change while that would leave student data behind", async () => {
		const { api, privateData, home, readJson } = await dashboard();
		await mkdir(privateData);
		await writeFile(path.join(privateData, "private.db"), "x");
		const next = path.join(home, "moved");
		expect((await save(api, next)).json.fields).toEqual({ privateDataFolder: expect.stringContaining("would leave your student data behind") });
		await rename(privateData, next);
		expect((await save(api, next)).status).toBe(204);
		expect((await readJson("settings.local.json")).privateDataFolder).toBe(next);
	});
});

describe("pasted keys", () => {
	const KEY = "COURSE_KIT_AI_KEY";
	const save = (/** @type {any} */ api, /** @type {Record<string, unknown>} */ secrets) => api("PUT", "/settings", { level: "instructor", id: WORKSPACE, secrets });

	it("go to .env, owner-only, keep its other lines and are never sent back", async () => {
		const { api, root } = await dashboard();
		await writeFile(path.join(root, ".env"), `# mine\nOTHER="a b"\n${KEY}=old\n`);
		expect((await save(api, { [KEY]: "  sk-it's #1  " })).status).toBe(204);
		const file = path.join(root, ".env");
		expect(await readFile(file, "utf8")).toBe(`# mine\nOTHER="a b"\n${KEY}=\`sk-it's #1\`\n`);
		if (process.platform !== "win32") expect((await stat(file)).mode & 0o777).toBe(0o600);
		const { text, json } = await api("GET", "/settings");
		expect(json.envSet).toEqual([KEY]);
		expect(text).not.toContain("sk-it");
	});

	it("can only fill a variable that a setting names, with one line", async () => {
		const { api } = await dashboard();
		expect((await save(api, { NODE_OPTIONS: "--inspect" })).status).toBe(400);
		expect((await save(api, { [KEY]: "a\nNODE_OPTIONS=--inspect" })).json.fields).toEqual({ teachingAssistantKey: "must be one line of text" });
	});

	it("are refused when git would commit them", async () => {
		const { api, root } = await dashboard();
		execFileSync("git", ["init", "--quiet", root]);
		const { status, json } = await save(api, { [KEY]: "abc" });
		expect(status).toBe(409);
		expect(json.error).toContain(".gitignore");
		await writeFile(path.join(root, ".gitignore"), ".env\n");
		expect((await save(api, { [KEY]: "abc" })).status).toBe(204);
	});
});

describe("PUT /settings/institution", () => {
	it("changes the name and keeps everything else", async () => {
		const { api, readJson } = await dashboard();
		const before = await readJson("institutions.json");
		expect((await api("PUT", "/settings/institution", { id: INSTITUTION, name: " New College ", timezone: "America/Chicago" })).status).toBe(204);
		expect(await readJson("institutions.json")).toEqual({ ...before, institutions: [{ ...before.institutions[0], name: "New College", timezone: "America/Chicago" }] });
	});

	it("adds the first institution", async () => {
		const { api, root, readJson } = await dashboard();
		await writeFile(path.join(root, "institutions.json"), JSON.stringify({ institutions: [] }));
		expect((await api("GET", "/settings")).json.institution).toMatchObject({ id: null, name: "" });
		await api("PUT", "/settings/institution", { id: null, name: "State U", timezone: "UTC" });
		expect((await readJson("institutions.json")).institutions).toEqual([{ id: expect.stringMatching(/^state-u-/), name: "State U", timezone: "UTC" }]);
	});

	it("checks the name and time zone", async () => {
		const { api } = await dashboard();
		expect((await api("PUT", "/settings/institution", { id: INSTITUTION, name: " ", timezone: "Mars/Base" })).json.fields).toEqual({ name: "Enter the institution name.", timezone: "Choose a time zone from the list." });
		expect((await api("PUT", "/settings/institution", { id: "gone", name: "A", timezone: "UTC" })).status).toBe(404);
	});
});

describe("PUT /plugins/:id", () => {
	const at = (/** @type {string} */ name) => `/plugins/${encodeURIComponent(name)}`;

	it("turns a plugin on and off", async () => {
		const { api, readJson } = await dashboard({ installed: ["canvas"] });
		expect((await api("PUT", at(CANVAS), { enabled: true })).json).toMatchObject({ id: CANVAS, enabled: true });
		expect((await readJson("course-kit.json")).plugins).toEqual([CANVAS]);
		expect((await api("GET", "/plugins")).json.on).toEqual(["canvas"]);
		expect((await api("PUT", at(CANVAS), { enabled: false })).json).toMatchObject({ enabled: false });
	});

	it("says why a plugin that is on does not work, and still turns it off", async () => {
		const { api } = await dashboard({ installed: ["old"] });
		const name = "@example/course-kit-old";
		expect((await api("PUT", at(name), { enabled: true })).json).toMatchObject({ enabled: true, problem: expect.any(String) });
		expect((await api("PUT", at(name), { enabled: false })).json).not.toHaveProperty("problem");
	});

	it("never loads a package that is not an installed plugin", async () => {
		const { api, readJson } = await dashboard({ installed: ["notPlugin"] });
		for (const name of ["left-pad", "node:fs", "../x"]) expect((await api("PUT", at(name), { enabled: true })).status, name).toBe(404);
		expect((await readJson("course-kit.json")).plugins).toEqual([]);
	});
});

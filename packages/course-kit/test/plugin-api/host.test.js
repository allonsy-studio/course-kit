/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	checkLmsPlugins,
	checkPluginSettings,
	collectContributions,
	createContext,
	createDataApi,
	lmsPluginFor,
	loadPlugins,
	pluginDefaults,
	pluginCheckOptions,
	pluginSettingSchemas,
	readRoster,
	resolvePluginSettings,
	runCommand,
	writeFeedback,
	writeGrades,
} from "../../lib/plugin-api/index.js";
import { checkWorkspace, createOffering } from "../../lib/workspace/index.js";
import { CANVAS, COURSE, GRADING, INSTITUTION, TERM, pluginWorkspace } from "./helpers.js";

const OFFERING = "cs-210-spring-2027-01-wpr894";

/** The sample workspace with the grading and Canvas plugins on. */
async function setup() {
	const workspace = await pluginWorkspace({ installed: ["grading", "canvas"], listed: [GRADING, CANVAS] });
	const { plugins } = await loadPlugins(workspace);
	const [grading, canvas] = plugins;
	return { workspace, plugins, grading, canvas };
}

describe("the data API", () => {
	it("reads courses, offerings, terms and LMSs by ID", async () => {
		const { workspace } = await setup();
		const data = createDataApi(workspace);
		expect(data.workspace()).toEqual({ id: "instructor-sample-7hq2xd", name: "Sample instructor" });
		expect(data.courses().map((c) => c.id)).toEqual([COURSE]);
		expect(data.course(COURSE)?.code).toBe("CS 210");
		expect(data.institutions().map((i) => i.id)).toEqual([INSTITUTION]);
		expect(data.institution(INSTITUTION)?.name).toBe("Example College");
		expect(data.term(TERM)?.name).toBe("Spring 2027");
		expect(data.offerings({ courseId: COURSE }).map((o) => o.id)).toEqual([OFFERING]);
		expect(data.offerings({ status: "finished" })).toEqual([]);
		expect(data.offering(OFFERING)?.section).toBe("01");
		expect(data.lms(OFFERING)?.platform).toBe("canvas");
		expect(data.lms("nope")).toBeUndefined();
		expect(data.settings({ courseId: COURSE }).extensionLimit).toBe(3);
		expect(data.settings({ courseId: COURSE })).toBe(data.settings({ courseId: COURSE }));
	});

	it("hands out frozen copies with no file paths", async () => {
		const { workspace } = await setup();
		const data = createDataApi(workspace);
		const course = /** @type {any} */ (data.course(COURSE));
		expect(() => {
			course.title = "Changed";
		}).toThrow(TypeError);
		expect(() => {
			/** @type {any} */ (data.settings()).gradeScale.bands.pop();
		}).toThrow(TypeError);
		expect(Object.isFrozen(workspace.courses[0].data)).toBe(false);
		expect(JSON.stringify([data.courses(), data.offerings(), data.institutions(), data.workspace()])).not.toContain(workspace.root);
	});
});

describe("plugin settings", () => {
	it("prefix each key with the plugin ID and carry its title", async () => {
		const { plugins } = await setup();
		expect(pluginSettingSchemas(plugins).map((s) => [s.key, s.default, s.schema["x-plugin"]])).toEqual([
			["grading.suggestLevels", false, "Grading"],
			["grading.lateDays", 2, "Grading"],
		]);
		expect(pluginDefaults(plugins)).toEqual({ "grading.suggestLevels": false, "grading.lateDays": 2 });
	});

	it("cascade like the core settings, locks included", async () => {
		const { workspace, grading } = await setup();
		workspace.settings["grading.lateDays"] = 4;
		workspace.courses[0].data.settings = { "grading.lateDays": 5 };
		expect(resolvePluginSettings(workspace, grading).lateDays).toMatchObject({ value: 4, level: "instructor" });
		expect(resolvePluginSettings(workspace, grading, { courseId: COURSE }).lateDays).toMatchObject({ value: 5, level: "course" });
		const institution = workspace.institutions[0];
		institution.settings = { ...institution.settings, "grading.lateDays": 1 };
		institution.lockedSettings = [...(institution.lockedSettings ?? []), "grading.lateDays"];
		expect(resolvePluginSettings(workspace, grading, { courseId: COURSE }).lateDays).toMatchObject({ value: 1, lockedBy: "Example College pack 3.0.0", ignored: ["Workspace", "CS 210"] });
	});

	it("read live values for an offering made before the plugin was on, and its copy after", async () => {
		const { workspace, grading, plugins } = await setup();
		workspace.courses[0].data.settings = { "grading.lateDays": 5 };
		expect(resolvePluginSettings(workspace, grading, { offeringId: OFFERING }).lateDays).toMatchObject({ value: 5, level: "course" });
		const offering = createOffering(workspace, { courseId: COURSE, termId: TERM, section: "02", today: "2026-12-01", settingDefaults: pluginDefaults(plugins) });
		expect(offering.inForce?.settings["grading.lateDays"]).toEqual({ value: 5, from: "course" });
		workspace.courses[0].offerings.push({ data: offering, file: path.join(workspace.courses[0].dir, "offerings", `${offering.id}.json`) });
		workspace.courses[0].data.settings = { "grading.lateDays": 9 };
		expect(resolvePluginSettings(workspace, grading, { offeringId: offering.id }).lateDays).toMatchObject({ value: 5, level: "course" });
	});

	it("are checked against the plugin's schema, and known to checkWorkspace", async () => {
		const { workspace, plugins } = await setup();
		workspace.settings["grading.lateDays"] = 30;
		workspace.settings["grading.unknown"] = true;
		workspace.courses[0].offerings[0].data.settings = { "grading.suggestLevels": "yes" };
		expect(checkPluginSettings(workspace, plugins)).toEqual([
			{ severity: "error", file: "settings.json", path: "/grading.lateDays", message: "must be 14 or less" },
			{ severity: "error", file: `${COURSE}/offerings/${OFFERING}.json`, path: "/settings/grading.suggestLevels", message: "must be on or off (true or false)" },
		]);
		const warnings = checkWorkspace(workspace, { today: "2026-12-01", settings: pluginSettingSchemas(plugins) }).filter((i) => i.file === "settings.json");
		expect(warnings.map((i) => i.path)).toEqual(["/grading.unknown"]);
	});

	it("of an off plugin are named as its own by checkWorkspace", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading", "canvas"], listed: [CANVAS] });
		workspace.settings["grading.lateDays"] = 3;
		workspace.settings["mystery.key"] = 1;
		const warnings = checkWorkspace(workspace, { today: "2026-12-01", ...pluginCheckOptions(await loadPlugins(workspace)) }).filter((i) => i.file === "settings.json");
		expect(warnings.map((i) => i.message)).toEqual(["belongs to Grading, which is off. It does nothing until Grading is turned on.", "is not a known setting. A plugin that is not installed may own it."]);
	});

	it("report a plugin schema that cannot compile", async () => {
		const { workspace, grading } = await setup();
		workspace.settings["grading.lateDays"] = 1;
		const bad = { ...grading, version: "9.9.9", definition: { settings: { lateDays: { type: "nope", default: 1, title: "Late" } } } };
		expect(checkPluginSettings(workspace, [bad])[0]).toMatchObject({ file: GRADING, message: expect.stringContaining("cannot be used") });
	});
});

describe("contributions and commands", () => {
	it("prefix routes and commands with the plugin ID and make paths absolute", async () => {
		const { plugins, grading } = await setup();
		const found = collectContributions(plugins);
		expect([...found.commands.keys()]).toEqual(["grading:summary", "grading:tamper"]);
		expect(found.pages).toEqual([{ plugin: grading, route: "/plugins/grading/queue", title: "Grading queue", file: path.join(grading.dir, "pages", "queue.js"), nav: "Grading" }]);
		expect(found.components).toEqual([{ plugin: grading, globs: [path.join(grading.dir, "components", "*.webc")] }]);
		expect(found.skills[0].dir).toBe(path.join(grading.dir, "skills"));
		expect(found.migrations[0].dir).toBe(path.join(grading.dir, "migrations"));
		expect([...found.lms.keys()]).toEqual(["canvas"]);
	});

	it("run a command with the data API and the plugin's own settings", async () => {
		const { workspace, plugins } = await setup();
		workspace.settings["grading.lateDays"] = 3;
		expect(await runCommand(workspace, plugins, "grading:summary")).toEqual({ message: "grading: 1 offerings, 3 late days" });
		await expect(runCommand(workspace, plugins, "grading:tamper")).rejects.toThrow(TypeError);
		await expect(runCommand(workspace, plugins, "grading:nope")).rejects.toThrow('No command "grading:nope". Is its plugin turned on?');
	});

	it("check what a command hands back, as for every plugin: a message and plain files, nothing else", async () => {
		const { workspace, grading } = await setup();
		/** @param {any} result */
		const returning = (result) => [{ ...grading, definition: { commands: [{ name: "go", title: "Go", run: () => result }] } }];
		const file = { name: "report.csv", data: "a,b", mediaType: "text/csv", instructions: ["Save it."], extra: "dropped" };
		expect(await runCommand(workspace, returning(undefined), "grading:go")).toEqual({});
		expect(await runCommand(workspace, returning({ message: "Done.", files: [file], students: ["Ada"] }), "grading:go")).toEqual({ message: "Done.", files: [{ name: "report.csv", data: "a,b", mediaType: "text/csv", instructions: ["Save it."] }] });
		await expect(runCommand(workspace, returning({ files: [{ ...file, name: "../../escape.csv" }] }), "grading:go")).rejects.toThrow("without a plain file name");
		await expect(runCommand(workspace, returning("text"), "grading:go")).rejects.toThrow("returned something other than a message and a list of files");
	});

	it("validate data against a plugin's own schemas", async () => {
		const { workspace, grading } = await setup();
		const context = createContext(workspace, grading);
		expect(context.validate("rubric", { rows: ["Clarity"] })).toEqual([]);
		expect(context.validate("rubric", {})).toEqual([{ path: "", message: 'is missing "rows"' }]);
		expect(() => context.validate("nope", {})).toThrow(`${GRADING} has no schema "nope".`);
		expect(Object.isFrozen(context.plugin)).toBe(true);
	});
});

describe("the LMS contract", () => {
	const file = (/** @type {string} */ text) => ({ name: "roster.csv", data: new TextEncoder().encode(text) });

	it("finds the plugin for an offering by its LMS platform", async () => {
		const { workspace, plugins, canvas } = await setup();
		expect(lmsPluginFor(workspace, plugins, OFFERING)).toBe(canvas);
		workspace.courses[0].offerings[0].data.lmsId = "example-moodle";
		expect(lmsPluginFor(workspace, plugins, OFFERING)).toBeUndefined();
		expect(() => lmsPluginFor(workspace, plugins, "nope")).toThrow('No offering "nope"');
	});

	it("warns about offerings whose LMS no on plugin handles", async () => {
		const { workspace, plugins } = await setup();
		expect(checkLmsPlugins(workspace, plugins)).toEqual([]);
		const at = { severity: "warning", file: `${COURSE}/offerings/${OFFERING}.json`, path: "/lmsId" };
		workspace.courses[0].offerings[0].data.lmsId = "example-moodle";
		expect(checkLmsPlugins(workspace, plugins)).toEqual([{ ...at, message: "uses Moodle, but no plugin for moodle is on, so rosters and grades must be moved by hand." }]);
		delete workspace.institutions[0].lms?.[1].platform;
		expect(checkLmsPlugins(workspace, plugins)).toEqual([{ ...at, message: "uses Moodle, which has no platform set, so no plugin can send it grades. Set its platform, such as canvas." }]);
	});

	it("keeps only valid roster rows and the known fields", async () => {
		const { canvas } = await setup();
		const { students, problems } = await readRoster(canvas, file("id,name,email\n101,Ada Lovelace,ada@example.edu\n,No ID,\n101,Again,\n102,Grace Hopper,"));
		expect(students).toEqual([
			{ lmsUserId: "101", name: "Ada Lovelace", email: "ada@example.edu" },
			{ lmsUserId: "102", name: "Grace Hopper" },
		]);
		expect(problems).toEqual(["Row 2 has no LMS user ID or name.", 'Row 3 repeats the LMS user ID "101".']);
	});

	it("passes an export only IDs and scores, and checks the file it returns", async () => {
		const { workspace, canvas, grading } = await setup();
		const assignments = [{ id: "essay-1", title: "Essay 1", pointsPossible: 10 }];
		const grades = /** @type {any[]} */ ([{ lmsUserId: "101", assignmentId: "essay-1", score: 9, name: "Ada Lovelace" }]);
		const out = /** @type {any} */ (await writeGrades(workspace, canvas, { offeringId: OFFERING, assignments, grades }));
		expect(out.data).toBe("ID,Essay 1\n101,9");
		expect(out.instructions[1]).toBe("Got offering, lms, assignments, grades.");
		const feedback = await writeFeedback(workspace, canvas, { offeringId: OFFERING, assignments, feedback: [{ lmsUserId: "101", assignmentId: "essay-1", text: "Clear thesis." }] });
		expect(feedback.map((f) => f.name)).toEqual(["101.txt"]);
		await expect(writeGrades(workspace, grading, { offeringId: OFFERING, assignments, grades })).rejects.toThrow("cannot write grades");
		await expect(readRoster(grading, file(""))).rejects.toThrow("cannot read a roster");
	});

	it("rejects a file name with a folder in it", async () => {
		const { workspace, canvas } = await setup();
		const bad = { ...canvas, definition: { lms: { platform: "canvas", name: "Canvas", writeGrades: () => ({ name: "../grades.csv", data: "", mediaType: "text/csv", instructions: [] }) } } };
		await expect(writeGrades(workspace, bad, { offeringId: OFFERING, assignments: [], grades: [] })).rejects.toThrow("without a plain file name");
	});
});

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { settingDefaults, settingSchemas } from "@allons-y/course-kit/settings";
import type { Layer, SettingSchema } from "@allons-y/course-kit/settings";
import { describe, expect, it } from "vitest";
import { settingRows } from "../../src/pages/settings/model/rows.js";
import { summarize, toDefinition } from "../../src/pages/settings/model/schema.js";
import { matches } from "../../src/pages/settings/model/search.js";
import type { EditableLevel } from "../../src/pages/settings/model/types.js";

const setting = (key: string, schema: Record<string, unknown>): SettingSchema => ({ key, default: schema.default, title: key, description: "", schema });

// The kit's own tests cover the cascade; these cover what the page adds to it.
describe("settingRows", () => {
	const settings = [setting("limit", { type: "integer", default: 2 }), setting("grading.lateDays", { type: "integer", default: 0 })];
	const layers: Layer[] = [
		{ level: "institution", name: "Example College", values: { limit: 1 } },
		{ level: "course", name: "CS 210", values: { limit: 3, "grading.lateDays": 4 } },
	];
	const at = (level: EditableLevel) => settingRows({ settings, layers, machine: {} }, level);

	it("leaves out layers past the shown level", () => {
		expect(at("instructor")[0]).toMatchObject({ value: 1, source: "Example College", overridden: false });
		expect(at("offering")[0]).toMatchObject({ value: 3, source: "CS 210" });
	});

	it("marks a value as overridden only at the level that set it", () => {
		expect(at("course")[0]!.overridden).toBe(true);
		expect(at("offering")[0]!.overridden).toBe(false);
	});

	it("resolves plugin settings like core ones", () => {
		expect(at("course")[1]).toMatchObject({ value: 4, source: "CS 210" });
	});
});

describe("toDefinition", () => {
	const byKey = Object.fromEntries(settingSchemas().map((s) => [s.key, toDefinition(s)]));

	it("has a control for every core setting", () => {
		expect(byKey.teachingAssistant).toMatchObject({ type: "boolean", label: "Teaching assistant", ai: true });
		expect(byKey.teachingAssistantKey).toMatchObject({ type: "secret", dependsOn: "teachingAssistant" });
		expect(byKey.taDraftFeedback).toMatchObject({ plugin: "Grading", dependsOn: "teachingAssistant", ai: true });
		expect(byKey.instructorFilePrefix).toMatchObject({ type: "text", field: "Prefix", maxLength: 40 });
		expect(byKey.extensionLimit).toMatchObject({ type: "number", min: 0, max: 10, unit: "Per term" });
		expect(byKey.gradeScale).toMatchObject({ type: "summary" });
		expect(byKey.privateDataFolder).toMatchObject({ type: "path", machineLocal: true });
	});

	it("shows a plugin's setting read-only when the page has no control for its type", () => {
		expect(toDefinition(setting("grading.scale", { type: "array", "x-plugin": "Grading" }))).toMatchObject({ type: "summary", plugin: "Grading" });
	});

	it("fails loudly for a core setting the page cannot show", () => {
		expect(() => toDefinition(setting("odd", { type: "array" }))).toThrow(/no control/);
	});
});

describe("summarize", () => {
	it("puts structured values in words", () => {
		expect(summarize("gradeScale", settingDefaults().gradeScale)).toBe("A 93, A− 90, B+ 87, B 83, B− 80, C+ 77, C 73, C− 70, D 60, F below 60");
		expect(summarize("attendance", { waivedAbsences: 0, excusedCountsPresent: false })).toBe("0 waived absences; excused counts as absent");
		expect(summarize("attendance", { waivedAbsences: 1, excusedCountsPresent: true })).toBe("1 waived absence; excused counts as present");
	});
});

describe("matches", () => {
	it("matches every word, ignoring case and accents", () => {
		expect(matches("", "anything")).toBe(true);
		expect(matches("EXT lim", "Extension limit")).toBe(true);
		expect(matches("resume", "Résumé")).toBe(true);
		expect(matches("ext grade", "Extension limit")).toBe(false);
	});
});

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { describe, expect, it } from "vitest";
import { layersFor, resolveSettings } from "../../src/pages/settings/model/cascade.js";
import { CORE_SETTINGS, toDefinition } from "../../src/pages/settings/model/schema.js";
import { matches } from "../../src/pages/settings/model/search.js";
import { validateChanges, validateSetting } from "../../src/pages/settings/model/validate.js";
import type { Layer, NumberDefinition, SettingDefinition, TextDefinition } from "../../src/pages/settings/model/types.js";

const limit: NumberDefinition = { key: "limit", type: "number", default: 2, min: 0, max: 10, unit: "Per term", label: "Limit", description: "" };
const prefix: TextDefinition = { key: "prefix", type: "text", default: "X_", field: "Prefix", allowEmpty: true, maxLength: 10, label: "Prefix", description: "" };
const folder: SettingDefinition = { key: "folder", type: "path", default: "~/p", machineLocal: true, label: "Folder", description: "" };

const layers: Layer[] = [
	{ level: "offering", name: "Spring 2027", values: { limit: { value: 5 } } },
	{ level: "institution", name: "Example College", values: { limit: { value: 1 }, prefix: { value: "EC_", locked: true } } },
	{ level: "course", name: "CS 210", values: { limit: { value: 3 }, prefix: { value: "CS_" } } },
];

const at = (level: "instructor" | "course" | "offering", key: string) => resolveSettings([limit, prefix, folder], layersFor(layers, level), {}, level).find((r) => r.definition.key === key)!;

describe("resolveSettings", () => {
	it("uses the kit default when no layer sets a value", () => {
		const r = resolveSettings([limit], [], {}, "instructor")[0]!;
		expect(r).toMatchObject({ value: 2, source: "Kit default", sourceLevel: "kit", overridden: false });
	});

	it("lets the most specific level win, in cascade order whatever the input order", () => {
		expect(at("instructor", "limit")).toMatchObject({ value: 1, source: "Example College" });
		expect(at("course", "limit")).toMatchObject({ value: 3, source: "CS 210", overridden: true });
		expect(at("offering", "limit")).toMatchObject({ value: 5, source: "Spring 2027", overridden: true });
	});

	it("marks inherited values as not overridden at the shown level", () => {
		expect(at("instructor", "limit").overridden).toBe(false);
		expect(at("instructor", "prefix").overridden).toBe(false);
	});

	it("stops later levels from overriding a locked value", () => {
		expect(at("course", "prefix")).toMatchObject({ value: "EC_", source: "Example College", lockedBy: "Example College", overridden: false });
	});

	it("reads machine-local values from this computer only", () => {
		expect(resolveSettings([folder], layers, { folder: "/data" }, "course")[0]).toMatchObject({ value: "/data", source: "This computer only", sourceLevel: "machine" });
		expect(resolveSettings([folder], layers, {}, "course")[0]).toMatchObject({ value: "~/p", source: "Kit default" });
	});

	it("covers every core setting", () => {
		expect(resolveSettings(CORE_SETTINGS, [], {}, "instructor")).toHaveLength(CORE_SETTINGS.length);
	});
});

describe("CORE_SETTINGS from settings.schema.json", () => {
	const byKey = Object.fromEntries(CORE_SETTINGS.map((d) => [d.key, d]));

	it("keeps the schema's order and every core setting", () => {
		expect(CORE_SETTINGS.map((d) => d.key)).toEqual(["teachingAssistant", "teachingAssistantKey", "taSuggestLevels", "taDraftFeedback", "instructorFilePrefix", "extensionLimit", "showTimeEstimates", "gradeScale", "attendance", "privateDataFolder", "backupFolder"]);
	});

	it("maps each control and its annotations", () => {
		expect(byKey.teachingAssistant).toMatchObject({ type: "boolean", default: false, label: "Teaching assistant", ai: true });
		expect(byKey.teachingAssistantKey).toMatchObject({ type: "secret", default: "", envVar: "COURSE_KIT_AI_KEY", dependsOn: "teachingAssistant" });
		expect(byKey.taDraftFeedback).toMatchObject({ plugin: "Grading", dependsOn: "teachingAssistant", ai: true });
		expect(byKey.instructorFilePrefix).toMatchObject({ type: "text", default: "INSTRUCTOR-ONLY_", field: "Prefix", maxLength: 40, allowEmpty: true });
		expect(byKey.extensionLimit).toMatchObject({ type: "number", default: 2, min: 0, max: 10, unit: "Per term" });
		expect(byKey.privateDataFolder).toMatchObject({ type: "path", machineLocal: true });
		expect(byKey.backupFolder).toMatchObject({ type: "path", default: "", machineLocal: true });
	});

	it("summarizes structured values", () => {
		expect(byKey.gradeScale).toMatchObject({ type: "summary", default: "A 93, A− 90, B+ 87, B 83, B− 80, C+ 77, C 73, C− 70, D 60, F below 60" });
		expect(byKey.attendance?.default).toBe("0 waived absences; excused counts as absent");
		expect(toDefinition("attendance", { "x-control": "summary", default: { waivedAbsences: 1, excusedCountsPresent: true } }).default).toBe("1 waived absence; excused counts as present");
	});

	it("fails loudly for a property the page cannot show", () => {
		expect(() => toDefinition("odd", { type: "array" })).toThrow(/no control/);
		expect(toDefinition("required", { type: "string", minLength: 1, default: "x" })).not.toHaveProperty("allowEmpty");
	});
});

describe("validateSetting", () => {
	it("accepts whole numbers in range and rejects the rest", () => {
		expect(validateSetting(limit, 0)).toBeNull();
		expect(validateSetting(limit, 10)).toBeNull();
		expect(validateSetting(limit, 11)).toMatch(/out of range/);
		expect(validateSetting(limit, -1)).toMatch(/0 to 10/);
		expect(validateSetting(limit, 1.5)).toMatch(/whole number/);
		expect(validateSetting(limit, Number.NaN)).toMatch(/whole number/);
	});

	it("allows an empty prefix but not file-name characters or long values", () => {
		expect(validateSetting(prefix, "")).toBeNull();
		expect(validateSetting(prefix, "A/B")).toMatch(/file names/);
		expect(validateSetting(prefix, "x".repeat(11))).toMatch(/10 characters/);
	});

	it("collects messages by key", () => {
		expect(validateChanges([limit, prefix], { limit: 12, prefix: "ok" })).toEqual({ limit: expect.stringMatching(/out of range/) });
		expect(validateChanges([limit], { nope: 1 })).toEqual({ nope: "Unknown setting." });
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

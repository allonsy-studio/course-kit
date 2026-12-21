/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import settingsSchema from "@allons-y/course-kit/schemas/workspace/settings.schema.json" with { type: "json" };
import type { SettingDefinition } from "./types.js";

/** One property of `settings.schema.json`, with the `x-` annotations the page reads. */
export interface SettingProperty {
	type?: string;
	default?: unknown;
	title?: string;
	description?: string;
	minimum?: number;
	maximum?: number;
	maxLength?: number;
	minLength?: number;
	"x-control"?: "secret" | "path" | "summary";
	"x-ai"?: boolean;
	"x-dependsOn"?: string;
	"x-field"?: string;
	"x-machineLocal"?: boolean;
	"x-plugin"?: string;
	"x-unit"?: string;
}

interface Band {
	letter: string;
	minPercent: number;
}

/** Short text for a structured value the page shows read-only. */
function summarize(key: string, value: unknown): string {
	if (key === "gradeScale") {
		const bands = (value as { bands: Band[] }).bands;
		return bands.map((b) => (b.minPercent > 0 ? `${b.letter} ${b.minPercent}` : `${b.letter} below ${bands.at(-2)?.minPercent ?? 0}`)).join(", ");
	}
	if (key === "attendance") {
		const rule = value as { waivedAbsences: number; excusedCountsPresent: boolean };
		return `${rule.waivedAbsences} waived ${rule.waivedAbsences === 1 ? "absence" : "absences"}; excused counts as ${rule.excusedCountsPresent ? "present" : "absent"}`;
	}
	return JSON.stringify(value);
}

/**
 * Turns one schema property into what the Settings page renders.
 * @throws {Error} for a property the page has no control for, so a schema change fails the tests
 */
export function toDefinition(key: string, p: SettingProperty): SettingDefinition {
	const base = {
		key,
		label: p.title ?? key,
		description: p.description ?? "",
		...(p["x-plugin"] && { plugin: p["x-plugin"] }),
		...(p["x-machineLocal"] && { machineLocal: true }),
		...(p["x-dependsOn"] && { dependsOn: p["x-dependsOn"] }),
		...(p["x-ai"] && { ai: true }),
	};
	switch (p["x-control"]) {
		case "secret":
			return { ...base, type: "secret", default: "", envVar: String(p.default) };
		case "path":
			return { ...base, type: "path", default: String(p.default) };
		case "summary":
			return { ...base, type: "summary", default: summarize(key, p.default) };
	}
	switch (p.type) {
		case "boolean":
			return { ...base, type: "boolean", default: Boolean(p.default) };
		case "integer":
			return { ...base, type: "number", default: Number(p.default), min: p.minimum ?? 0, max: p.maximum ?? Number.MAX_SAFE_INTEGER, unit: p["x-unit"] ?? "" };
		case "string":
			return { ...base, type: "text", default: String(p.default), field: p["x-field"] ?? base.label, ...(p.maxLength && { maxLength: p.maxLength }), ...(!p.minLength && { allowEmpty: true }) };
	}
	throw new Error(`Setting "${key}" has no control on the Settings page.`);
}

/** Core settings shown in General, in schema order. Plugins add theirs through the settings API. */
export const CORE_SETTINGS: SettingDefinition[] = Object.entries(settingsSchema.properties as Record<string, SettingProperty>)
	.filter(([key]) => key !== "$schema")
	.map(([key, property]) => toDefinition(key, property));

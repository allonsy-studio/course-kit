/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { SettingSchema } from "@allons-y/course-kit/settings";
import type { SettingDefinition } from "./types.js";

/** The parts of a setting's schema the page reads. */
interface SettingProperty {
	type?: string;
	minimum?: number;
	maximum?: number;
	maxLength?: number;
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
export function summarize(key: string, value: unknown): string {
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
 * Turns a kit or plugin setting into what the Settings page renders.
 * @throws {Error} for a core setting the page has no control for, so a schema change fails the tests
 */
export function toDefinition({ key, title, description, schema }: SettingSchema): SettingDefinition {
	const p = schema as SettingProperty;
	const base = {
		key,
		label: title,
		description,
		...(p["x-plugin"] && { plugin: p["x-plugin"] }),
		...(p["x-machineLocal"] && { machineLocal: true }),
		...(p["x-dependsOn"] && { dependsOn: p["x-dependsOn"] }),
		...(p["x-ai"] && { ai: true }),
	};
	switch (p["x-control"]) {
		case "secret":
			return { ...base, type: "secret" };
		case "path":
			return { ...base, type: "path" };
		case "summary":
			return { ...base, type: "summary" };
	}
	switch (p.type) {
		case "boolean":
			return { ...base, type: "boolean" };
		case "integer":
			return { ...base, type: "number", min: p.minimum ?? 0, max: p.maximum ?? Number.MAX_SAFE_INTEGER, unit: p["x-unit"] ?? "" };
		case "string":
			return { ...base, type: "text", field: p["x-field"] ?? base.label, ...(p.maxLength && { maxLength: p.maxLength }) };
	}
	// A plugin can use types this page has no control for yet. Its value still shows.
	if (p["x-plugin"]) return { ...base, type: "summary" };
	throw new Error(`Setting "${key}" has no control on the Settings page.`);
}

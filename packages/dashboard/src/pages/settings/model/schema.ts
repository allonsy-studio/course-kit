/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { SettingDefinition } from "./types.js";

/** Core settings shown in General. Plugins add theirs through the settings API. */
export const CORE_SETTINGS: SettingDefinition[] = [
	{ key: "teachingAssistant", type: "boolean", default: false, label: "Teaching assistant", description: "AI help for grading. Each task turns on separately.", ai: true },
	{ key: "teachingAssistantKey", type: "secret", default: "", envVar: "COURSE_KIT_AI_KEY", label: "Model API key", description: "Saved to the git-ignored .env file on this computer and never shown again.", dependsOn: "teachingAssistant" },
	{ key: "taSuggestLevels", type: "boolean", default: false, label: "Suggest rubric levels", description: "Proposes a level for each rubric row. You confirm every score.", dependsOn: "teachingAssistant", ai: true, plugin: "Grading" },
	{ key: "taDraftFeedback", type: "boolean", default: false, label: "Draft feedback", description: "Writes a first draft of feedback for you to edit.", dependsOn: "teachingAssistant", ai: true, plugin: "Grading" },
	{ key: "instructorFilePrefix", type: "text", default: "INSTRUCTOR-ONLY_", field: "Prefix", maxLength: 40, allowEmpty: true, label: "Instructor file prefix", description: "Added to answer keys, plans and notes. Leave empty to turn labelling off." },
	{ key: "extensionLimit", type: "number", default: 2, min: 0, max: 10, unit: "Per term", label: "Extension limit", description: "Extensions each student may use per term." },
	{ key: "showTimeEstimates", type: "boolean", default: false, label: "Time estimates", description: "Shows how long each step usually takes." },
	{ key: "gradeScale", type: "summary", default: "A 93, A− 90, B+ 87, B 83, B− 80, C+ 77, C 73, C− 70, D 60", label: "Grade scale", description: "Letter cut-offs." },
	{ key: "privateDataFolder", type: "path", default: "~/instructor-private", machineLocal: true, label: "Private data folder", description: "Where private.db and student files live." },
];

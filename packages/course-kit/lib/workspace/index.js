/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/**
 * The workspace model: course-kit.json, settings.json, institutions.json, courses and their
 * offerings. Plugins and the dashboard read course and college data through these functions,
 * never by file path.
 * @module
 */

export { LEVELS, resolveSettings, valuesOf } from "./cascade.js";
export { checkWorkspace } from "./check.js";
export { FILES, loadWorkspace, offeringFile, saveFile, writeJson } from "./files.js";
export { createId, ID_PATTERN, isId, slugify } from "./ids.js";
export { createOffering, defaultLms, indexWorkspace, isChoosable, settingsLayers, takeInForce, todayIn, workspaceIds, workspaceSettings } from "./model.js";
export { planMeetings, weekdayOf } from "./schedule.js";
export { readSchema, validate, validateAgainst, validateSettings } from "./schemas.js";
export { machineKeys, settingDefaults, settingSchemas } from "./settings.js";

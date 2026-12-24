/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/**
 * The settings cascade and definitions without file access, for the dashboard's browser code.
 * Server code uses `@allons-y/course-kit/workspace`, which has these and more.
 * @module
 */

/** @typedef {import("./workspace/cascade.js").Layer} Layer */
/** @typedef {import("./workspace/cascade.js").Level} Level */
/** @typedef {import("./workspace/cascade.js").Resolved} Resolved */
/** @typedef {import("./workspace/settings.js").SettingSchema} SettingSchema */

export { LEVELS, resolveSettings, valuesOf } from "./workspace/cascade.js";
export { machineKeys, settingDefaults, settingSchemas } from "./workspace/settings.js";

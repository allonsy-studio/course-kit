/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import settingsSchema from "../../schemas/workspace/settings.schema.json" with { type: "json" };

/**
 * @typedef {object} SettingSchema one property of `settings.schema.json`
 * @property {string} key
 * @property {unknown} default
 * @property {string} title
 * @property {string} description
 * @property {Record<string, unknown>} schema the property as written, with its `x-` annotations
 */

/** @type {SettingSchema[] | undefined} */
let cached;

/**
 * Every core setting, in the order the Settings page shows them.
 * @returns {readonly SettingSchema[]}
 */
export function settingSchemas() {
	if (!cached) {
		/** @type {Record<string, any>} */
		const properties = settingsSchema.properties;
		cached = Object.entries(properties)
			.filter(([key]) => key !== "$schema")
			.map(([key, schema]) => ({ key, default: schema.default, title: schema.title, description: schema.description, schema }));
	}
	return cached;
}

/**
 * Defaults by key. A fresh copy, so callers can change it.
 * @param {readonly SettingSchema[]} [schemas] the core settings unless given
 * @returns {Record<string, unknown>}
 */
export const settingDefaults = (schemas = settingSchemas()) => Object.fromEntries(schemas.map((s) => [s.key, structuredClone(s.default)]));

/**
 * Settings kept in settings.local.json on this computer, never in a committed file.
 * @param {readonly SettingSchema[]} [schemas] the core settings unless given
 * @returns {Set<string>}
 */
export const machineKeys = (schemas = settingSchemas()) => new Set(schemas.filter((s) => s.schema["x-machineLocal"]).map((s) => s.key));

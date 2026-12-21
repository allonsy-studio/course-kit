/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { readSchema } from "./schemas.js";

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
		const { properties } = readSchema("settings");
		cached = Object.entries(properties)
			.filter(([key]) => key !== "$schema")
			.map(([key, schema]) => ({ key, default: schema.default, title: schema.title, description: schema.description, schema }));
	}
	return cached;
}

/**
 * Kit defaults by key. A fresh copy, so callers can change it.
 * @returns {Record<string, unknown>}
 */
export const settingDefaults = () => Object.fromEntries(settingSchemas().map((s) => [s.key, structuredClone(s.default)]));

/**
 * Settings kept in settings.local.json on this computer, never in a committed file.
 * @returns {Set<string>}
 */
export const machineKeys = () => new Set(settingSchemas().filter((s) => s.schema["x-machineLocal"]).map((s) => s.key));

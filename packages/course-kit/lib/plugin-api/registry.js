/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import path from "node:path";
import { FILES, saveFile } from "../workspace/files.js";
import { loadPlugins } from "./loader.js";

/** @typedef {import("../workspace/types.js").Workspace} Workspace */
/** @typedef {import("../workspace/types.js").WorkspaceConfig} WorkspaceConfig */

/**
 * Whether a plugin is on: listed in course-kit.json.
 * @param {WorkspaceConfig} config
 * @param {string} name npm package name
 */
export const isEnabled = (config, name) => (config.plugins ?? []).includes(name);

/**
 * course-kit.json with a plugin turned on (added to the list) or off (taken out). Its settings
 * stay in the settings files, so turning it on again brings them back. Returns a new object.
 * @param {WorkspaceConfig} config
 * @param {string} name npm package name
 * @param {boolean} enabled
 * @returns {WorkspaceConfig}
 */
export function setPluginEnabled(config, name, enabled) {
	const { plugins = [], ...rest } = config;
	const kept = plugins.filter((p) => p !== name);
	if (enabled) kept.push(name);
	return kept.length ? { ...rest, plugins: kept } : rest;
}

/**
 * Turns a plugin on or off, saves course-kit.json safely, and loads the plugins again so a
 * Settings switch shows the result at once.
 * @param {Workspace} workspace updated in place
 * @param {string} name npm package name
 * @param {boolean} enabled
 * @param {import("./loader.js").LoadOptions} [options]
 * @returns {Promise<import("./loader.js").PluginSet>} the plugins as they now stand
 */
export async function savePluginEnabled(workspace, name, enabled, options) {
	const config = setPluginEnabled(workspace.config, name, enabled);
	await saveFile("course-kit", path.join(workspace.root, FILES.config), config);
	workspace.config = config;
	return loadPlugins(workspace, options);
}

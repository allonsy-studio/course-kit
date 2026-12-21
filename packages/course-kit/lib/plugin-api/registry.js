/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import path from "node:path";
import { FILES, saveFile } from "../workspace/files.js";

/** @typedef {import("../workspace/types.js").Workspace} Workspace */
/** @typedef {import("../workspace/types.js").WorkspaceConfig} WorkspaceConfig */

/**
 * Whether course-kit.json turns a plugin on. Off until enabled.
 * @param {WorkspaceConfig} config
 * @param {string} name npm package name
 */
export const isEnabled = (config, name) => (config.plugins ?? []).some((p) => p.name === name && p.enabled);

/**
 * course-kit.json with a plugin turned on or off. A plugin not yet listed is added at the end.
 * Returns a new object and leaves the given one as it was.
 * @param {WorkspaceConfig} config
 * @param {string} name npm package name
 * @param {boolean} enabled
 * @returns {WorkspaceConfig}
 */
export function setPluginEnabled(config, name, enabled) {
	const plugins = config.plugins ?? [];
	const listed = plugins.some((p) => p.name === name);
	return { ...config, plugins: listed ? plugins.map((p) => (p.name === name ? { ...p, enabled } : p)) : [...plugins, { name, enabled }] };
}

/**
 * course-kit.json without a plugin, for after it is uninstalled. Its settings stay in the
 * settings files, so installing it again brings them back.
 * @param {WorkspaceConfig} config
 * @param {string} name
 * @returns {WorkspaceConfig}
 */
export function removePlugin(config, name) {
	const { plugins, ...rest } = config;
	const kept = (plugins ?? []).filter((p) => p.name !== name);
	return kept.length ? { ...rest, plugins: kept } : rest;
}

/**
 * Turns a plugin on or off and saves course-kit.json safely. The loaded workspace is updated
 * too, so load the plugins again to apply it.
 * @param {Workspace} workspace
 * @param {string} name npm package name
 * @param {boolean} enabled
 * @returns {Promise<WorkspaceConfig>} the saved file
 */
export async function savePluginEnabled(workspace, name, enabled) {
	const config = setPluginEnabled(workspace.config, name, enabled);
	await saveFile("course-kit", path.join(workspace.root, FILES.config), config);
	workspace.config = config;
	return config;
}

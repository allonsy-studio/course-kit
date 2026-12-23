/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/**
 * The plugin API: how a plugin declares what it adds, how the kit finds, enables and loads
 * plugins, the read-only data API they read course and college data through, and the LMS
 * contract. Plugin authors need only `definePlugin` and the types; the rest is for the host.
 * @module
 */

export { checkDefinition, checkManifest, definePlugin, PLUGIN_API_VERSION, PLUGIN_ID_PATTERN } from "./define.js";
export { createDataApi } from "./data.js";
export { checkFile, checkLmsPlugins, collectContributions, createContext, lmsPluginFor, readRoster, runCommand, writeFeedback, writeGrades } from "./host.js";
export { findPackage, loadPlugins } from "./loader.js";
export { isEnabled, savePluginEnabled, setPluginEnabled } from "./registry.js";
export { checkPluginSettings, pluginCheckOptions, pluginDefaults, pluginSettingSchemas, resolvePluginSettings, settingKey } from "./settings.js";

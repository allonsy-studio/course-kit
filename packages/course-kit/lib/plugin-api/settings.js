/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import path from "node:path";
import { resolveSettings } from "../workspace/cascade.js";
import { FILES } from "../workspace/files.js";
import { indexWorkspace, settingsLayers } from "../workspace/model.js";
import { validateAgainst } from "../workspace/schemas.js";

/** @typedef {import("./types.js").LoadedPlugin} LoadedPlugin */
/** @typedef {import("../workspace/cascade.js").Resolved} Resolved */
/** @typedef {import("../workspace/model.js").Scope} Scope */
/** @typedef {import("../workspace/settings.js").SettingSchema} SettingSchema */
/** @typedef {import("../workspace/types.js").Issue} Issue */
/** @typedef {import("../workspace/types.js").Workspace} Workspace */

/**
 * The key a plugin setting is stored under in every settings file: `<plugin id>.<key>`.
 * @param {LoadedPlugin} plugin
 * @param {string} key
 */
export const settingKey = (plugin, key) => `${plugin.manifest.id}.${key}`;

/**
 * `checkWorkspace` options for a plugin set: the on plugins' settings are known, and saved
 * settings of off plugins are named as theirs.
 * @param {{ statuses: readonly import("./types.js").PluginStatus[], plugins: readonly LoadedPlugin[] }} set from `loadPlugins`
 * @returns {{ settings: SettingSchema[], offPlugins: Record<string, string> }}
 */
export const pluginCheckOptions = ({ statuses, plugins }) => ({
	settings: pluginSettingSchemas(plugins),
	offPlugins: Object.fromEntries(statuses.flatMap((s) => (s.state === "off" && s.id && s.title ? [[s.id, s.title]] : []))),
});

/**
 * Enabled plugins' settings, shaped like the core ones so the Settings page and
 * `checkWorkspace` treat them alike. Each carries `x-plugin` with the plugin's title.
 * @param {readonly LoadedPlugin[]} plugins
 * @returns {SettingSchema[]}
 */
export function pluginSettingSchemas(plugins) {
	return plugins.flatMap((plugin) =>
		Object.entries(plugin.definition.settings ?? {}).map(([key, property]) => {
			const schema = { ...property, "x-plugin": plugin.manifest.title };
			return { key: settingKey(plugin, key), default: property.default, title: String(property.title), description: String(property.description ?? ""), schema };
		}),
	);
}

/**
 * Enabled plugins' defaults by stored key. Pass to `createOffering` so a new offering's
 * in-force copy keeps plugin settings too.
 * @param {readonly LoadedPlugin[]} plugins
 * @returns {Record<string, unknown>}
 */
export const pluginDefaults = (plugins) => Object.fromEntries(pluginSettingSchemas(plugins).map((s) => [s.key, structuredClone(s.default)]));

/**
 * Resolves one plugin's settings through the same cascade as the core ones. An offering's
 * in-force copy applies when it holds this plugin's keys; one made before the plugin was
 * turned on reads the live values instead.
 * @param {Workspace} workspace
 * @param {LoadedPlugin} plugin
 * @param {Scope} [scope]
 * @returns {Record<string, Resolved>} by key without the `<id>.` prefix
 */
export function resolvePluginSettings(workspace, plugin, scope = {}) {
	const defaults = pluginDefaults([plugin]);
	const keys = Object.keys(defaults);
	const offering = scope.offeringId ? indexWorkspace(workspace).offerings.get(scope.offeringId)?.offering : undefined;
	const live = !keys.some((key) => offering?.inForce && Object.hasOwn(offering.inForce.settings, key));
	const machineKeys = new Set(pluginSettingSchemas([plugin]).filter((s) => s.schema["x-machineLocal"]).map((s) => s.key));
	const resolved = resolveSettings(defaults, settingsLayers(workspace, scope, { live }), { machine: workspace.machine, machineKeys });
	const prefix = `${plugin.manifest.id}.`.length;
	return Object.fromEntries(Object.entries(resolved).map(([key, r]) => [key.slice(prefix), r]));
}

/**
 * Checks plugin setting values in every settings file against each plugin's own schema.
 * Unknown keys are `checkWorkspace`'s job; pass it `pluginSettingSchemas` too.
 * @param {Workspace} workspace
 * @param {readonly LoadedPlugin[]} plugins
 * @returns {Issue[]}
 */
export function checkPluginSettings(workspace, plugins) {
	/** @type {Issue[]} */
	const issues = [];
	const rel = (/** @type {string} */ file) => path.relative(workspace.root, file).split(path.sep).join("/");
	/** @typedef {{ values: Record<string, unknown> | undefined, file: string, pointer: string }} Place */
	/** @type {Place[]} */
	const places = [
		{ values: workspace.settings, file: FILES.settings, pointer: "" },
		{ values: workspace.machine, file: FILES.machine, pointer: "" },
		...workspace.institutions.flatMap((institution, i) => [
			{ values: institution.settings, file: FILES.institutions, pointer: `/institutions/${i}/settings` },
			{ values: institution.localSettings, file: FILES.institutions, pointer: `/institutions/${i}/localSettings` },
		]),
		...workspace.courses.flatMap((course) => [
			{ values: course.data.settings, file: rel(path.join(course.dir, FILES.course)), pointer: "/settings" },
			...course.offerings.map(({ data, file }) => ({ values: data.settings, file: rel(file), pointer: "/settings" })),
		]),
	];
	for (const plugin of plugins) {
		const properties = Object.fromEntries(Object.entries(plugin.definition.settings ?? {}).map(([key, schema]) => [settingKey(plugin, key), schema]));
		if (!Object.keys(properties).length) continue;
		const schema = { $id: `/schemas/plugins/${plugin.manifest.id}/${plugin.version}/settings.schema.json`, type: "object", properties };
		for (const { values, file, pointer } of places) {
			if (!values) continue;
			const own = Object.fromEntries(Object.entries(values).filter(([key]) => Object.hasOwn(properties, key)));
			if (!Object.keys(own).length) continue;
			try {
				for (const error of validateAgainst(schema, own)) issues.push({ severity: "error", file, path: `${pointer}${error.path}`, message: error.message });
			} catch (error) {
				issues.push({ severity: "error", file: plugin.name, path: "", message: `has a settings schema that cannot be used: ${/** @type {Error} */ (error).message}` });
				break;
			}
		}
	}
	return issues;
}

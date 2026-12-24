/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/** @typedef {import("./types.js").PluginDefinition} PluginDefinition */
/** @typedef {import("./types.js").PluginManifest} PluginManifest */

/** The plugin API version this kit provides. Raised only for a breaking change to the interface. */
export const PLUGIN_API_VERSION = 1;

/** A plugin ID: short, lowercase, permanent. */
export const PLUGIN_ID_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;

const NAME = /^[a-z][a-z0-9-]*$/;
const PATH = /^[a-z0-9][a-z0-9-]*(\/[a-z0-9][a-z0-9-]*)*$/;
const KEY = /^[a-z][a-zA-Z0-9]*$/;

/**
 * Declares a plugin. Returns the definition unchanged; it exists for editor help and so every
 * plugin reads the same way. The kit checks the definition when it loads the plugin.
 * @param {PluginDefinition} definition
 * @returns {PluginDefinition}
 */
export const definePlugin = (definition) => definition;

/** @param {unknown} value */
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
/** @param {unknown} value */
const isText = (value) => typeof value === "string" && value.length > 0;

/**
 * Problems with a package.json `courseKit` field.
 * @param {unknown} manifest
 * @returns {string[]} empty when it can be used
 */
export function checkManifest(manifest) {
	if (!isObject(manifest)) return ['has no "courseKit" field, so it is not a course-kit plugin'];
	const m = /** @type {Record<string, unknown>} */ (manifest);
	/** @type {string[]} */
	const out = [];
	if (typeof m.id !== "string" || !PLUGIN_ID_PATTERN.test(m.id)) out.push('"courseKit.id" must be lowercase letters, digits and hyphens, starting with a letter, at most 32 characters');
	if (!Number.isInteger(m.apiVersion)) out.push('"courseKit.apiVersion" must be a whole number');
	if (!isText(m.title)) out.push('"courseKit.title" is missing');
	if (!isText(m.entry)) out.push('"courseKit.entry" is missing');
	return out;
}

/**
 * Problems with a plugin definition. Paths are checked by the loader, which knows the package folder.
 * @param {unknown} definition
 * @returns {string[]} empty when it can be used
 */
export function checkDefinition(definition) {
	if (!isObject(definition)) return ["does not export a plugin definition as its default export"];
	const d = /** @type {Record<string, any>} */ (definition);
	/** @type {string[]} */
	const out = [];
	const list = (/** @type {string} */ key) => {
		if (d[key] === undefined) return [];
		if (Array.isArray(d[key])) return d[key];
		out.push(`"${key}" must be a list`);
		return [];
	};
	const unique = (/** @type {string} */ kind, /** @type {Set<string>} */ seen, /** @type {string} */ value) => {
		if (seen.has(value)) out.push(`has two ${kind} named "${value}"`);
		seen.add(value);
	};

	if (d.settings !== undefined) {
		if (!isObject(d.settings)) out.push('"settings" must be an object of JSON Schema properties');
		else
			for (const [key, schema] of Object.entries(d.settings)) {
				if (!KEY.test(key)) out.push(`setting "${key}" must be camelCase letters and digits`);
				if (!isObject(schema) || !("default" in schema)) out.push(`setting "${key}" needs a "default"`);
				else if (!isText(schema.title)) out.push(`setting "${key}" needs a "title"`);
			}
	}
	if (d.schemas !== undefined) {
		if (!isObject(d.schemas)) out.push('"schemas" must be an object of JSON Schemas by name');
		else for (const [name, schema] of Object.entries(d.schemas)) if (!NAME.test(name) || !isObject(schema)) out.push(`schema "${name}" needs a lowercase name and a JSON Schema object`);
	}
	const commands = new Set();
	for (const command of list("commands")) {
		if (!isObject(command) || typeof command.name !== "string" || !NAME.test(command.name)) out.push("every command needs a lowercase, hyphenated name");
		else {
			unique("commands", commands, command.name);
			if (!isText(command.title)) out.push(`command "${command.name}" needs a title`);
			if (typeof command.run !== "function") out.push(`command "${command.name}" needs a run function`);
		}
	}
	if (d.committed !== undefined) {
		if (!isObject(d.committed)) out.push('"committed" must be an object of tables by name');
		else
			for (const [name, table] of Object.entries(d.committed))
				if (!isObject(table) || !Array.isArray(table.columns) || !table.columns.length || !table.columns.every(isText) || !isText(table.sql)) out.push(`committed table "${name}" needs a list of "columns" and the "sql" that creates it`);
	}
	const checks = new Set();
	for (const check of list("checks")) {
		if (!isObject(check) || !isText(check.name)) out.push("every check needs a name");
		else {
			unique("checks", checks, check.name);
			if (!Array.isArray(check.needs) || !check.needs.every(isText)) out.push(`check "${check.name}" needs a "needs" list of committed tables, which may be empty`);
			if (!isText(check.sql)) out.push(`check "${check.name}" needs "sql"`);
			if (![undefined, "link", "file"].includes(check.kind)) out.push(`check "${check.name}" has an unknown kind; use "link" or "file"`);
			else if (check.kind !== "file" && check.severity !== "error" && check.severity !== "warning") out.push(`check "${check.name}" needs a severity of "error" or "warning"`);
		}
	}
	const pages = new Set();
	for (const page of list("pages")) {
		if (!isObject(page) || typeof page.path !== "string" || !PATH.test(page.path)) out.push("every page needs a lowercase path such as \"queue\" or \"queue/row\"");
		else {
			unique("pages", pages, page.path);
			if (!isText(page.title)) out.push(`page "${page.path}" needs a title`);
			if (!isText(page.entry)) out.push(`page "${page.path}" needs an entry module`);
		}
	}
	for (const glob of list("components")) if (!isText(glob)) out.push('"components" must list file globs');
	for (const key of ["migrations", "skills"]) if (d[key] !== undefined && !isText(d[key])) out.push(`"${key}" must be a folder in the package`);
	if (d.lms !== undefined) out.push(...checkLms(d.lms));
	return out;
}

/**
 * Problems with an LMS adapter.
 * @param {unknown} lms
 * @returns {string[]}
 */
function checkLms(lms) {
	if (!isObject(lms)) return ['"lms" must be an object'];
	const l = /** @type {Record<string, unknown>} */ (lms);
	/** @type {string[]} */
	const out = [];
	if (typeof l.platform !== "string" || !/^[a-z][a-z0-9-]{0,39}$/.test(l.platform)) out.push('"lms.platform" must be a lowercase name such as "canvas"');
	if (!isText(l.name)) out.push('"lms.name" is missing');
	for (const key of ["readRoster", "writeGrades", "writeFeedback"]) if (l[key] !== undefined && typeof l[key] !== "function") out.push(`"lms.${key}" must be a function`);
	if (!l.readRoster && !l.writeGrades && !l.writeFeedback) out.push('"lms" must read a roster or write grades or feedback');
	return out;
}

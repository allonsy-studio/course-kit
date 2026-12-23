/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { checkDefinition, checkManifest, PLUGIN_API_VERSION } from "./define.js";

/** @typedef {import("./types.js").LoadedPlugin} LoadedPlugin */
/** @typedef {import("./types.js").PluginDefinition} PluginDefinition */
/** @typedef {import("./types.js").PluginManifest} PluginManifest */
/** @typedef {import("./types.js").PluginStatus} PluginStatus */
/** @typedef {import("../workspace/types.js").Workspace} Workspace */

/**
 * @typedef {object} InstalledPackage
 * @property {string} dir absolute package folder
 * @property {Record<string, any>} pkg its package.json
 */

/**
 * Finds an installed package the way Node does: in `node_modules` beside the workspace, then
 * in each parent folder. Reads package.json only; runs nothing.
 * @param {string} root workspace folder
 * @param {string} name npm package name
 * @returns {Promise<InstalledPackage | undefined>}
 */
export async function findPackage(root, name) {
	for (let dir = path.resolve(root); ; dir = path.dirname(dir)) {
		const candidate = path.join(dir, "node_modules", ...name.split("/"));
		try {
			return { dir: candidate, pkg: JSON.parse(await readFile(path.join(candidate, "package.json"), "utf8")) };
		} catch (error) {
			if (/** @type {NodeJS.ErrnoException} */ (error).code !== "ENOENT") throw error;
		}
		if (path.dirname(dir) === dir) return undefined;
	}
}

/**
 * A path inside a package folder, or undefined when it points outside it.
 * @param {string} dir package folder
 * @param {string} relative
 */
export function insidePackage(dir, relative) {
	const full = path.resolve(dir, relative);
	return full.startsWith(dir + path.sep) ? full : undefined;
}

/**
 * Package paths a definition names, so they can be checked to stay inside the package.
 * @param {PluginDefinition} definition
 * @returns {string[]}
 */
const packagePaths = (definition) => [...(definition.pages ?? []).map((p) => p.entry), definition.migrations, definition.skills, ...(definition.components ?? []).map((glob) => glob.split(/[*{]/)[0] || ".")].filter((p) => p !== undefined);

/**
 * @typedef {object} LoadOptions
 * @property {(url: string) => Promise<{ default?: unknown }>} [importModule] loads an entry module; tests replace it
 */

/**
 * @typedef {object} PluginSet
 * @property {PluginStatus[]} statuses the plugins course-kit.json lists, in its order, then installed ones it does not list
 * @property {LoadedPlugin[]} plugins the listed ones that loaded
 */

/**
 * Loads the plugins course-kit.json lists; a listed plugin is on. Installed plugins it does not
 * list come back as "off" from their package.json alone, so their code never runs. One plugin's
 * problem is reported in its status and never stops the others.
 * @param {Workspace} workspace
 * @param {LoadOptions} [options]
 * @returns {Promise<PluginSet>}
 */
export async function loadPlugins(workspace, { importModule = (url) => import(url) } = {}) {
	const names = workspace.config.plugins ?? [];
	const [results, unlisted] = await Promise.all([Promise.all(names.map((name) => loadOne(workspace.root, name, importModule))), unlistedPlugins(workspace)]);
	/** @type {Map<string, string>} */
	const ids = new Map();
	/** @type {Map<string, string>} */
	const platforms = new Map();
	for (const result of results) {
		const { status, plugin } = result;
		if (!plugin) continue;
		const other = ids.get(plugin.manifest.id) ?? (plugin.definition.lms && platforms.get(plugin.definition.lms.platform));
		if (other) {
			result.plugin = undefined;
			Object.assign(status, { state: "broken", message: `uses the same ${ids.has(plugin.manifest.id) ? `ID "${plugin.manifest.id}"` : `LMS platform "${plugin.definition.lms?.platform}"`} as ${other}. Turn one of them off.` });
			continue;
		}
		ids.set(plugin.manifest.id, plugin.name);
		if (plugin.definition.lms) platforms.set(plugin.definition.lms.platform, plugin.name);
	}
	return { statuses: [...results.map((r) => r.status), ...unlisted], plugins: results.flatMap((r) => (r.plugin ? [r.plugin] : [])) };
}

/**
 * @param {string} root
 * @param {string} name
 * @param {NonNullable<LoadOptions["importModule"]>} importModule
 * @returns {Promise<{ status: PluginStatus, plugin?: LoadedPlugin }>}
 */
async function loadOne(root, name, importModule) {
	/** @type {PluginStatus} */
	const status = { name, enabled: true, state: "missing", message: "is turned on but not installed. Install it, or turn it off." };
	const found = await findPackage(root, name);
	if (!found) return { status };
	const { dir, pkg } = found;
	const manifest = /** @type {PluginManifest} */ (pkg.courseKit);
	const problems = checkManifest(manifest);
	Object.assign(status, { version: pkg.version, ...(pkg.description && { description: pkg.description }) });
	if (problems.length) return { status: { ...status, state: "broken", message: problems.join("; ") } };
	Object.assign(status, { id: manifest.id, title: manifest.title });
	if (manifest.apiVersion !== PLUGIN_API_VERSION)
		return { status: { ...status, state: "incompatible", message: `was written for plugin API ${manifest.apiVersion}; this kit has ${PLUGIN_API_VERSION}. ${manifest.apiVersion < PLUGIN_API_VERSION ? "Update the plugin." : "Update course-kit."}` } };
	const entry = insidePackage(dir, manifest.entry);
	if (!entry) return { status: { ...status, state: "broken", message: "\"courseKit.entry\" points outside the package" } };
	let definition;
	try {
		definition = (await importModule(pathToFileURL(entry).href)).default;
	} catch (error) {
		return { status: { ...status, state: "broken", message: `could not be loaded: ${/** @type {Error} */ (error).message}` } };
	}
	const errors = checkDefinition(definition);
	if (!errors.length) for (const p of packagePaths(/** @type {PluginDefinition} */ (definition))) if (!insidePackage(dir, p)) errors.push(`"${p}" points outside the package`);
	if (errors.length) return { status: { ...status, state: "broken", message: errors.join("; ") } };
	const { message: _, ...on } = status;
	return {
		status: { ...on, state: "on" },
		plugin: { name, version: pkg.version ?? "0.0.0", manifest, definition: /** @type {PluginDefinition} */ (definition), dir },
	};
}

/**
 * Installed packages that are course-kit plugins but not listed in course-kit.json, so off,
 * from the workspace package.json's dependencies. Reads package.json files only.
 * @param {Workspace} workspace
 * @returns {Promise<PluginStatus[]>}
 */
async function unlistedPlugins(workspace) {
	let pkg;
	try {
		pkg = JSON.parse(await readFile(path.join(workspace.root, "package.json"), "utf8"));
	} catch (error) {
		if (/** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT") return [];
		throw error;
	}
	const listed = new Set(workspace.config.plugins ?? []);
	const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter((name) => !listed.has(name));
	const found = await Promise.all(names.map((name) => findPackage(workspace.root, name).then((f) => ({ name, found: f }))));
	return found
		.filter(({ found: f }) => f && !checkManifest(f.pkg.courseKit).length)
		.map(({ name, found: f }) => {
			const { pkg: p } = /** @type {InstalledPackage} */ (f);
			return { name, enabled: false, state: /** @type {const} */ ("off"), id: p.courseKit.id, title: p.courseKit.title, version: p.version, ...(p.description && { description: p.description }) };
		});
}

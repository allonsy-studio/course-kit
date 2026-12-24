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
 * The author's name from a package.json `author` field.
 * @param {unknown} author string ("Name <email> (url)") or { name }
 * @returns {string | undefined}
 */
export function publisherName(author) {
	const name = typeof author === "string" ? author.replace(/\s*[<(].*$/, "") : /** @type {{ name?: unknown }} */ (author)?.name;
	return typeof name === "string" && name.trim() ? name.trim() : undefined;
}

/**
 * Where a dependency specifier gets a package from.
 * @param {string | undefined} spec version range or URL from package.json
 * @returns {import("./types.js").PluginSource}
 */
export function sourceOf(spec) {
	if (spec === undefined) return "unknown";
	if (/^(file|link|portal):/.test(spec) || /^\.{0,2}\//.test(spec)) return "local";
	if (/^(git|git\+\w+|github):|^[\w-]+\/[\w.-]+(#.*)?$|\.git(#.*)?$/.test(spec)) return "git";
	return "npm";
}

/**
 * The fields every status shares, from an installed package.
 * @param {Record<string, any>} pkg its package.json
 * @param {string | undefined} spec its specifier in the workspace package.json
 */
const describePackage = (pkg, spec) => ({
	...(pkg.version && { version: pkg.version }),
	...(pkg.description && { description: pkg.description }),
	...(publisherName(pkg.author) && { publisher: publisherName(pkg.author) }),
	source: sourceOf(spec),
});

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
	const deps = await dependencies(workspace.root);
	const [results, unlisted] = await Promise.all([Promise.all(names.map((name) => loadOne(workspace.root, name, deps[name], importModule))), unlistedPlugins(workspace, deps)]);
	/** @type {Map<string, string>} */
	const claimed = new Map();
	for (const result of results) {
		const { status, plugin } = result;
		if (!plugin) continue;
		const claims = claimsOf(plugin);
		const taken = claims.find((claim) => claimed.has(claim));
		if (taken) {
			const other = claimed.get(taken);
			result.plugin = undefined;
			Object.assign(status, { state: "broken", message: `${status.title} does the same job as ${other}, so it was not loaded. Turn one of them off.`, details: `uses the same ${taken} as ${other}` });
			continue;
		}
		for (const claim of claims) claimed.set(claim, plugin.name);
	}
	return { statuses: [...results.map((r) => r.status), ...unlisted], plugins: results.flatMap((r) => (r.plugin ? [r.plugin] : [])) };
}

/**
 * What only one loaded plugin may use.
 * @param {LoadedPlugin} plugin
 */
const claimsOf = ({ manifest, definition: d }) => [`ID "${manifest.id}"`, ...(d.lms ? [`LMS platform "${d.lms.platform}"`] : []), ...Object.keys(d.committed ?? {}).map((table) => `committed table "${table}"`)];

/**
 * Dependencies in the workspace package.json, by name.
 * @param {string} root
 * @returns {Promise<Record<string, string>>}
 */
async function dependencies(root) {
	try {
		const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
		return { ...pkg.devDependencies, ...pkg.dependencies };
	} catch (error) {
		if (/** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT") return {};
		throw error;
	}
}

/**
 * @param {string} root
 * @param {string} name
 * @param {string | undefined} spec
 * @param {NonNullable<LoadOptions["importModule"]>} importModule
 * @returns {Promise<{ status: PluginStatus, plugin?: LoadedPlugin }>}
 */
async function loadOne(root, name, spec, importModule) {
	const found = await findPackage(root, name);
	if (!found) return { status: { name, enabled: true, state: "missing", source: sourceOf(spec), message: `${name} is turned on but not installed. Install it, or turn it off.` } };
	const { dir, pkg } = found;
	const manifest = /** @type {PluginManifest} */ (pkg.courseKit);
	const base = { name, enabled: true, ...describePackage(pkg, spec) };
	const problems = checkManifest(manifest);
	if (problems.length) return { status: { ...base, state: "broken", message: `${name} is not a course-kit plugin, so it was not loaded. Turn it off.`, details: problems.join("; ") } };
	Object.assign(base, { id: manifest.id, title: manifest.title });
	/**
	 * @param {string} details
	 * @returns {{ status: PluginStatus }}
	 */
	const broken = (details) => ({ status: { ...base, state: "broken", message: `${manifest.title} has a problem, so it was not loaded. Ask its publisher for a fixed version.`, details } });
	if (manifest.apiVersion !== PLUGIN_API_VERSION) {
		const older = manifest.apiVersion < PLUGIN_API_VERSION;
		return {
			status: {
				...base,
				state: "incompatible",
				message: older ? `${manifest.title} is too old for this course-kit. Update the plugin.` : `${manifest.title} needs a newer course-kit. Update course-kit.`,
				details: `written for plugin API ${manifest.apiVersion}; this kit has ${PLUGIN_API_VERSION}`,
			},
		};
	}
	const entry = insidePackage(dir, manifest.entry);
	if (!entry) return broken('"courseKit.entry" points outside the package');
	/** @type {any} */
	let definition;
	try {
		definition = (await importModule(pathToFileURL(entry).href)).default;
	} catch (error) {
		return broken(`could not be loaded: ${/** @type {Error} */ (error).message}`);
	}
	const errors = checkDefinition(definition);
	if (!errors.length) for (const p of packagePaths(/** @type {PluginDefinition} */ (definition))) if (!insidePackage(dir, p)) errors.push(`"${p}" points outside the package`);
	// Imported only when needed, so listing plugins does not load SQLite.
	if (!errors.length && definition.committed) errors.push(...(await import("../private/plugins.js")).checkCommittedTables(manifest.id, definition.committed));
	if (errors.length) return broken(errors.join("; "));
	return {
		status: { ...base, state: "on", message: `${manifest.title} is on.` },
		plugin: { name, version: pkg.version ?? "0.0.0", manifest, definition: /** @type {PluginDefinition} */ (definition), dir },
	};
}

/**
 * Installed packages that are course-kit plugins but not listed in course-kit.json, so off,
 * from the workspace package.json's dependencies. Reads package.json files only.
 * @param {Workspace} workspace
 * @param {Record<string, string>} deps
 * @returns {Promise<PluginStatus[]>}
 */
async function unlistedPlugins(workspace, deps) {
	const listed = new Set(workspace.config.plugins ?? []);
	const names = Object.keys(deps).filter((name) => !listed.has(name));
	const found = await Promise.all(names.map((name) => findPackage(workspace.root, name).then((f) => ({ name, found: f }))));
	return found
		.filter(({ found: f }) => f && !checkManifest(f.pkg.courseKit).length)
		.map(({ name, found: f }) => {
			const { pkg } = /** @type {InstalledPackage} */ (f);
			return { name, enabled: false, state: /** @type {const} */ ("off"), id: pkg.courseKit.id, title: pkg.courseKit.title, ...describePackage(pkg, deps[name]), message: `${pkg.courseKit.title} is installed but off.` };
		});
}

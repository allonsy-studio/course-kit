/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import path from "node:path";
import { valuesOf } from "../workspace/cascade.js";
import { indexWorkspace } from "../workspace/model.js";
import { validateAgainst } from "../workspace/schemas.js";
import { createDataApi } from "./data.js";
import { resolvePluginSettings } from "./settings.js";

/** @typedef {import("./types.js").Command} Command */
/** @typedef {import("./types.js").CommandResult} CommandResult */
/** @typedef {import("./types.js").DataApi} DataApi */
/** @typedef {import("./types.js").FeedbackRow} FeedbackRow */
/** @typedef {import("./types.js").GradeRow} GradeRow */
/** @typedef {import("./types.js").LmsAssignment} LmsAssignment */
/** @typedef {import("./types.js").LmsFile} LmsFile */
/** @typedef {import("./types.js").LoadedPlugin} LoadedPlugin */
/** @typedef {import("./types.js").OutputFile} OutputFile */
/** @typedef {import("./types.js").PluginContext} PluginContext */
/** @typedef {import("./types.js").RosterEntry} RosterEntry */
/** @typedef {import("../workspace/types.js").Workspace} Workspace */

/**
 * @typedef {object} Contributions everything the enabled plugins add, for the host to wire up
 * @property {Map<string, { plugin: LoadedPlugin, command: Command }>} commands by `<id>:<name>`
 * @property {{ plugin: LoadedPlugin, route: string, title: string, file: string, nav?: string }[]} pages served on localhost only
 * @property {{ plugin: LoadedPlugin, globs: string[] }[]} components absolute globs
 * @property {{ plugin: LoadedPlugin, dir: string }[]} skills
 * @property {{ plugin: LoadedPlugin, dir: string }[]} migrations applied by the private store, tables prefixed with the plugin ID
 * @property {Map<string, LoadedPlugin>} lms LMS plugins by platform
 */

/**
 * Gathers what each enabled plugin adds. Paths become absolute; routes and command names get
 * the plugin ID in front, so two plugins never clash.
 * @param {readonly LoadedPlugin[]} plugins from `loadPlugins`
 * @returns {Contributions}
 */
export function collectContributions(plugins) {
	/** @type {Contributions} */
	const out = { commands: new Map(), pages: [], components: [], skills: [], migrations: [], lms: new Map() };
	for (const plugin of plugins) {
		const { definition: d, dir, manifest } = plugin;
		const at = (/** @type {string} */ relative) => path.resolve(dir, relative);
		for (const command of d.commands ?? []) out.commands.set(`${manifest.id}:${command.name}`, { plugin, command });
		for (const page of d.pages ?? []) out.pages.push({ plugin, route: `/plugins/${manifest.id}/${page.path}`, title: page.title, file: at(page.entry), ...(page.nav && { nav: page.nav }) });
		if (d.components?.length) out.components.push({ plugin, globs: d.components.map(at) });
		if (d.skills) out.skills.push({ plugin, dir: at(d.skills) });
		if (d.migrations) out.migrations.push({ plugin, dir: at(d.migrations) });
		if (d.lms) out.lms.set(d.lms.platform, plugin);
	}
	return out;
}

/**
 * What a plugin's commands receive: its identity, the read-only data API, its own settings and
 * its schemas. Nothing in it names a file path.
 * @param {Workspace} workspace
 * @param {LoadedPlugin} plugin
 * @param {DataApi} [data] share one across plugins; made from the workspace when left out
 * @returns {PluginContext}
 */
export function createContext(workspace, plugin, data = createDataApi(workspace)) {
	const { id, title } = plugin.manifest;
	return Object.freeze({
		plugin: Object.freeze({ id, name: plugin.name, title, version: plugin.version }),
		data,
		settings: (scope) => Object.freeze(valuesOf(resolvePluginSettings(workspace, plugin, scope))),
		validate(name, value) {
			const schema = plugin.definition.schemas?.[name];
			if (!schema) throw new Error(`${plugin.name} has no schema "${name}".`);
			return validateAgainst({ ...schema, $id: `/schemas/plugins/${id}/${plugin.version}/${name}.schema.json` }, value);
		},
	});
}

/**
 * Runs a plugin command by its full name, such as "grading:export", and checks what it hands
 * back: a message and files, nothing else.
 * @param {Workspace} workspace
 * @param {readonly LoadedPlugin[]} plugins
 * @param {string} name `<id>:<command>`
 * @param {Record<string, unknown>} [args]
 * @returns {Promise<CommandResult>}
 */
export async function runCommand(workspace, plugins, name, args = {}) {
	const found = collectContributions(plugins).commands.get(name);
	if (!found) throw new Error(`No command "${name}". Is its plugin turned on?`);
	const { plugin } = found;
	const result = /** @type {unknown} */ (await found.command.run(createContext(workspace, plugin), structuredClone(args)));
	if (result === undefined) return {};
	const r = /** @type {Partial<CommandResult>} */ (result);
	if (typeof r !== "object" || r === null || (r.message !== undefined && typeof r.message !== "string") || (r.files !== undefined && !Array.isArray(r.files)))
		throw new Error(`${plugin.name} returned something other than a message and a list of files from "${name}".`);
	return { ...(r.message && { message: r.message }), ...(r.files && { files: r.files.map((file) => checkFile(plugin, file)) }) };
}

/**
 * The LMS plugin that handles an offering, found by its LMS record's `platform`.
 * @param {Workspace} workspace
 * @param {readonly LoadedPlugin[]} plugins
 * @param {string} offeringId
 * @returns {LoadedPlugin | undefined} undefined when the offering has no LMS or no enabled plugin handles it
 */
export function lmsPluginFor(workspace, plugins, offeringId) {
	const index = indexWorkspace(workspace);
	const offering = index.offerings.get(offeringId)?.offering;
	if (!offering) throw new Error(`No offering "${offeringId}" in this workspace.`);
	const platform = index.terms.get(offering.termId)?.institution.lms?.find((l) => l.id === offering.lmsId)?.platform;
	return platform ? plugins.find((p) => p.definition.lms?.platform === platform) : undefined;
}

/**
 * Warnings for offerings whose LMS no on plugin can talk to, so the instructor learns before
 * an export fails.
 * @param {Workspace} workspace
 * @param {readonly LoadedPlugin[]} plugins
 * @returns {import("../workspace/types.js").Issue[]}
 */
export function checkLmsPlugins(workspace, plugins) {
	const index = indexWorkspace(workspace);
	return [...index.offerings.values()].flatMap(({ offering, file }) => {
		const lms = offering.lmsId && index.terms.get(offering.termId)?.institution.lms?.find((l) => l.id === offering.lmsId);
		if (!lms) return [];
		const at = { severity: /** @type {const} */ ("warning"), file: path.relative(workspace.root, file).split(path.sep).join("/"), path: "/lmsId" };
		if (!lms.platform) return [{ ...at, message: `uses ${lms.name}, which has no platform set, so no plugin can send it grades. Set its platform, such as canvas.` }];
		if (plugins.some((p) => p.definition.lms?.platform === lms.platform)) return [];
		return [{ ...at, message: `uses ${lms.name}, but no plugin for ${lms.platform} is on, so rosters and grades must be moved by hand.` }];
	});
}

/** @param {unknown} value */
const text = (value) => typeof value === "string" && value.length > 0;

/**
 * Reads a roster with an LMS plugin and checks what it returns, so a faulty plugin cannot
 * put bad rows into the private store.
 * @param {LoadedPlugin} plugin
 * @param {LmsFile} file
 * @returns {Promise<{ students: RosterEntry[], problems: string[] }>} only valid rows; one problem per row left out
 */
export async function readRoster(plugin, file) {
	const lms = plugin.definition.lms;
	if (!lms?.readRoster) throw new Error(`${plugin.name} cannot read a roster.`);
	const rows = await lms.readRoster({ name: file.name, data: file.data });
	if (!Array.isArray(rows)) throw new Error(`${plugin.name} did not return a list of students.`);
	/** @type {RosterEntry[]} */
	const students = [];
	/** @type {string[]} */
	const problems = [];
	const seen = new Set();
	rows.forEach((row, i) => {
		if (!row || !text(row.lmsUserId) || !text(row.name)) problems.push(`Row ${i + 1} has no LMS user ID or name.`);
		else if (seen.has(row.lmsUserId)) problems.push(`Row ${i + 1} repeats the LMS user ID "${row.lmsUserId}".`);
		else {
			seen.add(row.lmsUserId);
			/** @type {RosterEntry} */
			const student = { lmsUserId: row.lmsUserId, name: row.name };
			for (const key of /** @type {const} */ (["sortableName", "email", "sisId", "section"])) if (text(row[key])) student[key] = row[key];
			students.push(student);
		}
	});
	return { students, problems };
}

/**
 * @typedef {object} ExportRequest
 * @property {string} offeringId
 * @property {LmsAssignment[]} assignments
 * @property {LmsFile} [template]
 */

/**
 * The target an export goes to: the offering's ID and section and its LMS. No names, emails
 * or file paths, because the plugin needs none of them.
 * @param {Workspace} workspace
 * @param {string} offeringId
 */
function exportTarget(workspace, offeringId) {
	const index = indexWorkspace(workspace);
	const offering = index.offerings.get(offeringId)?.offering;
	if (!offering) throw new Error(`No offering "${offeringId}" in this workspace.`);
	const lms = index.terms.get(offering.termId)?.institution.lms?.find((l) => l.id === offering.lmsId);
	if (!lms) throw new Error(`Offering "${offeringId}" has no LMS.`);
	return { offering: { id: offering.id, section: offering.section }, lms: { id: lms.id, name: lms.name } };
}

/**
 * Checks a file any plugin made: a plain file name with no folder, data, a media type and
 * instructions. Returns only those fields.
 * @param {LoadedPlugin} plugin
 * @param {unknown} file
 * @returns {OutputFile}
 */
export function checkFile(plugin, file) {
	const f = /** @type {Partial<OutputFile> | undefined} */ (file);
	const ok = f && text(f.name) && path.basename(/** @type {string} */ (f.name)) === f.name && (typeof f.data === "string" || f.data instanceof Uint8Array) && text(f.mediaType) && Array.isArray(f.instructions);
	if (!ok) throw new Error(`${plugin.name} returned a file without a plain file name, data, media type and instructions.`);
	const { name, data, mediaType, instructions } = /** @type {OutputFile} */ (f);
	return { name, data, mediaType, instructions: instructions.map(String) };
}

/**
 * Writes grades for an LMS with its plugin. Each row carries only the LMS user ID, assignment
 * and score.
 * @param {Workspace} workspace
 * @param {LoadedPlugin} plugin
 * @param {ExportRequest & { grades: GradeRow[] }} request
 * @returns {Promise<OutputFile>}
 */
export async function writeGrades(workspace, plugin, { offeringId, assignments, template, grades }) {
	const write = plugin.definition.lms?.writeGrades;
	if (!write) throw new Error(`${plugin.name} cannot write grades.`);
	const target = exportTarget(workspace, offeringId);
	const rows = grades.map(({ lmsUserId, assignmentId, score, excused }) => ({ lmsUserId, assignmentId, score, ...(excused && { excused }) }));
	return checkFile(plugin, await write({ ...target, ...(template && { template }), assignments: structuredClone(assignments), grades: rows }));
}

/**
 * Writes feedback for an LMS with its plugin, one file or more.
 * @param {Workspace} workspace
 * @param {LoadedPlugin} plugin
 * @param {ExportRequest & { feedback: FeedbackRow[] }} request
 * @returns {Promise<OutputFile[]>}
 */
export async function writeFeedback(workspace, plugin, { offeringId, assignments, template, feedback }) {
	const write = plugin.definition.lms?.writeFeedback;
	if (!write) throw new Error(`${plugin.name} cannot write feedback.`);
	const target = exportTarget(workspace, offeringId);
	const rows = feedback.map(({ lmsUserId, assignmentId, text: body }) => ({ lmsUserId, assignmentId, text: body }));
	const files = await write({ ...target, ...(template && { template }), assignments: structuredClone(assignments), feedback: rows });
	if (!Array.isArray(files)) throw new Error(`${plugin.name} did not return a list of files.`);
	return files.map((file) => checkFile(plugin, file));
}

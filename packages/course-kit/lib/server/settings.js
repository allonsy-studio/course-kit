/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { schemaPath } from "../commands/workspace.js";
import { DB_FILE, privateFolder } from "../private/store.js";
import { pluginSettingSchemas, settingKey } from "../plugin-api/settings.js";
import { savePluginEnabled } from "../plugin-api/registry.js";
import { resolveSettings } from "../workspace/cascade.js";
import { FILES, saveFile } from "../workspace/files.js";
import { createId } from "../workspace/ids.js";
import { indexWorkspace, settingsLayers, workspaceIds } from "../workspace/model.js";
import { validateSettings } from "../workspace/schemas.js";
import { machineKeys, settingDefaults, settingSchemas } from "../workspace/settings.js";
import { listBackups } from "./backups.js";
import { assertReadable } from "./context.js";
import { envSet, saveEnv } from "./env-file.js";
import { isRecord, textOf } from "./http.js";
import { invalid, Problem } from "./problem.js";
import { shortPath } from "./setup.js";

/** @typedef {import("./context.js").Context} Context */
/** @typedef {import("../plugin-api/types.js").PluginStatus} PluginStatus */
/** @typedef {import("../workspace/cascade.js").Layer} Layer */
/** @typedef {import("../workspace/settings.js").SettingSchema} SettingSchema */
/** @typedef {import("../workspace/types.js").Institution} Institution */
/** @typedef {import("../workspace/types.js").LoadedCourse} LoadedCourse */
/** @typedef {import("../workspace/types.js").Offering} Offering */
/** @typedef {import("../workspace/types.js").Workspace} Workspace */

/** @typedef {{ courseId?: string, offeringId?: string }} Selection */
/** @typedef {{ course?: LoadedCourse, offering?: Offering, institution?: Institution }} Selected */

/** @param {Context} context */
const allSettings = ({ set }) => [...settingSchemas(), ...pluginSettingSchemas(set.plugins)];

/** @param {LoadedCourse} course */
const courseName = ({ data }) => data.code ?? data.title;

/** Current terms first, then planned ones, then finished ones. */
const STATUS_ORDER = ["current", "planned", "finished"];

/**
 * A course's offerings, most relevant first, named by term and section.
 * @param {Workspace} workspace
 * @param {LoadedCourse} course
 */
function offeringsOf(workspace, course) {
	const { terms } = indexWorkspace(workspace);
	const start = (/** @type {Offering} */ o) => terms.get(o.termId)?.term.startDate ?? "";
	return course.offerings
		.map(({ data }) => data)
		.sort((a, b) => {
			const order = STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status);
			// The next planned term is the nearest; the last finished one is the latest.
			return order || (a.status === "planned" ? start(a).localeCompare(start(b)) : start(b).localeCompare(start(a))) || a.section.localeCompare(b.section);
		})
		.map((offering) => ({ offering, name: `${terms.get(offering.termId)?.term.name ?? offering.termId}, section ${offering.section}` }));
}

/**
 * The records a request is about. A course brings its most relevant offering, and either brings
 * its institution. With neither, the first institution is shown.
 * @param {Workspace} workspace
 * @param {Selection} selection
 * @returns {Selected}
 */
function select(workspace, { courseId, offeringId }) {
	const index = indexWorkspace(workspace);
	const course = courseId ? index.courses.get(courseId) : undefined;
	if (courseId && !course) throw new Problem(404, "That course is not in this workspace.");
	const offering = offeringId ? index.offerings.get(offeringId)?.offering : course && offeringsOf(workspace, course)[0]?.offering;
	if (offeringId && (!offering || offering.courseId !== courseId)) throw new Problem(404, "That term and section is not in this course.");
	const institution = (offering && index.terms.get(offering.termId)?.institution) ?? index.institutions.get(course?.data.institutionId ?? "") ?? workspace.institutions[0];
	return { course, offering, institution };
}

/**
 * The live layers for the workspace and course, and the ones in force for the offering. An offering
 * reads its own copy, except for a plugin turned on after that copy was made.
 * @param {Context} context
 * @param {Selected} selected
 * @returns {{ layers: Layer[], offeringLayers: Layer[] }}
 */
function layersOf({ workspace, set }, { course, offering, institution }) {
	const scope = offering ? { offeringId: offering.id } : course ? { courseId: course.data.id } : { institutionId: workspace.institutions.length === 1 ? institution?.id : undefined };
	const live = settingsLayers(workspace, scope, { live: true });
	const layers = live.filter((l) => l.level !== "offering");
	if (!offering) return { layers, offeringLayers: [] };

	const name = offeringsOf(workspace, /** @type {LoadedCourse} */ (course)).find((o) => o.offering === offering)?.name ?? offering.section;
	const inForce = settingsLayers(workspace, scope).map((l) => (l.level === "offering" ? { ...l, name } : l));
	const copied = offering.inForce?.settings;
	if (!copied) return { layers, offeringLayers: inForce };
	const added = new Set(
		set.plugins.flatMap((plugin) => {
			const keys = Object.keys(plugin.definition.settings ?? {}).map((key) => settingKey(plugin, key));
			return keys.some((key) => Object.hasOwn(copied, key)) ? [] : keys;
		}),
	);
	const late = layers.map((l) => ({ ...l, values: Object.fromEntries(Object.entries(l.values ?? {}).filter(([key]) => added.has(key))), locked: l.locked?.filter((key) => added.has(key)) }));
	return { layers, offeringLayers: [...late, ...inForce] };
}

/**
 * Names of the environment variables that secret settings can point at.
 * @param {readonly SettingSchema[]} settings
 * @param {readonly Layer[]} layers
 */
function secretNames(settings, layers) {
	const secrets = settings.filter((s) => s.schema["x-control"] === "secret");
	return new Set(secrets.flatMap(({ key, default: value }) => [value, ...layers.map((l) => l.values?.[key])]).filter((name) => typeof name === "string"));
}

/** Where a plugin comes from, in words. */
const SOURCES = { npm: "npm", git: "Git repository", local: "Folder on this computer", unknown: "Not in package.json" };

/** @param {PluginStatus} status */
const describePlugin = ({ name, title, version, source, enabled, state, message }) => ({
	id: name,
	name: title ?? name,
	version: version ?? "",
	source: SOURCES[source ?? "unknown"],
	enabled,
	...(state !== "on" && state !== "off" && { problem: message }),
});

/**
 * @param {Institution | undefined} institution
 * @param {readonly SettingSchema[]} settings
 */
function describeInstitution(institution, settings) {
	if (!institution) return { id: null, name: "", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, lms: [], terms: [] };
	const termName = (/** @type {string | undefined} */ id) => institution.terms?.find((t) => t.id === id)?.name;
	return {
		id: institution.id,
		name: institution.name,
		timezone: institution.timezone,
		lms: (institution.lms ?? []).map((l) => ({ id: l.id, name: l.name, isDefault: Boolean(l.isDefault), firstTerm: termName(l.firstTermId), lastTerm: termName(l.lastTermId), deprecated: Boolean(l.deprecated), deprecatedOn: l.deprecationDate })),
		terms: (institution.terms ?? []).map((t) => ({ id: t.id, name: t.name, startsOn: t.startDate, endsOn: t.endDate, holidays: (t.dates ?? []).filter((d) => d.kind === "holiday" || d.kind === "break").length })),
		...(institution.pack && {
			pack: { name: `${institution.name} pack ${institution.pack.version}`, locks: (institution.lockedSettings ?? []).map((key) => settings.find((s) => s.key === key)?.title.toLowerCase() ?? key) },
		}),
	};
}

/** @returns {string[]} */
const timezones = () => [...new Set([...Intl.supportedValuesOf("timeZone"), "UTC"])];

/**
 * Everything the Settings page shows.
 * @param {Context} context
 * @param {Selection} selection
 */
export async function readSettings(context, selection) {
	const { workspace, set } = context;
	const selected = select(workspace, selection);
	const { course, offering, institution } = selected;
	const settings = allSettings(context);
	const { layers, offeringLayers } = layersOf(context, selected);
	const offerings = course ? offeringsOf(workspace, course).map((o) => ({ id: o.offering.id, name: o.name })) : [];
	const described = describeInstitution(institution, settings);
	return {
		settings,
		layers,
		offeringLayers,
		machine: workspace.machine,
		scope: [
			{ level: "instructor", id: workspace.config.id, name: "Workspace" },
			...(course ? [{ level: "course", id: course.data.id, name: courseName(course) }] : []),
			...(offering ? [{ level: "offering", id: offering.id, name: offerings.find((o) => o.id === offering.id)?.name }] : []),
		],
		offerings,
		envSet: await envSet(workspace.root, secretNames(settings, [...layers, ...offeringLayers])),
		institution: described,
		institutionCount: workspace.institutions.length,
		timezones: [...new Set([...timezones(), described.timezone])],
		plugins: set.statuses.map(describePlugin),
		packs: (workspace.config.packs ?? []).map((pack) => {
			const from = workspace.institutions.find((i) => i.pack?.id === pack.id);
			const last = [...(from?.terms ?? [])].sort((a, b) => a.endDate.localeCompare(b.endDate)).at(-1);
			return { id: pack.id, name: from?.name ?? pack.id, version: pack.version, lastTerm: last?.name };
		}),
		backups: await listBackups(workspace),
		problems: workspace.issues.filter((i) => i.severity === "error").map((i) => `${i.file}${i.path ? ` ${i.path}` : ""}: ${i.message}`),
	};
}

/**
 * Settings values from a request, checked for shape only.
 * @param {Record<string, unknown>} body
 * @param {string} key
 * @returns {Record<string, unknown>}
 */
function valuesIn(body, key) {
	const value = body[key] ?? {};
	if (!isRecord(value)) throw new Problem(400, `"${key}" must be an object.`);
	return value;
}

/**
 * Why a private data folder cannot be used, worded to follow the setting's title.
 * @param {Workspace} workspace
 * @param {unknown} value the new folder
 */
function folderProblem(workspace, value) {
	const next = { ...workspace, machine: { ...workspace.machine, privateDataFolder: value } };
	let folder;
	try {
		folder = privateFolder(next);
	} catch {
		return "must be a folder outside your workspace that holds only student data";
	}
	let current;
	try {
		current = privateFolder(workspace);
	} catch {
		return undefined;
	}
	// Saving would otherwise start an empty database and look like every student was lost.
	if (folder !== current && existsSync(path.join(current, DB_FILE)) && !existsSync(path.join(folder, DB_FILE))) return `would leave your student data behind in ${shortPath(current)}. Move that folder's contents first, then save the new folder here`;
	return undefined;
}

/**
 * Saves setting values at one level, values for this computer, and pasted keys. Everything is
 * checked before anything is written.
 * @param {Context} context
 * @param {Record<string, unknown>} body the dashboard's `SaveRequest`
 */
export async function saveSettings(context, body) {
	const { workspace } = context;
	const level = textOf(body, "level");
	const id = textOf(body, "id");
	const index = indexWorkspace(workspace);
	const found = level === "offering" ? index.offerings.get(id) : undefined;
	const course = level === "course" ? index.courses.get(id) : found?.course;
	if (!(level === "instructor" && id === workspace.config.id) && !course) throw new Problem(404, "What you were changing is no longer in this workspace.");

	const [set, machine, secrets] = ["set", "machine", "secrets"].map((key) => valuesIn(body, key));
	const clear = body.clear ?? [];
	if (!Array.isArray(clear)) throw new Problem(400, '"clear" must be a list.');

	const settings = allSettings(context);
	const local = machineKeys(settings);
	const errors = validateSettings(settings, { ...set, ...machine });
	for (const key of Object.keys(set)) if (local.has(key)) errors[key] ??= "is saved on this computer only";
	for (const key of Object.keys(machine)) if (!local.has(key)) errors[key] ??= "is not a setting for this computer only";
	if (Object.hasOwn(machine, "privateDataFolder") && !errors.privateDataFolder) {
		const problem = folderProblem(workspace, machine.privateDataFolder);
		if (problem) errors.privateDataFolder = problem;
	}

	const { layers, offeringLayers } = layersOf(context, select(workspace, { courseId: course?.data.id, offeringId: found?.offering.id }));
	const inForce = level === "offering" ? offeringLayers : layers.filter((l) => l.level !== "course" || level === "course");
	const resolved = resolveSettings(settingDefaults(settings), inForce);
	for (const key of Object.keys(set)) if (resolved[key]?.lockedBy) errors[key] ??= `is locked by ${resolved[key].lockedBy}`;

	const names = secretNames(settings, [...inForce, { level: "instructor", name: "New values", values: set }]);
	/** @type {Record<string, string>} */
	const keys = {};
	for (const [name, value] of Object.entries(secrets)) {
		if (!names.has(name)) throw new Problem(400, `No setting uses a key named ${name}.`);
		// eslint-disable-next-line no-control-regex -- a pasted key must be one printable line
		if (typeof value !== "string" || !value.trim() || /[\u0000-\u001f\u007f]/.test(value.trim())) {
			const setting = settings.find((s) => s.schema["x-control"] === "secret" && (set[s.key] ?? resolved[s.key]?.value) === name);
			errors[setting?.key ?? name] = "must be one line of text";
		} else keys[name] = value.trim();
	}
	if (Object.keys(errors).length) throw invalid(errors);

	const change = (/** @type {Record<string, unknown> | undefined} */ values) => {
		const next = Object.fromEntries(Object.entries(values ?? {}).filter(([key]) => !clear.includes(key)));
		return { ...next, ...set };
	};
	/** @type {{ kind: import("../workspace/schemas.js").FileKind, file: string, data: unknown }[]} */
	const writes = [];
	if (Object.keys(machine).length) writes.push({ kind: "settings", file: path.join(workspace.root, FILES.machine), data: { ...workspace.machine, ...machine } });
	if (Object.keys(set).length || clear.length) {
		if (found) writes.push({ kind: "offering", file: found.file, data: withSettings(found.offering, change(found.offering.settings)) });
		else if (course) writes.push({ kind: "course", file: path.join(course.dir, FILES.course), data: withSettings(course.data, change(course.data.settings)) });
		else writes.push({ kind: "settings", file: path.join(workspace.root, FILES.settings), data: change(workspace.settings) });
	}
	for (const { file } of writes) assertReadable(workspace, file);
	await saveEnv(workspace.root, keys);
	for (const { kind, file, data } of writes) await saveFile(kind, file, data);
}

/**
 * A record with new settings, or none when they are empty.
 * @param {object} record
 * @param {Record<string, unknown>} settings
 */
function withSettings(record, settings) {
	const next = { ...record, settings };
	if (!Object.keys(settings).length) Reflect.deleteProperty(next, "settings");
	return next;
}

/**
 * Changes an institution's name and time zone, or adds the first one.
 * @param {Context} context
 * @param {Record<string, unknown>} body
 */
export async function saveInstitution({ workspace }, body) {
	const name = textOf(body, "name").trim();
	const timezone = textOf(body, "timezone");
	/** @type {Record<string, string>} */
	const errors = {};
	const existing = body.id == null ? undefined : workspace.institutions.find((i) => i.id === body.id);
	if (body.id != null && !existing) throw new Problem(404, "That institution is no longer in this workspace.");
	if (!name) errors.name = "Enter the institution name.";
	if (timezone !== existing?.timezone && !timezones().includes(timezone)) errors.timezone = "Choose a time zone from the list.";
	if (Object.keys(errors).length) throw invalid(errors);

	assertReadable(workspace, FILES.institutions);
	const ids = workspaceIds(workspace);
	const institutions = existing ? workspace.institutions.map((i) => (i === existing ? { ...i, name, timezone } : i)) : [...workspace.institutions, { id: createId(name, (id) => ids.has(id)), name, timezone }];
	const file = path.join(workspace.root, FILES.institutions);
	const { $schema = schemaPath("institutions") } = existsSync(file) ? JSON.parse(await readFile(file, "utf8")) : {};
	await saveFile("institutions", file, { $schema, institutions });
}

/**
 * Turns an installed plugin on or off.
 * @param {Context} context
 * @param {string} name package name
 * @param {unknown} enabled
 * @returns {Promise<ReturnType<typeof describePlugin> | undefined>} undefined when it was off, not installed and so no longer listed
 */
export async function setPlugin({ workspace, set }, name, enabled) {
	if (typeof enabled !== "boolean") throw new Problem(400, '"enabled" must be true or false.');
	if (!set.statuses.some((s) => s.name === name)) throw new Problem(404, "That plugin is not installed in this workspace.");
	assertReadable(workspace, FILES.config);
	const { statuses } = await savePluginEnabled(workspace, name, enabled);
	const status = statuses.find((s) => s.name === name);
	return status && describePlugin(status);
}

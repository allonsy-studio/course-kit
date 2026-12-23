/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { LEVELS, resolveSettings } from "./cascade.js";
import { createId } from "./ids.js";
import { planMeetings } from "./schedule.js";
import { machineKeys, settingDefaults } from "./settings.js";

/** @typedef {import("./cascade.js").Layer} Layer */
/** @typedef {import("./cascade.js").Resolved} Resolved */
/** @typedef {import("./types.js").Course} Course */
/** @typedef {import("./types.js").InForce} InForce */
/** @typedef {import("./types.js").Institution} Institution */
/** @typedef {import("./types.js").LoadedCourse} LoadedCourse */
/** @typedef {import("./types.js").Lms} Lms */
/** @typedef {import("./types.js").MeetingTime} MeetingTime */
/** @typedef {import("./types.js").Offering} Offering */
/** @typedef {import("./types.js").Term} Term */
/** @typedef {import("./types.js").Workspace} Workspace */

/**
 * @typedef {object} WorkspaceIndex lookups by permanent ID
 * @property {Map<string, Institution>} institutions
 * @property {Map<string, { term: Term, institution: Institution }>} terms
 * @property {Map<string, LoadedCourse>} courses
 * @property {Map<string, { offering: Offering, course: LoadedCourse, file: string }>} offerings
 */

/**
 * Builds ID lookups. Cheap, so call it again after a change rather than keeping it.
 * @param {Workspace} workspace
 * @returns {WorkspaceIndex}
 */
export function indexWorkspace(workspace) {
	/** @type {WorkspaceIndex} */
	const index = { institutions: new Map(), terms: new Map(), courses: new Map(), offerings: new Map() };
	for (const institution of workspace.institutions) {
		index.institutions.set(institution.id, institution);
		for (const term of institution.terms ?? []) index.terms.set(term.id, { term, institution });
	}
	for (const course of workspace.courses) {
		index.courses.set(course.data.id, course);
		for (const { data, file } of course.offerings) index.offerings.set(data.id, { offering: data, course, file });
	}
	return index;
}

/**
 * Every permanent ID in the workspace, for drawing new ones that never clash.
 * @param {Workspace} workspace
 * @returns {Set<string>}
 */
export function workspaceIds(workspace) {
	const ids = new Set([workspace.config.id]);
	for (const institution of workspace.institutions) {
		ids.add(institution.id);
		for (const group of [institution.lms, institution.terms, institution.policies]) for (const record of group ?? []) ids.add(record.id);
	}
	for (const course of workspace.courses) {
		ids.add(course.data.id);
		for (const group of [course.data.gradeCategories, course.data.policies]) for (const record of group ?? []) ids.add(record.id);
		for (const { data } of course.offerings) {
			ids.add(data.id);
			for (const group of [data.meetingTimes, data.meetings]) for (const record of group ?? []) ids.add(record.id);
		}
	}
	return ids;
}

/**
 * The LMS a new offering takes: the default, unless it can no longer be chosen.
 * @param {Institution} institution
 * @param {string} today YYYY-MM-DD
 * @returns {Lms | undefined}
 */
export function defaultLms(institution, today) {
	const choosable = (institution.lms ?? []).filter((lms) => isChoosable(lms, today));
	return choosable.find((lms) => lms.isDefault) ?? (choosable.length === 1 ? choosable[0] : undefined);
}

/**
 * Whether a new offering may pick this LMS. A deprecated one stays choosable until its deprecation date.
 * @param {Lms} lms
 * @param {string} today YYYY-MM-DD
 */
export const isChoosable = (lms, today) => !lms.deprecated || (lms.deprecationDate !== undefined && today < lms.deprecationDate);

/**
 * The institution's layers: the pack's values and locks, then the instructor's own changes there.
 * @param {Institution} institution
 * @returns {Layer[]}
 */
function institutionLayers(institution) {
	const name = institution.pack ? `${institution.name} pack ${institution.pack.version}` : institution.name;
	return [
		{ level: "institution", name, values: institution.settings, locked: institution.lockedSettings },
		{ level: "institution", name: `${institution.name}: your changes`, values: institution.localSettings },
	];
}

/** @param {Course} course */
const courseName = (course) => course.code ?? course.title;

/**
 * Turns an offering's in-force copy back into layers, one per level it came from.
 * @param {InForce} inForce
 * @returns {Layer[]}
 */
function snapshotLayers(inForce) {
	return LEVELS.filter((level) => level !== "kit" && level !== "offering").map((level) => {
		/** @type {Record<string, unknown>} */
		const values = {};
		/** @type {string[]} */
		const locked = [];
		for (const [key, entry] of Object.entries(inForce.settings)) {
			if (entry.from !== level) continue;
			values[key] = entry.value;
			if (entry.locked) locked.push(key);
		}
		return { level, name: `${level[0].toUpperCase()}${level.slice(1)} (in force ${inForce.takenOn})`, values, locked };
	});
}

/**
 * @typedef {object} Scope where to resolve settings; the most specific given wins
 * @property {string} [institutionId]
 * @property {string} [courseId]
 * @property {string} [offeringId]
 */

/**
 * The cascade layers in force for a scope. An offering with an in-force copy reads that copy
 * instead of the live institution, instructor and course values.
 * @param {Workspace} workspace
 * @param {Scope} [scope]
 * @param {object} [options]
 * @param {boolean} [options.live] read the live values even when the offering has an in-force copy
 * @returns {Layer[]}
 */
export function settingsLayers(workspace, scope = {}, { live = false } = {}) {
	const index = indexWorkspace(workspace);
	const found = scope.offeringId ? index.offerings.get(scope.offeringId) : undefined;
	if (scope.offeringId && !found) throw new Error(`No offering "${scope.offeringId}" in this workspace.`);
	const offering = found?.offering;
	if (offering?.inForce && !live) return [...snapshotLayers(offering.inForce), { level: "offering", name: offering.section, values: offering.settings }];
	const course = found?.course.data ?? (scope.courseId ? index.courses.get(scope.courseId)?.data : undefined);
	if (scope.courseId && !course) throw new Error(`No course "${scope.courseId}" in this workspace.`);
	const institutionId = offering ? index.terms.get(offering.termId)?.institution.id : (course?.institutionId ?? scope.institutionId);
	const institution = institutionId ? index.institutions.get(institutionId) : undefined;
	/** @type {Layer[]} */
	const layers = institution ? institutionLayers(institution) : [];
	layers.push({ level: "instructor", name: "Workspace", values: workspace.settings });
	if (course) layers.push({ level: "course", name: courseName(course), values: course.settings });
	if (offering) layers.push({ level: "offering", name: offering.section, values: offering.settings });
	return layers;
}

/**
 * Resolves every core setting for a scope, with where each value came from.
 * @param {Workspace} workspace
 * @param {Scope} [scope]
 * @returns {Record<string, Resolved>}
 */
export const workspaceSettings = (workspace, scope = {}) => resolveSettings(settingDefaults(), settingsLayers(workspace, scope), { machine: workspace.machine, machineKeys: machineKeys() });

/**
 * Takes an offering's in-force copy from the live institution, instructor and course data.
 * Call it when the offering is created, and again only for offerings the instructor chooses
 * to update; a finished offering keeps the copy it ran under.
 * @param {Workspace} workspace
 * @param {Offering} offering
 * @param {string} today YYYY-MM-DD
 * @param {Record<string, unknown>} [extra] more defaults to copy, such as enabled plugins' (`pluginDefaults`)
 * @returns {InForce}
 */
export function takeInForce(workspace, offering, today, extra = {}) {
	const index = indexWorkspace(workspace);
	const course = index.courses.get(offering.courseId)?.data;
	if (!course) throw new Error(`No course "${offering.courseId}" in this workspace.`);
	const found = index.terms.get(offering.termId);
	if (!found) throw new Error(`No term "${offering.termId}" in institutions.json.`);
	const { term, institution } = found;
	const layers = [...institutionLayers(institution), { level: /** @type {const} */ ("instructor"), name: "Workspace", values: workspace.settings }, { level: /** @type {const} */ ("course"), name: courseName(course), values: course.settings }];
	const resolved = resolveSettings({ ...settingDefaults(), ...extra }, layers, { machineKeys: machineKeys() });
	const local = machineKeys();
	/** @type {InForce["settings"]} */
	const settings = {};
	for (const [key, r] of Object.entries(resolved)) {
		if (local.has(key) || r.level === "machine" || r.level === "offering") continue;
		settings[key] = r.lockedBy ? { value: r.value, from: r.level, locked: true } : { value: r.value, from: r.level };
	}
	return {
		takenOn: today,
		settings,
		gradeCategories: structuredClone(course.gradeCategories ?? []),
		policies: [...(institution.policies ?? []).map((p) => ({ ...p, from: /** @type {const} */ ("institution") })), ...(course.policies ?? []).map((p) => ({ ...p, from: /** @type {const} */ ("course") }))],
		term: { name: term.name, startDate: term.startDate, endDate: term.endDate, dates: structuredClone(term.dates ?? []) },
	};
}

/**
 * @typedef {object} NewOffering
 * @property {string} courseId
 * @property {string} termId
 * @property {string} section
 * @property {string} [lmsId] defaults to the institution's default LMS
 * @property {string} [collegeCode]
 * @property {Omit<MeetingTime, "id">[]} [meetingTimes]
 * @property {string} [today] YYYY-MM-DD; defaults to today in the institution's time zone
 * @property {Record<string, unknown>} [settingDefaults] more defaults for the in-force copy, such as enabled plugins' (`pluginDefaults`)
 */

/**
 * Makes a new offering: permanent IDs, the default LMS, class meetings from its meeting times
 * and the term calendar, and its own copy of the settings in force. Nothing is written.
 * @param {Workspace} workspace
 * @param {NewOffering} input
 * @returns {Offering}
 */
export function createOffering(workspace, input) {
	const index = indexWorkspace(workspace);
	if (!index.courses.has(input.courseId)) throw new Error(`No course "${input.courseId}" in this workspace.`);
	const found = index.terms.get(input.termId);
	if (!found) throw new Error(`No term "${input.termId}" in institutions.json.`);
	const { term, institution } = found;
	const today = input.today ?? todayIn(institution.timezone);
	const ids = workspaceIds(workspace);
	const taken = (/** @type {string} */ id) => ids.has(id);
	const claim = (/** @type {string} */ label) => {
		const id = createId(label, taken);
		ids.add(id);
		return id;
	};
	let lmsId = input.lmsId;
	if (lmsId) {
		const lms = institution.lms?.find((l) => l.id === lmsId);
		if (!lms) throw new Error(`${institution.name} has no LMS "${lmsId}".`);
		if (!isChoosable(lms, today)) throw new Error(`${lms.name} is deprecated at ${institution.name} and cannot be chosen for a new offering.`);
	} else lmsId = defaultLms(institution, today)?.id;
	const meetingTimes = (input.meetingTimes ?? []).map((time) => ({ id: claim(time.label), ...time }));
	const code = index.courses.get(input.courseId)?.data.code ?? "";
	/** @type {Offering} */
	const offering = {
		id: claim(`${code} ${term.name} ${input.section}`),
		courseId: input.courseId,
		termId: input.termId,
		...(lmsId && { lmsId }),
		section: input.section,
		...(input.collegeCode && { collegeCode: input.collegeCode }),
		status: today < term.startDate ? "planned" : "current",
		meetingTimes,
		meetings: planMeetings(meetingTimes, term, { taken }).meetings,
	};
	offering.inForce = takeInForce(workspace, offering, today, input.settingDefaults);
	return offering;
}

/**
 * Today's date in a time zone, as YYYY-MM-DD.
 * @param {string} timeZone IANA name
 * @param {Date} [now]
 */
export const todayIn = (timeZone, now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);


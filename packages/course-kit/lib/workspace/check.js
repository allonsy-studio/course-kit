/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import path from "node:path";
import { FILES } from "./files.js";
import { indexWorkspace } from "./model.js";
import { minutesOf, weekdayOf } from "./schedule.js";
import { machineKeys, settingSchemas } from "./settings.js";

/** @typedef {import("./types.js").Issue} Issue */
/** @typedef {import("./types.js").Workspace} Workspace */

/** @type {Set<string> | undefined} */
let zones;

/** @param {string} zone */
const knownZone = (zone) => (zones ??= new Set([...Intl.supportedValuesOf("timeZone"), "UTC"])).has(zone);

/**
 * Checks what the schemas cannot: links between records by ID, unique IDs across the workspace,
 * dates and times that must be in order, and settings that a lock overrides. JSON has no
 * foreign keys, so this runs after loading and before backup, export and handover.
 * @param {Workspace} workspace
 * @param {object} [options]
 * @param {string} [options.today] YYYY-MM-DD, for deprecation warnings; defaults to today in UTC
 * @param {readonly import("./settings.js").SettingSchema[]} [options.settings] more known settings, such as enabled plugins' (`pluginSettingSchemas`)
 * @param {Readonly<Record<string, string>>} [options.offPlugins] titles of installed plugins that are off, by plugin ID, so their saved settings are named
 * @returns {Issue[]} problems from loading, then from these checks
 */
export function checkWorkspace(workspace, { today = new Date().toISOString().slice(0, 10), settings: extra = [], offPlugins = {} } = {}) {
	/** @type {Issue[]} */
	const issues = [...workspace.issues];
	const index = indexWorkspace(workspace);
	const known = new Set([...settingSchemas(), ...extra].map((s) => s.key));
	const local = new Set([...machineKeys(), ...extra.filter((s) => s.schema["x-machineLocal"]).map((s) => s.key)]);
	const rel = (/** @type {string} */ file) => path.relative(workspace.root, file).split(path.sep).join("/");
	const error = (/** @type {string} */ file, /** @type {string} */ pointer, /** @type {string} */ message) => issues.push({ severity: "error", file, path: pointer, message });
	const warn = (/** @type {string} */ file, /** @type {string} */ pointer, /** @type {string} */ message) => issues.push({ severity: "warning", file, path: pointer, message });
	/** @param {string} key */
	const unknown = (key) => {
		const title = Object.hasOwn(offPlugins, key.split(".")[0]) && key.includes(".") ? offPlugins[key.split(".")[0]] : undefined;
		return title ? `belongs to ${title}, which is off. It does nothing until ${title} is turned on.` : "is not a known setting. A plugin that is not installed may own it.";
	};

	/** @type {Map<string, string>} */
	const seen = new Map();
	/**
	 * @param {string} id
	 * @param {string} file
	 * @param {string} pointer
	 */
	const claim = (id, file, pointer) => {
		const first = seen.get(id);
		if (first) error(file, pointer, `uses the ID "${id}", already used at ${first}. IDs must be unique across the workspace.`);
		else seen.set(id, `${file}#${pointer}`);
	};

	/**
	 * @param {Record<string, unknown> | undefined} values
	 * @param {string} file
	 * @param {string} pointer
	 * @param {{ machine?: boolean, lockedBy?: Map<string, string> }} [rules]
	 */
	const settings = (values, file, pointer, { machine = false, lockedBy } = {}) => {
		for (const key of Object.keys(values ?? {})) {
			if (key === "$schema") continue;
			const at = `${pointer}/${key}`;
			if (!known.has(key)) warn(file, at, unknown(key));
			else if (machine && !local.has(key)) warn(file, at, `is a shared setting. Move it to ${FILES.settings} so it is committed.`);
			else if (!machine && local.has(key)) warn(file, at, `belongs on this computer only. Move it to ${FILES.machine}, which is not committed.`);
			else if (lockedBy?.has(key)) warn(file, at, `is locked by ${lockedBy.get(key)}, so this value is ignored.`);
		}
	};

	claim(workspace.config.id, FILES.config, "/id");
	settings(workspace.settings, FILES.settings, "");
	settings(workspace.machine, FILES.machine, "", { machine: true });

	const packs = new Set((workspace.config.packs ?? []).map((p) => p.id));
	/** @type {Map<string, Map<string, string>>} locked keys by institution ID */
	const locks = new Map();
	workspace.institutions.forEach((institution, i) => {
		const file = FILES.institutions;
		const at = `/institutions/${i}`;
		claim(institution.id, file, `${at}/id`);
		if (!knownZone(institution.timezone)) error(file, `${at}/timezone`, `"${institution.timezone}" is not a time zone this computer knows. Use an IANA name such as America/New_York.`);
		if (institution.pack && !packs.has(institution.pack.id)) warn(file, `${at}/pack/id`, `names the pack "${institution.pack.id}", which ${FILES.config} does not list.`);
		const termIds = new Set((institution.terms ?? []).map((t) => t.id));
		const defaults = (institution.lms ?? []).filter((l) => l.isDefault);
		if (defaults.length > 1) error(file, `${at}/lms`, `marks ${defaults.length} LMSs as the default. Choose one.`);
		institution.lms?.forEach((lms, j) => {
			claim(lms.id, file, `${at}/lms/${j}/id`);
			for (const key of /** @type {const} */ (["firstTermId", "lastTermId"])) {
				const termId = lms[key];
				if (termId && !termIds.has(termId)) error(file, `${at}/lms/${j}/${key}`, `names the term "${termId}", which ${institution.name} does not have.`);
			}
		});
		institution.terms?.forEach((term, j) => {
			claim(term.id, file, `${at}/terms/${j}/id`);
			if (term.endDate < term.startDate) error(file, `${at}/terms/${j}/endDate`, `is before the start date ${term.startDate}.`);
			term.dates?.forEach((entry, k) => {
				const p = `${at}/terms/${j}/dates/${k}`;
				if (entry.endDate && entry.endDate < entry.date) error(file, `${p}/endDate`, `is before ${entry.date}.`);
				if (entry.date < term.startDate || (entry.endDate ?? entry.date) > term.endDate) warn(file, p, `"${entry.label}" falls outside ${term.name} (${term.startDate} to ${term.endDate}).`);
			});
		});
		institution.policies?.forEach((policy, j) => claim(policy.id, file, `${at}/policies/${j}/id`));
		const locked = new Map((institution.lockedSettings ?? []).map((key) => [key, institution.name]));
		locks.set(institution.id, locked);
		institution.lockedSettings?.forEach((key, j) => {
			if (!known.has(key)) warn(file, `${at}/lockedSettings/${j}`, `"${key}" ${unknown(key)}`);
		});
		settings(institution.settings, file, `${at}/settings`);
		settings(institution.localSettings, file, `${at}/localSettings`, { lockedBy: locked });
	});

	const listed = new Map(workspace.config.courses.map((c) => [path.resolve(workspace.root, c.path), c]));
	for (const course of workspace.courses) {
		const file = rel(path.join(course.dir, FILES.course));
		const entry = listed.get(course.dir);
		if (entry && entry.id !== course.data.id) error(file, "/id", `is "${course.data.id}", but ${FILES.config} lists this folder as "${entry.id}".`);
		claim(course.data.id, file, "/id");
		const institutionId = course.data.institutionId;
		if (institutionId && !index.institutions.has(institutionId)) error(file, "/institutionId", `names the institution "${institutionId}", which ${FILES.institutions} does not have.`);
		const categories = course.data.gradeCategories ?? [];
		categories.forEach((category, j) => claim(category.id, file, `/gradeCategories/${j}/id`));
		const total = categories.reduce((sum, c) => sum + c.percent, 0);
		if (categories.length && Math.abs(total - 100) > 1e-9) error(file, "/gradeCategories", `add up to ${total}%. Grade category percentages must total 100.`);
		const names = new Set();
		categories.forEach((category, j) => {
			const name = category.name.trim().toLowerCase();
			if (names.has(name)) warn(file, `/gradeCategories/${j}/name`, `"${category.name}" is used by two categories.`);
			names.add(name);
		});
		course.data.policies?.forEach((policy, j) => claim(policy.id, file, `/policies/${j}/id`));
		settings(course.data.settings, file, "/settings", { lockedBy: institutionId ? locks.get(institutionId) : undefined });

		for (const { data: offering, file: absolute } of course.offerings) {
			const ofile = rel(absolute);
			claim(offering.id, ofile, "/id");
			if (path.basename(absolute, ".json") !== offering.id) warn(ofile, "/id", `is "${offering.id}"; name the file ${offering.id}.json so it is easy to find.`);
			if (offering.courseId !== course.data.id) error(ofile, "/courseId", `is "${offering.courseId}", but this file is in the folder of course "${course.data.id}".`);
			const found = index.terms.get(offering.termId);
			if (!found) error(ofile, "/termId", `names the term "${offering.termId}", which ${FILES.institutions} does not have.`);
			const institution = found?.institution;
			if (institution) {
				const lms = offering.lmsId ? institution.lms?.find((l) => l.id === offering.lmsId) : undefined;
				if (offering.lmsId && !lms) error(ofile, "/lmsId", `names the LMS "${offering.lmsId}", which ${institution.name} does not list.`);
				else if (lms?.deprecated && offering.status !== "finished") warn(ofile, "/lmsId", lms.deprecationDate && today < lms.deprecationDate ? `${lms.name} is being retired at ${institution.name} on ${lms.deprecationDate}.` : `${lms.name} is deprecated at ${institution.name}.`);
				else if (!offering.lmsId && institution.lms?.length) warn(ofile, "", `has no LMS. ${institution.name} lists ${institution.lms.map((l) => l.name).join(", ")}.`);
			}
			/** @type {Map<string, string> | undefined} */
			let lockedBy;
			if (offering.inForce) lockedBy = new Map(Object.entries(offering.inForce.settings).flatMap(([key, entry]) => (entry.locked ? [[key, "the settings in force"]] : [])));
			else {
				warn(ofile, "", "has no in-force copy of its settings, so it follows later changes to the institution, workspace and course.");
				if (institution) lockedBy = locks.get(institution.id);
			}
			settings(offering.settings, ofile, "/settings", { lockedBy });

			/** @type {Map<string, import("./types.js").MeetingTime>} */
			const times = new Map();
			offering.meetingTimes?.forEach((time, j) => {
				claim(time.id, ofile, `/meetingTimes/${j}/id`);
				times.set(time.id, time);
				if (minutesOf(time.endTime) <= minutesOf(time.startTime)) error(ofile, `/meetingTimes/${j}/endTime`, `${time.endTime} is not after the start time ${time.startTime}.`);
			});
			const term = offering.inForce?.term ?? found?.term;
			offering.meetings?.forEach((meeting, j) => {
				const at = `/meetings/${j}`;
				claim(meeting.id, ofile, `${at}/id`);
				const time = times.get(meeting.meetingTimeId);
				if (!time) error(ofile, `${at}/meetingTimeId`, `names the meeting time "${meeting.meetingTimeId}", which this offering does not have.`);
				else if (!time.days.includes(weekdayOf(meeting.date))) warn(ofile, `${at}/date`, `${meeting.date} is not one of ${time.label}'s days.`);
				if (term && (meeting.date < term.startDate || meeting.date > term.endDate)) warn(ofile, `${at}/date`, `${meeting.date} falls outside ${term.name}.`);
			});
		}
	}
	return issues;
}

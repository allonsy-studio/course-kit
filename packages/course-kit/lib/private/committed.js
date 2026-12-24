/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { indexWorkspace, workspaceSettings } from "../workspace/model.js";

/** @typedef {import("node:sqlite").SQLInputValue} SQLInputValue */
/** @typedef {import("../workspace/types.js").Workspace} Workspace */
/** @typedef {import("./store.js").PrivateStore} PrivateStore */

/**
 * The committed records the private store links to, as tables in an in-memory `c` schema, so one
 * query can join student data with course data. Column order is the order rows are filled.
 * Plugins add their own, such as assignments and rubric criteria.
 */
export const COMMITTED = /** @type {const} */ ({
	institution_lms: ["id", "institution_id", "name", "deprecated"],
	term: ["id", "institution_id", "name", "start_date", "end_date"],
	course: ["id", "title", "code"],
	offering: ["id", "course_id", "term_id", "lms_id", "section", "status"],
	meeting_time: ["id", "offering_id", "label"],
	meeting: ["id", "offering_id", "meeting_time_id", "on_date", "plan_path", "cancelled"],
	offering_category: ["offering_id", "id", "name", "percent"],
	offering_band: ["offering_id", "letter", "min_percent"],
	offering_rule: ["offering_id", "waived_absences", "excused_counts_present"],
});

/** Creates the core `c` tables. */
export const DDL = `
CREATE TABLE c.institution_lms (id TEXT PRIMARY KEY, institution_id TEXT NOT NULL, name TEXT, deprecated INTEGER NOT NULL);
CREATE TABLE c.term (id TEXT PRIMARY KEY, institution_id TEXT NOT NULL, name TEXT, start_date TEXT, end_date TEXT);
CREATE TABLE c.course (id TEXT PRIMARY KEY, title TEXT, code TEXT);
CREATE TABLE c.offering (id TEXT PRIMARY KEY, course_id TEXT NOT NULL, term_id TEXT, lms_id TEXT, section TEXT, status TEXT);
CREATE TABLE c.meeting_time (id TEXT PRIMARY KEY, offering_id TEXT NOT NULL, label TEXT);
CREATE TABLE c.meeting (id TEXT PRIMARY KEY, offering_id TEXT NOT NULL, meeting_time_id TEXT, on_date TEXT NOT NULL, plan_path TEXT, cancelled INTEGER NOT NULL);
CREATE INDEX c.meeting_offering ON meeting (offering_id, on_date);
CREATE TABLE c.offering_category (offering_id TEXT NOT NULL, id TEXT NOT NULL, name TEXT, percent REAL, PRIMARY KEY (offering_id, id));
CREATE TABLE c.offering_band (offering_id TEXT NOT NULL, letter TEXT NOT NULL, min_percent REAL, PRIMARY KEY (offering_id, letter));
CREATE TABLE c.offering_rule (offering_id TEXT PRIMARY KEY, waived_absences INTEGER, excused_counts_present INTEGER);
`;

/**
 * Columns of a `c` table, from core or a plugin.
 * @param {PrivateStore} store
 * @param {string} table
 * @returns {readonly string[] | undefined}
 */
const columnsOf = (store, table) => /** @type {Record<string, readonly string[]>} */ (COMMITTED)[table] ?? store.plugins.find((p) => p.committed?.[table])?.committed?.[table].columns;

/**
 * Replaces the rows of one `c` table and marks it loaded. Plugins call this for the tables they
 * declare in `committed`, so their cross-store checks can run.
 * @param {PrivateStore} store
 * @param {string} table a core table in {@link COMMITTED} or one a plugin declares
 * @param {SQLInputValue[][]} rows values in column order
 */
export function fillCommitted(store, table, rows) {
	const columns = columnsOf(store, table);
	if (!columns) throw new Error(`"${table}" is not a committed table of core or any plugin.`);
	if (!store.loaded.has("$attached")) throw new Error("Call attachWorkspace() before fillCommitted().");
	const insert = store.prepare(`INSERT INTO c.${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`);
	store.transaction(() => {
		store.run(`DELETE FROM c.${table}`);
		for (const row of rows) insert.run(...row);
	});
	store.loaded.add(table);
}

/**
 * Loads the workspace's institutions, terms, courses, offerings and meetings into the `c` schema,
 * and creates each plugin's empty `c` tables for it to fill. Call it again after the workspace
 * changes; it starts from empty tables each time.
 * @param {PrivateStore} store
 * @param {Workspace} workspace
 */
export function attachWorkspace(store, workspace) {
	if (store.loaded.has("$attached")) store.db.exec("DETACH c");
	store.loaded.clear();
	store.db.exec("ATTACH ':memory:' AS c");
	store.db.exec(DDL);
	for (const plugin of store.plugins) for (const { sql } of Object.values(plugin.committed ?? {})) store.db.exec(sql);
	store.loaded.add("$attached");

	const index = indexWorkspace(workspace);
	const lms = workspace.institutions.flatMap((i) => (i.lms ?? []).map((l) => [l.id, i.id, l.name, l.deprecated ? 1 : 0]));
	const terms = workspace.institutions.flatMap((i) => (i.terms ?? []).map((t) => [t.id, i.id, t.name, t.startDate, t.endDate]));
	const courses = workspace.courses.map(({ data }) => [data.id, data.title, data.code ?? null]);
	/** @type {SQLInputValue[][]} */
	const offerings = [];
	/** @type {SQLInputValue[][]} */
	const times = [];
	/** @type {SQLInputValue[][]} */
	const meetings = [];
	/** @type {SQLInputValue[][]} */
	const categories = [];
	/** @type {SQLInputValue[][]} */
	const bands = [];
	/** @type {SQLInputValue[][]} */
	const rules = [];
	for (const { offering, course } of index.offerings.values()) {
		const id = offering.id;
		offerings.push([id, offering.courseId, offering.termId, offering.lmsId ?? null, offering.section, offering.status]);
		for (const t of offering.meetingTimes ?? []) times.push([t.id, id, t.label]);
		for (const m of offering.meetings ?? []) meetings.push([m.id, id, m.meetingTimeId, m.date, m.planPath ?? null, m.cancelled ? 1 : 0]);
		for (const g of offering.inForce?.gradeCategories ?? course.data.gradeCategories ?? []) categories.push([id, g.id, g.name, g.percent]);
		const settings = workspaceSettings(workspace, { offeringId: id });
		const scale = /** @type {{ bands: { letter: string, minPercent: number }[] }} */ (settings.gradeScale.value);
		for (const b of scale.bands) bands.push([id, b.letter, b.minPercent]);
		const rule = /** @type {{ waivedAbsences: number, excusedCountsPresent: boolean }} */ (settings.attendance.value);
		rules.push([id, rule.waivedAbsences, rule.excusedCountsPresent ? 1 : 0]);
	}
	store.transaction(() => {
		fillCommitted(store, "institution_lms", lms);
		fillCommitted(store, "term", terms);
		fillCommitted(store, "course", courses);
		fillCommitted(store, "offering", offerings);
		fillCommitted(store, "meeting_time", times);
		fillCommitted(store, "meeting", meetings);
		fillCommitted(store, "offering_category", categories);
		fillCommitted(store, "offering_band", bands);
		fillCommitted(store, "offering_rule", rules);
	});
}

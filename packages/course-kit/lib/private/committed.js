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
	// Filled by the plugins that own these records.
	assignment: ["id", "course_id", "category_id", "title", "kind", "max_points"],
	offering_assignment: ["offering_id", "assignment_id", "rubric_id", "rubric_version", "due_at"],
	criterion: ["id", "rubric_id", "version", "name", "max_points"],
	level: ["id", "criterion_id", "label", "points"],
});

/** @typedef {keyof typeof COMMITTED} CommittedTable */

const DDL = `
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
CREATE TABLE c.assignment (id TEXT PRIMARY KEY, course_id TEXT NOT NULL, category_id TEXT, title TEXT, kind TEXT, max_points INTEGER);
CREATE TABLE c.offering_assignment (offering_id TEXT NOT NULL, assignment_id TEXT NOT NULL, rubric_id TEXT, rubric_version INTEGER, due_at TEXT, PRIMARY KEY (offering_id, assignment_id));
CREATE TABLE c.criterion (id TEXT PRIMARY KEY, rubric_id TEXT NOT NULL, version INTEGER NOT NULL, name TEXT, max_points INTEGER);
CREATE TABLE c.level (id TEXT PRIMARY KEY, criterion_id TEXT NOT NULL, label TEXT, points INTEGER);
`;

/**
 * Replaces the rows of one `c` table and marks it loaded. Plugins call this for the tables they
 * own, such as `assignment` and `criterion`, so the cross-store check can cover them.
 * @param {PrivateStore} store
 * @param {CommittedTable} table
 * @param {SQLInputValue[][]} rows values in {@link COMMITTED} column order
 */
export function fillCommitted(store, table, rows) {
	const columns = COMMITTED[table];
	if (!columns) throw new Error(`"${table}" is not a committed table.`);
	if (!store.loaded.has("$attached")) throw new Error("Call attachWorkspace() before fillCommitted().");
	const insert = store.prepare(`INSERT INTO c.${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`);
	store.transaction(() => {
		store.run(`DELETE FROM c.${table}`);
		for (const row of rows) insert.run(...row);
	});
	store.loaded.add(table);
}

/**
 * Loads the workspace's institutions, terms, courses, offerings and meetings into the `c` schema.
 * Call it again after the workspace changes; it starts from empty tables each time.
 * @param {PrivateStore} store
 * @param {Workspace} workspace
 */
export function attachWorkspace(store, workspace) {
	if (store.loaded.has("$attached")) store.db.exec("DETACH c");
	store.loaded.clear();
	store.db.exec("ATTACH ':memory:' AS c");
	store.db.exec(DDL);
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

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { statSync } from "node:fs";
import path from "node:path";
import { checkWorkspace } from "../workspace/check.js";
import { attachWorkspace } from "./committed.js";
import { DB_FILE } from "./store.js";

/** @typedef {import("../workspace/types.js").Issue} Issue */
/** @typedef {import("../workspace/types.js").Workspace} Workspace */
/** @typedef {import("./committed.js").CommittedTable} CommittedTable */
/** @typedef {import("./store.js").PrivateStore} PrivateStore */

/**
 * @typedef {object} CrossCheck a query that returns nothing when all is well
 * @property {string} name
 * @property {CommittedTable[]} needs committed tables it reads; skipped until all are loaded
 * @property {"error" | "warning"} severity
 * @property {string} sql returns `at` (a JSON pointer into private.db) and `message`
 */

/**
 * Links between the stores. Messages name record IDs only, never a student's name, so the
 * output is safe to paste into a bug report.
 * @type {CrossCheck[]}
 */
export const CROSS_CHECKS = [
	{
		name: "enrollment offering",
		needs: ["offering"],
		severity: "error",
		sql: `SELECT '/enrollment/' || e.id AS at, 'is in offering "' || e.offering_id || '", which is not in the workspace' AS message
			FROM enrollment e LEFT JOIN c.offering o ON o.id = e.offering_id WHERE o.id IS NULL`,
	},
	{
		name: "student LMS",
		needs: ["institution_lms"],
		severity: "error",
		sql: `SELECT '/student_lms_id/' || l.student_id || '/' || l.lms_id AS at, 'names LMS "' || l.lms_id || '", which no institution lists' AS message
			FROM student_lms_id l LEFT JOIN c.institution_lms m ON m.id = l.lms_id WHERE m.id IS NULL`,
	},
	{
		name: "attendance meeting",
		needs: ["meeting"],
		severity: "error",
		sql: `SELECT '/attendance/' || a.enrollment_id || '/' || a.meeting_id AS at,
				CASE WHEN m.id IS NULL THEN 'is for meeting "' || a.meeting_id || '", which is not in the workspace'
				ELSE 'is for meeting "' || a.meeting_id || '" of another offering' END AS message
			FROM attendance a JOIN enrollment e ON e.id = a.enrollment_id
			LEFT JOIN c.meeting m ON m.id = a.meeting_id
			WHERE m.id IS NULL OR m.offering_id <> e.offering_id`,
	},
	{
		name: "attendance on a cancelled meeting",
		needs: ["meeting"],
		severity: "warning",
		sql: `SELECT '/attendance/' || a.enrollment_id || '/' || a.meeting_id AS at, 'is for a cancelled meeting' AS message
			FROM attendance a JOIN c.meeting m ON m.id = a.meeting_id WHERE m.cancelled = 1`,
	},
	{
		name: "submission assignment",
		needs: ["offering_assignment"],
		severity: "error",
		sql: `SELECT '/submission/' || w.id AS at, 'is for assignment "' || w.assignment_id || '", which its offering does not have' AS message
			FROM submission w JOIN enrollment e ON e.id = w.enrollment_id
			LEFT JOIN c.offering_assignment oa ON oa.offering_id = e.offering_id AND oa.assignment_id = w.assignment_id
			WHERE oa.assignment_id IS NULL`,
	},
	{
		name: "extension assignment",
		needs: ["offering_assignment"],
		severity: "error",
		sql: `SELECT '/extension/' || x.enrollment_id || '/' || x.assignment_id AS at, 'is for assignment "' || x.assignment_id || '", which its offering does not have' AS message
			FROM extension x JOIN enrollment e ON e.id = x.enrollment_id
			LEFT JOIN c.offering_assignment oa ON oa.offering_id = e.offering_id AND oa.assignment_id = x.assignment_id
			WHERE oa.assignment_id IS NULL`,
	},
	{
		name: "score criterion",
		needs: ["criterion"],
		severity: "error",
		sql: `SELECT '/criterion_score/' || cs.score_id || '/' || cs.criterion_id AS at,
				'uses criterion "' || cs.criterion_id || '", which is not in rubric "' || s.rubric_id || '" version ' || s.rubric_version AS message
			FROM criterion_score cs JOIN score s ON s.id = cs.score_id
			LEFT JOIN c.criterion cr ON cr.id = cs.criterion_id AND cr.rubric_id = s.rubric_id AND cr.version = s.rubric_version
			WHERE cr.id IS NULL`,
	},
	{
		name: "points above the maximum",
		needs: ["criterion"],
		severity: "error",
		sql: `SELECT '/criterion_score/' || cs.score_id || '/' || cs.criterion_id AS at,
				'gives ' || cs.points || ' points, above the criterion maximum of ' || cr.max_points AS message
			FROM criterion_score cs JOIN c.criterion cr ON cr.id = cs.criterion_id WHERE cs.points > cr.max_points`,
	},
	{
		name: "score level",
		needs: ["level"],
		severity: "error",
		sql: `SELECT '/criterion_score/' || cs.score_id || '/' || cs.criterion_id AS at, 'uses level "' || cs.level_id || '", which belongs to another criterion or does not exist' AS message
			FROM criterion_score cs LEFT JOIN c.level l ON l.id = cs.level_id AND l.criterion_id = cs.criterion_id
			WHERE cs.level_id IS NOT NULL AND l.id IS NULL`,
	},
	{
		name: "suggestion criterion",
		needs: ["criterion"],
		severity: "warning",
		sql: `SELECT '/suggestion/' || g.id AS at, 'is for criterion "' || g.criterion_id || '", which is not in the workspace' AS message
			FROM suggestion g LEFT JOIN c.criterion cr ON cr.id = g.criterion_id WHERE cr.id IS NULL`,
	},
];

/**
 * @typedef {object} PrivateCheck
 * @property {Issue[]} issues workspace problems, then private store problems
 * @property {string[]} skipped cross-checks not run because a plugin has not loaded their tables
 */

/**
 * Checks every ID reference: inside the committed files, inside private.db, and between the two.
 * Run it before backup, export and handover. Loads the workspace into the store's `c` schema
 * first unless it is already loaded.
 * @param {PrivateStore} store
 * @param {Workspace} workspace
 * @param {{ today?: string }} [options] passed to checkWorkspace
 * @returns {PrivateCheck}
 */
export function checkPrivateStore(store, workspace, options) {
	const issues = checkWorkspace(workspace, options);
	if (!store.loaded.has("$attached")) attachWorkspace(store, workspace);
	const add = (/** @type {Issue["severity"]} */ severity, /** @type {string} */ at, /** @type {string} */ message) => issues.push({ severity, file: DB_FILE, path: at, message });

	for (const row of store.all("PRAGMA quick_check")) if (row.quick_check !== "ok") add("error", "", `is damaged: ${row.quick_check}`);
	for (const row of store.all("PRAGMA foreign_key_check")) add("error", `/${row.table}/${row.rowid}`, `points at a missing ${row.parent} row`);

	/** @type {string[]} */
	const skipped = [];
	for (const check of CROSS_CHECKS) {
		if (!check.needs.every((t) => store.loaded.has(t))) {
			skipped.push(check.name);
			continue;
		}
		for (const row of store.all(check.sql)) add(check.severity, /** @type {string} */ (row.at), /** @type {string} */ (row.message));
	}

	for (const { submission_id, path: file } of store.all("SELECT submission_id, path FROM submission_file ORDER BY submission_id, path")) {
		const at = `/submission_file/${submission_id}`;
		const full = path.resolve(store.folder, /** @type {string} */ (file));
		const rel = path.relative(store.folder, full);
		if (rel.startsWith("..") || path.isAbsolute(rel)) add("error", at, `has a path outside the private data folder: ${file}`);
		else if (!statSync(full, { throwIfNoEntry: false })?.isFile()) add("warning", at, `has no file at ${file}`);
	}
	return { issues, skipped };
}

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { checkWorkspace } from "../workspace/check.js";
import { attachWorkspace } from "./committed.js";
import { DB_FILE } from "./store.js";

/** @typedef {import("../workspace/types.js").Issue} Issue */
/** @typedef {import("../workspace/types.js").Workspace} Workspace */
/** @typedef {import("./store.js").CrossCheck} CrossCheck */
/** @typedef {import("./store.js").PrivateStore} PrivateStore */

/**
 * Links between core tables and the workspace. Plugins add checks for their own tables. Messages
 * name record IDs only, never a student's name, so the output is safe to paste into a bug report.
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
];

/**
 * @typedef {object} PrivateCheck
 * @property {Issue[]} issues workspace problems, then private store problems
 * @property {string[]} skipped plugin checks not run because their committed tables are not filled yet
 */

/**
 * Checks every ID reference: inside the committed files, inside private.db, and between the two,
 * including each plugin's own checks.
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
	for (const check of [...CROSS_CHECKS, ...store.plugins.flatMap((p) => p.checks ?? [])]) {
		if (!check.needs.every((t) => store.loaded.has(t))) {
			skipped.push(check.name);
			continue;
		}
		for (const row of store.all(check.sql)) add(check.severity, /** @type {string} */ (row.at), /** @type {string} */ (row.message));
	}

	return { issues, skipped };
}

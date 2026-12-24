/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { statSync } from "node:fs";
import path from "node:path";
import { checkWorkspace } from "../workspace/check.js";
import { attachWorkspace } from "./committed.js";
import { DB_FILE, within } from "./store.js";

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
 * Runs one check. Collects every row before returning, so a check that fails partway reports nothing.
 * @param {PrivateStore} store
 * @param {CrossCheck} check
 * @returns {Issue[]}
 */
function runCheck(store, check) {
	const text = (/** @type {Record<string, unknown>} */ row, /** @type {string} */ column) => {
		const value = row[column];
		if (typeof value !== "string") throw new Error(`its query must return text in "${column}"`);
		return value;
	};
	return store.all(check.sql).flatMap((row) => {
		const at = { file: DB_FILE, path: text(row, "at") };
		if (check.kind !== "file") return [{ severity: check.severity, ...at, message: text(row, "message") }];
		// The path stays out of the message: a downloaded file's name often holds the student's.
		const file = path.resolve(store.folder, text(row, "path"));
		if (!within(store.folder, file)) return [{ severity: "error", ...at, message: "names a file outside the private data folder" }];
		if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return [{ severity: "warning", ...at, message: "names a file that is not in the private data folder" }];
		return [];
	});
}

/**
 * @typedef {object} PrivateCheck
 * @property {Issue[]} issues workspace problems, then private store problems
 * @property {string[]} skipped plugin checks not run because their committed tables are not filled yet
 */

/**
 * Checks every ID reference: inside the committed files, inside private.db, and between the two,
 * including each plugin's own checks. Plugin checks cannot write, and one that fails is reported
 * without stopping the rest.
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
	for (const check of CROSS_CHECKS) issues.push(...runCheck(store, check));
	store.db.exec("PRAGMA query_only = ON");
	try {
		for (const check of store.plugins.flatMap((p) => p.checks ?? [])) {
			if (!check.needs.every((t) => store.loaded.has(t))) {
				skipped.push(check.name);
				continue;
			}
			try {
				issues.push(...runCheck(store, check));
			} catch (error) {
				add("error", "", `could not run the check "${check.name}": ${/** @type {Error} */ (error).message}`);
			}
		}
	} finally {
		store.db.exec("PRAGMA query_only = OFF");
	}

	return { issues, skipped };
}

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/** Sample plugin with one of everything a plugin can add. */
export default {
	settings: {
		suggestLevels: { type: "boolean", default: false, title: "Suggest rubric levels", description: "Proposes a level for each rubric row." },
		lateDays: { type: "integer", minimum: 0, maximum: 14, default: 2, title: "Late days", description: "Days of grace before a penalty." },
	},
	schemas: {
		rubric: { type: "object", required: ["rows"], properties: { rows: { type: "array", items: { type: "string" } } } },
	},
	migrations: "./migrations",
	committed: {
		grading_offering_assignment: {
			columns: ["offering_id", "assignment_id"],
			sql: "CREATE TABLE c.grading_offering_assignment (offering_id TEXT NOT NULL, assignment_id TEXT NOT NULL, PRIMARY KEY (offering_id, assignment_id))",
		},
	},
	checks: [
		{
			name: "submission assignment",
			needs: ["grading_offering_assignment"],
			severity: "error",
			sql: `SELECT '/grading_submission/' || w.id AS at, 'is for assignment "' || w.assignment_id || '", which its offering does not have' AS message
				FROM grading_submission w JOIN enrollment e ON e.id = w.enrollment_id
				LEFT JOIN c.grading_offering_assignment oa ON oa.offering_id = e.offering_id AND oa.assignment_id = w.assignment_id
				WHERE oa.assignment_id IS NULL`,
		},
		{ kind: "file", name: "submission file", needs: [], sql: "SELECT '/grading_submission_file/' || submission_id AS at, path FROM grading_submission_file ORDER BY path" },
	],
	commands: [
		{
			name: "summary",
			title: "Summarize offerings",
			run: (context, args) => ({ message: `${context.plugin.id}: ${context.data.offerings().length} offerings, ${context.settings(args.scope).lateDays} late days` }),
		},
		{
			name: "tamper",
			title: "Try to change course data",
			run: (context) => {
				context.data.courses()[0].title = "Changed";
			},
		},
	],
	pages: [{ path: "queue", title: "Grading queue", entry: "./pages/queue.js", nav: "Grading" }],
	components: ["./components/*.webc"],
	skills: "./skills",
};

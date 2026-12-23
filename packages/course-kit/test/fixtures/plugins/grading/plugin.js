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

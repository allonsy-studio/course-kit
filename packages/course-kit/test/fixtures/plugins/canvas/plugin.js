/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/** @param {Uint8Array} data */
const lines = (data) => new TextDecoder().decode(data).trim().split("\n").slice(1).map((line) => line.split(","));

/** Sample LMS plugin: a two-column roster CSV in, a grade CSV out. */
export default {
	lms: {
		platform: "canvas",
		name: "Canvas",
		files: { roster: { label: "Gradebook CSV", steps: ["Open Grades.", "Choose Export."], accept: [".csv"] } },
		readRoster: (file) => lines(file.data).map(([lmsUserId, name, email]) => ({ lmsUserId, name, email, extra: "dropped" })),
		writeGrades: (request) => ({
			name: "grades.csv",
			mediaType: "text/csv",
			data: [`ID,${request.assignments.map((a) => a.title).join(",")}`, ...request.grades.map((g) => `${g.lmsUserId},${g.score ?? ""}`)].join("\n"),
			instructions: ["In Grades, choose Import.", `Got ${Object.keys(request).join(", ")}.`],
		}),
		writeFeedback: (request) => request.feedback.map((f) => ({ name: `${f.lmsUserId}.txt`, mediaType: "text/plain", data: f.text, instructions: [] })),
	},
};

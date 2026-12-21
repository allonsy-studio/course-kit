/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkPrivateStore } from "../../lib/private/check.js";
import { attachWorkspace, fillCommitted } from "../../lib/private/committed.js";
import { seedSample } from "../../lib/private/seed.js";
import { OFFERING, sample, tempStore } from "./helpers.js";

/** A seeded store with the sample workspace loaded into `c`. */
async function seeded() {
	const [store, workspace] = await Promise.all([tempStore(), sample()]);
	seedSample(store, workspace, { now: new Date("2027-01-20T12:00:00Z") });
	attachWorkspace(store, workspace);
	const enrollment = /** @type {string} */ (store.get("SELECT id FROM enrollment LIMIT 1")?.id);
	return { store, workspace, enrollment };
}

describe("attachWorkspace", () => {
	it("loads committed records into the c schema so one query joins both stores", async () => {
		const { store } = await seeded();
		expect(store.get("SELECT COUNT(*) AS n FROM enrollment e JOIN c.offering o ON o.id = e.offering_id")).toEqual({ n: 24 });
		expect(store.get("SELECT waived_absences, excused_counts_present FROM c.offering_rule")).toEqual({ waived_absences: expect.any(Number), excused_counts_present: expect.any(Number) });
		expect(store.get("SELECT COUNT(*) AS n FROM c.offering_band WHERE offering_id = ?", OFFERING)?.n).toBeGreaterThan(0);
		expect(store.get("SELECT SUM(percent) AS total FROM c.offering_category WHERE offering_id = ?", OFFERING)).toEqual({ total: 100 });
	});

	it("starts from empty tables when loaded again", async () => {
		const { store, workspace } = await seeded();
		attachWorkspace(store, workspace);
		expect(store.get("SELECT COUNT(*) AS n FROM c.offering")).toEqual({ n: 1 });
		expect(store.loaded.has("assignment")).toBe(false);
	});

	it("lets plugins fill the tables they own", async () => {
		const { store } = await seeded();
		fillCommitted(store, "assignment", [["hw-1", "cs-210-web-k4m9qz", null, "Homework 1", "homework", 10]]);
		expect(store.all("SELECT id, title FROM c.assignment")).toEqual([{ id: "hw-1", title: "Homework 1" }]);
		expect(store.loaded.has("assignment")).toBe(true);
		// @ts-expect-error not a committed table
		expect(() => fillCommitted(store, "student", [])).toThrow(/not a committed table/);
	});
});

describe("checkPrivateStore", () => {
	it("finds nothing wrong with the sample data and says which checks wait for plugins", async () => {
		const { store, workspace } = await seeded();
		const { issues, skipped } = checkPrivateStore(store, workspace);
		expect(issues).toEqual([]);
		expect(skipped).toEqual(["submission assignment", "extension assignment", "score criterion", "points above the maximum", "score level", "suggestion criterion"]);
	});

	it("loads the workspace itself when it is not attached yet", async () => {
		const [store, workspace] = await Promise.all([tempStore(), sample()]);
		expect(checkPrivateStore(store, workspace).issues).toEqual([]);
		expect(store.loaded.has("offering")).toBe(true);
	});

	it("catches broken links between the stores, naming IDs only", async () => {
		const { store, workspace, enrollment } = await seeded();
		store.run("UPDATE enrollment SET offering_id = 'gone-offering' WHERE id = ?", enrollment);
		store.run("UPDATE student_lms_id SET lms_id = 'old-lms' WHERE rowid = 1");
		const other = /** @type {string} */ (store.get("SELECT id FROM enrollment WHERE id <> ? AND status = 'enrolled' LIMIT 1", enrollment)?.id);
		store.run("INSERT INTO attendance (enrollment_id, meeting_id, status) VALUES (?, 'no-such-meeting', 'present')", other);
		const { issues } = checkPrivateStore(store, workspace);
		expect(issues.map((i) => `${i.severity} ${i.path.split("/")[1]}: ${i.message}`)).toEqual([
			'error enrollment: is in offering "gone-offering", which is not in the workspace',
			'error student_lms_id: names LMS "old-lms", which no institution lists',
			// The moved enrollment's attendance now belongs to "another offering".
			...Array.from({ length: 8 }, () => expect.stringMatching(/^error attendance: is for meeting ".+" of another offering$/)),
			'error attendance: is for meeting "no-such-meeting", which is not in the workspace',
		]);
		const names = /** @type {{ name: string }[]} */ (store.all("SELECT name FROM student"));
		for (const { name } of names) expect(JSON.stringify(issues)).not.toContain(name);
	});

	it("warns about attendance on a cancelled meeting", async () => {
		const { store, workspace } = await seeded();
		const meeting = workspace.courses[0].offerings[0].data.meetings?.[0];
		if (meeting) meeting.cancelled = true;
		attachWorkspace(store, workspace);
		const { issues } = checkPrivateStore(store, workspace);
		expect(issues).toHaveLength(24);
		expect(issues[0]).toMatchObject({ severity: "warning", file: "private.db", message: "is for a cancelled meeting" });
	});

	it("runs the grading checks once a plugin loads assignments and rubrics", async () => {
		const { store, workspace, enrollment } = await seeded();
		fillCommitted(store, "offering_assignment", [[OFFERING, "hw-1", "rubric-1", 1, "2027-01-20T04:59:00Z"]]);
		fillCommitted(store, "criterion", [["crit-a", "rubric-1", 1, "Accuracy", 5]]);
		fillCommitted(store, "level", [["lvl-a", "crit-a", "Full", 5]]);
		store.transaction(() => {
			store.run("INSERT INTO grader (id, name) VALUES ('me', 'Instructor')");
			store.run("INSERT INTO submission (id, enrollment_id, assignment_id, attempt_no) VALUES ('w1', ?, 'hw-1', 1), ('w2', ?, 'hw-other', 1)", enrollment, enrollment);
			store.run("INSERT INTO score (id, submission_id, rubric_id, rubric_version, state, decided_at, decided_by) VALUES ('s1', 'w1', 'rubric-1', 1, 'confirmed', 'now', 'me')");
			store.run("INSERT INTO criterion_score (score_id, criterion_id, level_id, points) VALUES ('s1', 'crit-a', 'lvl-a', 7), ('s1', 'crit-b', 'lvl-a', 1)");
			store.run("INSERT INTO extension (enrollment_id, assignment_id, hours, granted_on) VALUES (?, 'hw-other', 24, '2027-01-18')", enrollment);
			store.run("INSERT INTO suggestion (id, submission_id, criterion_id, model, created_at) VALUES ('g1', 'w1', 'crit-z', 'model', 'now')");
		});
		const { issues, skipped } = checkPrivateStore(store, workspace);
		expect(skipped).toEqual([]);
		expect(issues.map((i) => `${i.severity} ${i.path}: ${i.message}`)).toEqual([
			'error /submission/w2: is for assignment "hw-other", which its offering does not have',
			`error /extension/${enrollment}/hw-other: is for assignment "hw-other", which its offering does not have`,
			'error /criterion_score/s1/crit-b: uses criterion "crit-b", which is not in rubric "rubric-1" version 1',
			"error /criterion_score/s1/crit-a: gives 7 points, above the criterion maximum of 5",
			'error /criterion_score/s1/crit-b: uses level "lvl-a", which belongs to another criterion or does not exist',
			'warning /suggestion/g1: is for criterion "crit-z", which is not in the workspace',
		]);
	});

	it("checks that submission files exist and stay inside the private folder", async () => {
		const { store, workspace, enrollment } = await seeded();
		await mkdir(path.join(store.folder, "submissions"));
		await writeFile(path.join(store.folder, "submissions", "w1.pdf"), "pdf");
		store.run("INSERT INTO submission (id, enrollment_id, assignment_id, attempt_no) VALUES ('w1', ?, 'hw-1', 1)", enrollment);
		store.run("INSERT INTO submission_file (submission_id, path) VALUES ('w1', 'submissions/w1.pdf'), ('w1', 'submissions/missing.pdf'), ('w1', '../outside.pdf')");
		const { issues } = checkPrivateStore(store, workspace);
		expect(issues.map((i) => i.message)).toEqual(["has a path outside the private data folder: ../outside.pdf", "has no file at submissions/missing.pdf"]);
	});

	it("includes the workspace check's problems first", async () => {
		const { store, workspace } = await seeded();
		workspace.issues.push({ severity: "error", file: "course-kit.json", path: "", message: "planted" });
		expect(checkPrivateStore(store, workspace).issues[0]).toMatchObject({ file: "course-kit.json", message: "planted" });
	});
});

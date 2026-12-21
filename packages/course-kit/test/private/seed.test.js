/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { describe, expect, it } from "vitest";
import { seedSample } from "../../lib/private/seed.js";
import { OFFERING, sample, tempStore } from "./helpers.js";

const now = new Date("2027-01-20T12:00:00Z");

describe("seedSample", () => {
	it("fills an empty store with made-up students for every offering", async () => {
		const [store, workspace] = await Promise.all([tempStore(), sample()]);
		expect(seedSample(store, workspace, { now })).toEqual({ student: 24, student_lms_id: 24, enrollment: 24, attendance: 192, accommodation: 1, note: 3 });
		expect(store.get("SELECT COUNT(*) AS n FROM enrollment WHERE status = 'withdrawn'")).toEqual({ n: 1 });
		expect(store.get("SELECT COUNT(*) AS n FROM note WHERE todo = 1 AND done_at IS NULL")).toEqual({ n: 1 });
		expect(store.all("SELECT email FROM student").every((r) => String(r.email).endsWith("@example.edu"))).toBe(true);
	});

	it("makes the same sample from the same seed", async () => {
		const workspace = await sample();
		const [a, b] = await Promise.all([tempStore(), tempStore()]);
		seedSample(a, workspace, { now, seed: 7 });
		seedSample(b, workspace, { now, seed: 7 });
		const dump = (/** @type {typeof a} */ s) => s.all("SELECT s.id, s.name, a.meeting_id, a.status FROM student s JOIN enrollment e ON e.student_id = s.id JOIN attendance a ON a.enrollment_id = e.id ORDER BY 1, 3");
		expect(dump(a)).toEqual(dump(b));
	});

	it("shares one student across offerings", async () => {
		const [store, workspace] = await Promise.all([tempStore(), sample()]);
		const course = workspace.courses[0];
		const copy = structuredClone(course.offerings[0]);
		copy.data.id = "cs-210-spring-2027-02-zzzzzz";
		copy.data.section = "02";
		course.offerings.push(copy);
		const counts = seedSample(store, workspace, { now, students: 3 });
		expect(counts).toMatchObject({ student: 5, enrollment: 6 });
		expect(store.get("SELECT COUNT(*) AS n FROM (SELECT student_id FROM enrollment GROUP BY student_id HAVING COUNT(*) = 2)")).toEqual({ n: 1 });
	});

	it("never mixes samples with real students", async () => {
		const [store, workspace] = await Promise.all([tempStore(), sample()]);
		store.run("INSERT INTO student (id, name) VALUES ('real', 'Real Student')");
		expect(() => seedSample(store, workspace)).toThrow(/already holds students/);
		expect(() => seedSample(store, workspace, { offeringIds: ["nope"] })).toThrow();
	});

	it("rejects an unknown offering", async () => {
		const [store, workspace] = await Promise.all([tempStore(), sample()]);
		expect(() => seedSample(store, workspace, { offeringIds: [OFFERING, "nope"] })).toThrow(/No offering "nope"/);
		expect(store.get("SELECT COUNT(*) AS n FROM student")).toEqual({ n: 0 });
	});
});

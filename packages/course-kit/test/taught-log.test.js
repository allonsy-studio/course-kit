/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { classOn, localDay } from "../skills/taught-log/scripts/today.js";

const data = {
	course: { code: "CS101", term: { year: 2026, season: "fall" } },
	dates: {
		LABELS: { "2026-09-08": "Founders Day" },
		2026: {
			fall: {
				start: "2026-09-01",
				end: "2026-09-25",
				deadlines: {},
				holidays: ["2026-09-08"],
				substitutions: { "2026-09-10": "Monday" },
				finalExams: { start: "2026-09-28", end: "2026-09-30" },
			},
		},
	},
	schedule: {
		meetings: { days: ["Tuesday", "Thursday"], time: "11:00AM–12:20PM" },
		weeks: [
			{ topics: ["What is a computer?"] },
			{ topics: ["Binary numbers"], days: [{ day: 2, due: [{ title: "Lab 1", due: "2026-09-10" }] }] },
			{ topics: ["Algorithms"] },
		],
	},
	project: {},
	grading: {},
};

test("the local day follows the time zone, not UTC", () => {
	assert.deepEqual(localDay(new Date("2026-09-02T02:00:00Z"), "America/New_York"), { date: "2026-09-01", weekday: "Tuesday" });
});

test("a class day gives its week and day, and the next meeting with what is due by then", () => {
	const result = classOn({ data, date: "2026-09-01", weekday: "Tuesday" });
	assert.equal(result.status, "met");
	assert.equal(result.lesson.week, 1);
	assert.equal(result.lesson.day, 1);
	assert.equal(result.lesson.outline, undefined);
	assert.equal(result.next.date, "2026-09-03");
});

test("a holiday and a substitution for another weekday are not class days", () => {
	assert.deepEqual(
		[classOn({ data, date: "2026-09-08", weekday: "Tuesday" }).reason, classOn({ data, date: "2026-09-10", weekday: "Thursday" }).reason],
		["Founders Day", "runs a Monday schedule"],
	);
	const before = classOn({ data, date: "2026-09-08", weekday: "Tuesday" });
	assert.equal(before.next.date, "2026-09-15");
	assert.deepEqual(before.dueBy.map((due) => due.title), ["Lab 1"]);
});

test("days outside the term, off days and meeting days past the schedule are told apart", () => {
	assert.equal(classOn({ data, date: "2026-08-31", weekday: "Monday" }).status, "outside-term");
	assert.equal(classOn({ data, date: "2026-09-02", weekday: "Wednesday" }).status, "not-meeting-day");
	assert.equal(classOn({ data, date: "2026-09-22", weekday: "Tuesday" }).status, "missing");
	const late = { ...data, dates: { ...data.dates, LABELS: { "2026-09-24": "Fall Break" } } };
	late.dates[2026] = { fall: { ...data.dates[2026].fall, holidays: [{ start: "2026-09-24", end: "2026-09-25" }] } };
	assert.deepEqual(classOn({ data: late, date: "2026-09-24", weekday: "Thursday" }).reason, "Fall Break");
});

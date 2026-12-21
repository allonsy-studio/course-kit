/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { expect, test } from "vitest";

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
	expect(localDay(new Date("2026-09-02T02:00:00Z"), "America/New_York")).toStrictEqual({ date: "2026-09-01", weekday: "Tuesday" });
});

test("a class day gives its week and day, and the next meeting with what is due by then", () => {
	const result = classOn({ data, date: "2026-09-01", weekday: "Tuesday" });
	expect(result.status).toBe("met");
	expect(result.lesson.week).toBe(1);
	expect(result.lesson.day).toBe(1);
	expect(result.lesson.outline).toBe(undefined);
	expect(result.next.date).toBe("2026-09-03");
});

test("a holiday and a substitution for another weekday are not class days", () => {
	expect([classOn({ data, date: "2026-09-08", weekday: "Tuesday" }).reason, classOn({ data, date: "2026-09-10", weekday: "Thursday" }).reason]).toStrictEqual(["Founders Day", "runs a Monday schedule"]);
	const before = classOn({ data, date: "2026-09-08", weekday: "Tuesday" });
	expect(before.next.date).toBe("2026-09-15");
	expect(before.dueBy.map((due) => due.title)).toStrictEqual(["Lab 1"]);
});

test("days outside the term, off days and meeting days past the schedule are told apart", () => {
	expect(classOn({ data, date: "2026-08-31", weekday: "Monday" }).status).toBe("outside-term");
	expect(classOn({ data, date: "2026-09-02", weekday: "Wednesday" }).status).toBe("not-meeting-day");
	expect(classOn({ data, date: "2026-09-22", weekday: "Tuesday" }).status).toBe("missing");
	const late = { ...data, dates: { ...data.dates, LABELS: { "2026-09-24": "Fall Break" } } };
	late.dates[2026] = { fall: { ...data.dates[2026].fall, holidays: [{ start: "2026-09-24", end: "2026-09-25" }] } };
	expect(classOn({ data: late, date: "2026-09-24", weekday: "Thursday" }).reason).toStrictEqual("Fall Break");
});

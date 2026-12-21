/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { describe, expect, it } from "vitest";
import { minutesOf, planMeetings, weekdayOf } from "../../lib/workspace/schedule.js";

/** @type {import("../../lib/workspace/types.js").Term} */
const term = {
	id: "t",
	name: "Short term",
	startDate: "2027-03-01",
	endDate: "2027-03-14",
	dates: [
		{ date: "2027-03-02", kind: "holiday", label: "Holiday" },
		{ date: "2027-03-08", endDate: "2027-03-09", kind: "break", label: "Break" },
		{ date: "2027-03-04", kind: "deadline", label: "Deadline" },
	],
};

/** @type {import("../../lib/workspace/types.js").MeetingTime[]} */
const times = [
	{ id: "lab", label: "Lab", days: ["tue", "sun"], startTime: "14:00", endTime: "15:50", meetingUrl: "https://example.org/lab" },
	{ id: "lecture", label: "Lecture", days: ["tue", "thu"], startTime: "09:00", endTime: "10:15", building: "Main", room: "1" },
];

describe("planMeetings", () => {
	it("makes a meeting for each day of each meeting time, skipping holidays and breaks", () => {
		const { meetings } = planMeetings(times, term);
		expect(meetings.map((m) => `${m.date} ${m.meetingTimeId}`)).toEqual([
			"2027-03-04 lecture",
			"2027-03-07 lab",
			"2027-03-11 lecture",
			"2027-03-14 lab",
		]);
	});

	it("orders two meetings on one day by start time", () => {
		const { meetings } = planMeetings(times, { ...term, dates: [] });
		expect(meetings.filter((m) => m.date === "2027-03-02").map((m) => m.meetingTimeId)).toEqual(["lecture", "lab"]);
	});

	it("keeps the ID and lesson plan of a meeting that still falls on a class day", () => {
		const existing = [
			{ id: "keep-me", meetingTimeId: "lecture", date: "2027-03-04", planPath: "plans/a.md" },
			{ id: "gone", meetingTimeId: "lecture", date: "2027-03-02", planPath: "plans/b.md" },
		];
		const { meetings, dropped } = planMeetings(times, term, { existing });
		expect(meetings[0]).toBe(existing[0]);
		expect(dropped).toEqual([existing[1]]);
	});

	it("gives every new meeting a fresh, unused ID", () => {
		const { meetings } = planMeetings(times, { ...term, endDate: "2027-06-30" }, { taken: (id) => id.startsWith("0") });
		const ids = meetings.map((m) => m.id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(ids.some((id) => id.startsWith("0"))).toBe(false);
	});

	it("counts calendar days across a daylight saving change", () => {
		const { meetings } = planMeetings([{ ...times[1], days: ["sun"] }], { id: "t", name: "t", startDate: "2027-03-13", endDate: "2027-03-15" });
		expect(meetings.map((m) => m.date)).toEqual(["2027-03-14"]);
	});
});

describe("dates and times", () => {
	it("names the weekday of a date", () => {
		expect(weekdayOf("2027-01-11")).toBe("mon");
		expect(weekdayOf("2027-01-17")).toBe("sun");
	});

	it("turns a time into minutes after midnight", () => {
		expect(minutesOf("00:00")).toBe(0);
		expect(minutesOf("13:45")).toBe(825);
	});
});

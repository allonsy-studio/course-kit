/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "vitest";

import { buildLessons, courseDefines, projectMilestones, readCourseData, resolveTerm, withoutSchema } from "../lib/data/index.js";

const course = { code: "CS101", name: "Intro", term: { year: 2026, season: "fall" } };
const dates = {
	LABELS: { "2026-09-07": "Labor Day" },
	2026: {
		fall: {
			start: "2026-08-19",
			end: "2026-12-03",
			holidays: ["2026-09-07", { start: "2026-10-17", end: "2026-10-20" }],
			deadlines: {
				drop: { date: "2026-08-25", label: "Last day to add or drop", audience: "students" },
				grades: { date: "2026-09-01", label: "Grades due", audience: "faculty" },
			},
			finalExams: { start: "2026-12-07", end: "2026-12-14" },
			readingDays: ["2026-12-04", "2026-12-05"],
		},
	},
};
const schedule = {
	meetings: { days: ["Monday", "Wednesday", "Friday"], time: "9:00AM–9:50AM" },
	weeks: [{ topics: ["Intro"] }, { topics: ["Loops"] }, { topics: ["Test 1"] }, { topics: ["Functions"], resources: [] }],
};

test("resolveTerm labels the term and sorts the key dates", () => {
	const term = resolveTerm({ course, dates });
	expect(term.label).toBe("Fall 2026");
	expect(term.keyDates.map((item) => item.date)).toStrictEqual([...term.keyDates.map((item) => item.date)].sort());
	expect(term.keyDates.some((item) => item.label === "Labor Day" && item.display === "Monday, September 7, 2026")).toBeTruthy();
	expect(term.keyDates.some((item) => item.label.startsWith("Reading days") && item.display === "December 4–5, 2026")).toBeTruthy();
	expect(term.finalExamsDisplay).toBe("December 7–14, 2026");
	expect(term.instructorDates.map((item) => item.label)).toStrictEqual(["Grades due"]);
});

test("resolveTerm says what is missing and what the calendar has", () => {
	const dates = { 2026: { fall: { start: "2026-08-25", end: "2026-12-10", deadlines: {}, holidays: [], finalExams: { start: "2026-12-14", end: "2026-12-18" } } } };
	expect(() => resolveTerm({ course: {}, dates })).toThrow(/no course\.json, or it is empty/);
	expect(() => resolveTerm({ course: { code: "CS101" }, dates })).toThrow(/needs a `term`/);
	expect(() => resolveTerm({ course: { term: { year: 2026, season: "Fall" } }, dates })).toThrow(/says the term is 2026 Fall, but dates\.json has 2026 fall\. Match the year and season exactly/);
	expect(() => resolveTerm({ course: { term: { year: 2030, season: "fall" } }, dates: {} })).toThrow(/dates\.json has no terms/);
});

test("buildLessons lays meetings on the calendar and skips days before the term", () => {
	const term = resolveTerm({ course, dates });
	const lessons = buildLessons({ course, dates, schedule, term });
	expect(lessons[0].date).toBe("2026-08-19");
	expect(lessons[0].weekday).toBe("Wednesday");
	expect(lessons[0].day).toBe(2);
	expect(lessons[0].minutes).toBe(50);
	expect(lessons[0].outline.reduce((total, row) => total + row.minutes, 0)).toBe(50);
	expect(lessons[0].outline[0].segment).toBe("Welcome, introductions, how the course runs");
	expect(lessons[1].outline[0].segment).toBe("Welcome, recap the previous class, open questions");
});

test("buildLessons marks holidays, numbers real meetings and flags test weeks", () => {
	const term = resolveTerm({ course, dates });
	const lessons = buildLessons({ course, dates, schedule, term });
	const holiday = lessons.find((lesson) => lesson.date === "2026-09-07");
	expect(holiday.noClass).toBe("Labor Day");
	expect(holiday.meeting).toBe(null);
	const meetings = lessons.filter((lesson) => lesson.meeting).map((lesson) => lesson.meeting);
	expect(meetings).toStrictEqual(meetings.map((_, index) => index + 1));
	expect(lessons.filter((lesson) => lesson.week === 3).every((lesson) => lesson.testWeek)).toBeTruthy();
});

test("buildLessons falls back to the default meeting days and tolerates no weeks", () => {
	const term = resolveTerm({ course, dates });
	const lessons = buildLessons({ course, dates, schedule: { weeks: [{ topics: ["A"] }] }, term });
	expect([...new Set(lessons.map((lesson) => lesson.weekday))]).toStrictEqual(["Thursday"]);
	expect(buildLessons({ course, dates, schedule: {}, term })).toStrictEqual([]);
});

test("buildLessons carries the meeting room, or null without one", () => {
	const term = resolveTerm({ course, dates });
	const withRoom = { ...schedule, meetings: { ...schedule.meetings, room: "Room 262" } };
	expect(buildLessons({ course, dates, schedule: withRoom, term }).every((lesson) => lesson.room === "Room 262")).toBeTruthy();
	expect(buildLessons({ course, dates, schedule, term })[0].room).toBe(null);
});

test("buildLessons reads per-meeting readings and deadlines, and places project milestones", () => {
	const term = resolveTerm({ course, dates });
	const week = { topics: ["Intro"], days: [{ day: 2, readings: [{ title: "Ch 1" }], due: [{ title: "Quiz", due: "2026-08-24" }] }] };
	const project = { title: "Final", url: "/project/", rubric: { criteria: [{ id: "M1", title: "Proposal", due: "2026-08-26" }, { title: "No date" }] } };
	const lessons = buildLessons({ course, dates, schedule: { meetings: schedule.meetings, weeks: [week] }, project, term });
	const [first, second] = lessons;
	expect(first.meetingReadings[0].title).toBe("Ch 1");
	expect(first.due[0].title).toBe("Quiz");
	expect(second.meetingReadings).toStrictEqual([]);
	// The only weeks authored end on the second meeting, the last one on or before M1's date.
	expect(second.due.map((item) => [item.title, item.href, item.due])).toStrictEqual([["M1 · Proposal", "/project/", "2026-08-26"]]);
});

test("projectMilestones reads components or dated rubric criteria", () => {
	expect(projectMilestones({ title: "P", components: [{ name: "Plan", date: "2026-11-02", dueTime: "9:00AM" }] })).toStrictEqual([
		{ title: "P: Plan", label: "Plan", due: "2026-11-02", dueTime: "9:00AM" },
	]);
	expect(projectMilestones({ rubric: { criteria: [{ id: "M1", title: "Proposal", due: "2026-10-23" }, { title: "Undated" }] } })).toStrictEqual([
		{ title: "M1 · Proposal", label: "M1 · Proposal", due: "2026-10-23", dueTime: undefined },
	]);
	expect(projectMilestones(undefined)).toStrictEqual([]);
});

test("readCourseData reads the data files and tolerates missing ones", () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "course-kit-data-"));
	fs.writeFileSync(path.join(dir, "course.json"), JSON.stringify(course));
	const data = readCourseData(dir);
	expect(data.course.code).toBe("CS101");
	expect(data.schedule).toStrictEqual({});
});

test("a data file that is not valid JSON is named in the error", () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kit-data-"));
	fs.writeFileSync(path.join(dir, "schedule.json"), '{"weeks":[{"topics":["Intro"]},]}');
	expect(() => readCourseData(dir)).toThrow(/schedule\.json could not be read as JSON.*comma/s);
});

test("courseDefines sees a data file or folder of the same name", () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "course-kit-defines-"));
	fs.writeFileSync(path.join(dir, "site.js"), "export default {};");
	fs.mkdirSync(path.join(dir, "term"));
	expect(courseDefines("site", dir)).toBe(true);
	expect(courseDefines("term", dir)).toBe(true);
	expect(courseDefines("lessons", dir)).toBe(false);
});

test("the course's strings.json words the term dates and lesson plans", () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "course-kit-strings-"));
	for (const [name, data] of Object.entries({ course, dates, schedule, strings: { term: { classesBegin: "First day" }, lessons: { buffer: "Questions" } } })) fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(data));
	const data = readCourseData(dir);
	const term = resolveTerm(data);
	expect(term.keyDates.map((item) => item.label)).toContain("First day");
	expect(term.keyDates.map((item) => item.label)).toContain("Last day of classes");
	expect(buildLessons({ ...data, term })[0].outline.at(-1).segment).toBe("Questions");
});

test("withoutSchema drops only a top-level $schema key", () => {
	expect(withoutSchema({ $schema: "x", A: { min: 90 } })).toStrictEqual({ A: { min: 90 } });
	expect(withoutSchema({ A: { $schema: "kept" } })).toStrictEqual({ A: { $schema: "kept" } });
	expect(withoutSchema([1])).toStrictEqual([1]);
	expect(withoutSchema("text")).toBe("text");
});

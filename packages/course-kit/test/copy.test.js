/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "vitest";

import { checkOptions } from "../lib/check.js";
import { COPY_DEFAULTS, copyJson, fill, plural, resolveCopy } from "../lib/copy.js";
import { courseDeadlines, dueKeyItems, dueKindLabel, expandTokens, scheduleWeeks } from "../lib/filters.js";
import { resolveSite } from "../lib/data/site.js";
import { prepareWorksheet, setWorksheetDefaults } from "../lib/worksheets.js";

const dirWith = (strings) => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "course-kit-copy-"));
	if (strings !== undefined) fs.writeFileSync(path.join(dir, "strings.json"), typeof strings === "string" ? strings : JSON.stringify(strings));
	return dir;
};

test("the defaults are the spec's strings, home says Today's class and the past-weeks label never swaps", () => {
	expect(COPY_DEFAULTS.home.todayLabel).toBe("Today's class");
	expect(COPY_DEFAULTS.schedule.hidePast).toBe("Hide past weeks");
	expect(!("showPast" in COPY_DEFAULTS.schedule)).toBeTruthy();
	expect(COPY_DEFAULTS.schedule.dueKindReading).toBe("Reading check");
	for (const dropped of ["selfMarked", "notChecked", "navRight", "navWrong", "missedLead", "review", "questions", "seeResults", "results"]) expect(!(dropped in COPY_DEFAULTS.worksheet), dropped).toBeTruthy();
	expect(COPY_DEFAULTS.worksheet.checkAll).toBe("See results");
});

test("strings.json overrides a key, keeps the rest, and fails on a key that is not a copy key", () => {
	const copy = resolveCopy({ dataDir: dirWith({ schedule: { dueKindReading: "Homework" }, code: { languages: { rust: "Rust" } } }) });
	expect(copy.schedule.dueKindReading).toBe("Homework");
	expect(copy.schedule.dueKindTest).toBe("Test");
	expect(copy.code.languages.rust).toBe("Rust");
	expect(copy.code.languages.bash).toBe("Terminal");
	expect(() => resolveCopy({ dataDir: dirWith({ schedule: { nope: "x" } }) })).toThrow(/strings\.json: "schedule\.nope" is not a copy key/);
	expect(() => resolveCopy({ dataDir: dirWith({ nowhere: { a: "x" } }) })).toThrow(/strings\.json: "nowhere\.a" is not a copy key/);
	expect(() => resolveCopy({ dataDir: dirWith({ schedule: { today: 3 } }) })).toThrow(/must be a string/);
	expect(() => resolveCopy({ dataDir: dirWith() })).not.toThrow();
	resolveCopy({ dataDir: "_data" });
});

test("a course's own namespaces layer on the shared defaults, strings.json can override them, and a shared name is refused", () => {
	try {
		const copy = resolveCopy({ dataDir: dirWith({ phpLab: { run: "Go" } }), extra: { phpLab: { run: "Run", reset: "Reset" } } });
		expect(copy.phpLab.run).toBe("Go");
		expect(copy.phpLab.reset).toBe("Reset");
		expect(copy.nav.site).toBe("Site");
		expect(() => resolveCopy({ dataDir: dirWith({ phpLab: { nope: "x" } }) })).toThrow(/"phpLab\.nope" is not a copy key/);
		expect(() => resolveCopy({ extra: { nav: { site: "x" } } })).toThrow(/"nav" is a shared namespace/);
	} finally {
		resolveCopy({ dataDir: "_data", extra: {} });
	}
});

test("fill replaces placeholders and plural picks the variant for the count", () => {
	expect(fill("Week {week} · {weekday}", { week: 3, weekday: "Tuesday" })).toBe("Week 3 · Tuesday");
	expect(fill("{missing}!", {})).toBe("!");
	expect(fill(plural(COPY_DEFAULTS.home, "dueInDays", 1), { count: 1 })).toBe("In 1 day");
	expect(fill(plural(COPY_DEFAULTS.home, "dueInDays", 3), { count: 3 })).toBe("In 3 days");
	expect(fill(plural(COPY_DEFAULTS.schedule, "pastHidden", 2), { count: 2 })).toBe("2 finished weeks hidden.");
});

test("copyJson carries the copy, the worksheet's own wording, and cannot close its script tag", () => {
	const copy = resolveCopy({ dataDir: dirWith() });
	const json = copyJson({ copy, worksheet: { copy: { ...copy.worksheet, notice: "<b>x</b>" } } });
	expect(!json.includes("<")).toBeTruthy();
	expect(JSON.parse(json).worksheet.notice).toBe("<b>x</b>");
	expect(JSON.parse(copyJson({ copy })).worksheet.checkAll).toBe("See results");
});

test("the campus zone comes from the config and falls back to UTC", () => {
	expect(resolveSite({ course: { code: "X", name: "Y" }, institution: { timezone: "America/Chicago" }, env: {} }).timezone).toBe("America/Chicago");
	expect(resolveSite({ course: { code: "X", name: "Y" }, env: {} }).timezone).toBe("UTC");
	expect(() => checkOptions({})).not.toThrow();
});

const lessons = [
	{ week: 1, day: 1, weekday: "Tuesday", date: "2026-09-01", display: "Tuesday, September 1, 2026", time: "10:00AM–11:15AM", topics: ["Intro"], meetingReadings: [{ title: "Read A", href: "/a", due: "2026-09-01", dueTime: "11:59PM" }], due: [{ title: "Lab 1", href: "/lab", due: "2026-09-03", dueTime: "11:59PM" }] },
	{ week: 1, day: 2, weekday: "Thursday", date: "2026-09-03", display: "Thursday, September 3, 2026", time: "10:00AM–11:15AM", topics: ["Test 1"], meetingReadings: [], due: [{ title: "Quiz", due: "2026-09-03", kind: "practice" }] },
	{ week: 2, day: 1, weekday: "Tuesday", date: "2026-09-08", display: "Tuesday, September 8, 2026", time: "10:00AM–11:15AM", topics: ["Test 2"], noClass: "Holiday", meetingReadings: [], due: [] },
];
const weeks = [{ readings: [{ title: "No due", href: "/n" }, { title: "Week reading", href: "/w", due: "2026-09-02" }] }, {}];

test("scheduleWeeks adds a test entry per Test n topic on a day that meets, and kind fallbacks", () => {
	const [first, second] = scheduleWeeks(lessons, weeks);
	expect(first.meetings[0].due.map((item) => [item.title, item.kind])).toStrictEqual([["Lab 1", "graded"]]);
	const test1 = first.meetings[1].due.find((item) => item.title === "Test 1");
	expect([test1.kind, test1.due, test1.dueTime, test1.dueLabel, test1.href]).toStrictEqual(["test", "2026-09-03", "10:00AM", "Thu, Sep 3, 10:00AM", undefined]);
	expect(first.meetings[1].due.find((item) => item.title === "Quiz").kind).toBe("practice");
	expect(first.meetings[0].readings[0].kind).toBe("reading");
	expect(first.readings[0].kind, "a reading with no due date has no chip").toBe(undefined);
	expect(first.readings[1].kind).toBe("reading");
	expect(second.meetings[0].due, "a holiday carrying a Test topic is skipped").toStrictEqual([]);
});

test("courseDeadlines sorts, de-duplicates and covers meetings, readings and the final exam", () => {
	const built = scheduleWeeks(lessons, weeks);
	const list = courseDeadlines(built, { finalExam: { date: "2026-12-08", start: "9:00AM" } });
	expect(list.map((item) => item.title)).toStrictEqual(["Read A", "Week reading", "Quiz", "Test 1", "Lab 1", "Final exam"]);
	const [readA, , quiz, test1, lab, exam] = list;
	expect([readA.sort, test1.sort, quiz.sort, lab.sort, exam.sort]).toStrictEqual(["2026-09-01T23:59", "2026-09-03T10:00", "2026-09-03T10:00", "2026-09-03T23:59", "2026-12-08T09:00"]);
	expect([lab.kind, readA.kind, exam.kind, quiz.kind]).toStrictEqual(["graded", "reading", "test", "practice"]);
	expect(exam.href).toBe(undefined);
	expect(courseDeadlines([...built, ...built]).length, "the same iso|title is kept once").toBe(5);
	expect(list.find((item) => item.title === "No due")).toBe(undefined);
	expect(courseDeadlines(built, undefined, { ...COPY_DEFAULTS, schedule: { ...COPY_DEFAULTS.schedule, finalExam: "Exam" } }).length).toBe(5);
});

test("the due chips come from the kind table, never from a title", () => {
	expect(dueKindLabel("reading")).toBe("Reading check");
	expect(dueKindLabel("practice", { schedule: { dueKindPractice: "Drill" } })).toBe("Drill");
	const keys = dueKeyItems(scheduleWeeks(lessons, weeks));
	expect(keys.map((key) => [key.kind, key.note]), "a graded kind is its chip alone; the practice chip says it is not graded").toStrictEqual([["test", ""], ["graded", ""], ["reading", ""], ["practice", "not graded"]]);
});

test("data tokens in grading prose come from the course's data", () => {
	const data = { schedule: { meetings: { days: ["Tuesday", "Thursday"], time: "10:00AM–11:15AM" } }, lessons, project: { due: "2026-12-03", dueTime: "11:59 pm" }, copy: COPY_DEFAULTS };
	expect(expandTokens("Due at {classStart}, last on {lastClass}; final due {finalDue}.", data)).toBe("Due at Tuesday and Thursday at 10:00AM, last on Thursday, September 3, 2026; final due Thursday, December 3, 2026, 11:59PM.");
	expect(expandTokens("{finalDue}", {})).toBe("{finalDue}");
	expect(expandTokens("no tokens", data)).toBe("no tokens");
});

test("checkMode is end by default, settable per worksheet and per site, and validated", () => {
	expect(prepareWorksheet({ title: "T", sections: [] }).worksheet.checkMode).toBe("end");
	expect(prepareWorksheet({ title: "T", sections: [], checkMode: "question" }).worksheet.checkMode).toBe("question");
	setWorksheetDefaults({ checkMode: "question" });
	try {
		expect(prepareWorksheet({ title: "T", sections: [] }).worksheet.checkMode).toBe("question");
		expect(prepareWorksheet({ title: "T", sections: [], checkMode: "end" }).worksheet.checkMode).toBe("end");
	} finally {
		setWorksheetDefaults();
	}
	expect(() => prepareWorksheet({ title: "T", sections: [], checkMode: "often" })).toThrow(/checkMode is "often"/);
	expect(() => setWorksheetDefaults({ checkMode: "often" })).toThrow(/must be "question" or "end"/);
	expect(() => checkOptions({ worksheets: { checkMode: "often" } })).toThrow(/worksheets\.checkMode/);
	expect(prepareWorksheet({ title: "T", sections: [] }).worksheet.copy.checkOne).toBe("Check answer");
});

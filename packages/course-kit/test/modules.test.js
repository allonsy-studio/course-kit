/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { expect, test } from "vitest";

import { dateRange, dueLabel, fullDate, scheduleKeyDates, scheduleMonths, timeOfDay } from "../lib/filters.js";
import { SLIDE_LINE_BUDGET, markdown } from "../lib/markdown.js";
import { processCSS } from "../lib/postcss.js";
import { parseWorksheet, prepareWorksheet } from "../lib/worksheets.js";

test("date filters format ISO dates", () => {
	expect(fullDate("2026-08-19")).toBe("Wednesday, August 19, 2026");
	expect(dateRange("2026-10-17", "2026-10-20")).toBe("October 17–20, 2026");
	expect(dateRange("2026-11-30", "2026-12-04")).toBe("November 30 – December 4, 2026");
	expect(timeOfDay("11:59 pm")).toBe("11:59PM");
});

test("markdown escapes text fences instead of passing them through as HTML", () => {
	const html = markdown.render("```text\n<b>x</b>\n```");
	expect(html.includes("&lt;b&gt;")).toBeTruthy();
	expect(!html.includes("<b>x</b>")).toBeTruthy();
	expect(SLIDE_LINE_BUDGET).toBe(17.5);
});

test("prepareWorksheet makes site paths absolute only when given a hostname", () => {
	const authored = {
		title: "T",
		sections: [{ title: "S", questions: [{ id: "q1", kind: "choice", options: ["a", "b"], answer: 0, sources: [{ href: "/slides/x/" }, { href: "https://e.org/y" }] }] }],
	};
	const hrefs = (data) => data.worksheet.sections[0].questions[0].sources.map((source) => source.href);
	expect(hrefs(prepareWorksheet(authored, { hostname: "https://example.edu" }))).toStrictEqual(["https://example.edu/slides/x/", "https://e.org/y"]);
	expect(hrefs(prepareWorksheet(authored))).toStrictEqual(["/slides/x/", "https://e.org/y"]);
	expect(typeof parseWorksheet).toBe("function");
});

test("processCSS minifies in production and keeps only _-prefixed imports inline", async () => {
	const previous = process.env.ELEVENTY_ENV;
	process.env.ELEVENTY_ENV = "production";
	try {
		const css = await processCSS('@import "font.css";\na {\n  color: red;\n}\n', { page: { inputPath: "x.css", outputPath: undefined } });
		expect(css.includes('@import "font.css"')).toBeTruthy();
		expect(css.includes("a{color:red}")).toBeTruthy();
	} finally {
		if (previous === undefined) delete process.env.ELEVENTY_ENV;
		else process.env.ELEVENTY_ENV = previous;
	}
});

test("markdown accepts vocab and api slide kinds and rejects unknown ones", () => {
	for (const kind of ["vocab", "api"]) {
		const html = markdown.render(`>>> slide ${kind}\n# term\n\nA definition.\n\n>>>\n`);
		expect(html.includes(`data-kind="${kind}"`)).toBeTruthy();
	}
	expect(() => markdown.render(">>> slide bogus\n# x\n>>>\n")).toThrow(/bogus/);
});

test("markdown drops ::: tags containers from a deck", () => {
	const html = markdown.render(">>> slide vocab\n# term\n\nA definition.\n\n::: tags\ntest: 2\n:::\n\n>>>\n");
	expect(html.includes("A definition.")).toBeTruthy();
	expect(!html.includes("test: 2")).toBeTruthy();
});

test("judge questions carry highlighted lines and a snippet's fence language", () => {
	const authored = {
		title: "T",
		sections: [{ title: "S", questions: [{ id: "q1", kind: "judge", lang: "python", code: "x = 1", lines: ["def f():", "    return 'a'"], answer: 1 }] }],
	};
	const [question] = prepareWorksheet(authored).worksheet.sections[0].questions;
	expect(question.codeLines.length).toBe(2);
	expect(question.codeLines[0].html).toMatch(/<span class="token keyword">def<\/span>/);
	expect(question.codeHtml).toMatch(/<span class="token number">1<\/span>/);
});

test("dueLabel reads a due date and time, or nothing", () => {
	expect(dueLabel({ due: "2026-10-27", dueTime: "11:59 pm" })).toBe("Tue, Oct 27, 11:59PM");
	expect(dueLabel({ due: "2026-10-27" })).toBe("Tue, Oct 27");
	expect(dueLabel({})).toBe("");
});

test("scheduleMonths links each month with a meeting to its first week, and says which weeks it spans", () => {
	const weeks = [
		{ week: 1, meetings: [{ iso: "2026-08-31" }, { iso: "2026-09-01" }] },
		{ week: 2, meetings: [{ iso: "2026-09-07", noClass: "Labor Day" }, { iso: "2026-09-08" }] },
		{ week: 3, meetings: [{ iso: "2026-10-01", noClass: "Break" }] },
	];
	expect(scheduleMonths(weeks)).toStrictEqual([{ name: "August", week: 1, last: 1 }, { name: "September", week: 1, last: 2 }]);
	expect(scheduleMonths()).toStrictEqual([]);
});

test("scheduleKeyDates groups tests, milestones, the exam and no-class days, and leaves out empty groups", () => {
	const lessons = [
		{ display: "Tuesday, October 6, 2026", topics: ["Test 1"] },
		{ display: "Tuesday, October 13, 2026", topics: ["Test 2"], noClass: "Fall break" },
	];
	const project = { title: "Final project", components: [{ name: "Plan", date: "2026-11-02", dueTime: "start of class" }] };
	const groups = scheduleKeyDates(lessons, project, { date: "2026-12-08", start: "9:00am", end: "12:00pm" });
	expect(groups.map((group) => group.title)).toStrictEqual(["Tests", "Final project", "Final exam", "No class"]);
	expect(groups[0].items).toStrictEqual([{ label: "Test 1", date: "Tuesday, October 6, 2026" }]);
	expect(groups[1].items[0].label).toBe("Plan");
	expect(scheduleKeyDates([], undefined, undefined)).toStrictEqual([]);
});

test("prepareWorksheet supplies the quiz wording a worksheet can override", () => {
	const { copy } = prepareWorksheet({ title: "T", sections: [], copy: { seeResults: "Show my score" } }).worksheet;
	expect(copy.checkOne).toBe("Check answer");
	expect(copy.notGraded).toBe("Not graded");
	expect(copy.seeResults).toBe("Show my score");
});

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import path from "node:path";
import { afterEach, expect, test } from "vitest";

import { WebC } from "@11ty/webc";

import { checkOptions } from "../lib/check.js";
import { compactDate, dateIn, dateRange, dueLabel, examSlot, fullDate, scheduleKeyDates, setDateFormats, timeOfDay } from "../lib/filters.js";
import { packageRoot } from "../lib/paths.js";

afterEach(() => setDateFormats());

test("the long form is the default; the short form abbreviates the weekday and month and leaves out the year", () => {
	expect(fullDate("2026-10-23")).toBe("Friday, October 23, 2026");
	expect(compactDate("2026-10-23")).toBe("Fri, Oct 23");
	expect(dateIn("2026-10-23", "short")).toBe("Fri, Oct 23");
	expect(dateIn("2026-10-23", "full")).toBe("Friday, October 23, 2026");
	expect(dateIn("2026-10-23")).toBe("Friday, October 23, 2026");
});

test("a date that is empty or not a date passes through, and a Date object works", () => {
	expect(compactDate("")).toBe("");
	expect(compactDate("soon")).toBe("soon");
	expect(compactDate(new Date("2026-10-23T00:00:00Z"))).toBe("Fri, Oct 23");
});

test("date ranges name the month once when they share it", () => {
	expect(dateRange("2026-10-17", "2026-10-20")).toBe("October 17–20, 2026");
	expect(dateRange("2026-11-30", "2026-12-04")).toBe("November 30 – December 4, 2026");
});

test("due labels use the short form, or nothing when there is no date", () => {
	expect(dueLabel({ due: "2026-10-27", dueTime: "11:59 pm" })).toBe("Tue, Oct 27, 11:59PM");
	expect(dueLabel({ due: "2026-10-27" })).toBe("Tue, Oct 27");
	expect(dueLabel({})).toBe("");
});

test("setDateFormats changes the named formats and the language, and no argument restores them", () => {
	setDateFormats({ short: { month: "numeric", day: "numeric" } });
	expect(compactDate("2026-10-23")).toBe("10/23");
	expect(fullDate("2026-10-23"), "the long form keeps its default").toBe("Friday, October 23, 2026");
	setDateFormats({ locale: "fr-CA" });
	expect(fullDate("2026-10-23")).toBe("vendredi 23 octobre 2026");
	setDateFormats();
	expect(compactDate("2026-10-23")).toBe("Fri, Oct 23");
});

test("the exam slot and the key dates take the short form on request", () => {
	const exam = { date: "2026-12-08", start: "9:00am", end: "12:00pm" };
	expect(examSlot(exam)).toBe("Tuesday, December 8, 2026, 9:00AM–12:00PM");
	expect(examSlot(exam, "short")).toBe("Tue, Dec 8, 9:00AM–12:00PM");
	const project = { title: "Final project", components: [{ name: "Plan", date: "2026-11-02", due: "2026-11-02", dueTime: "11:59 pm" }] };
	const dates = (style) => scheduleKeyDates([], project, exam, undefined, style).flatMap((group) => group.items.map((item) => item.date));
	expect(dates()).toStrictEqual(["Monday, November 2, 2026, 11:59PM", "Tuesday, December 8, 2026, 9:00AM–12:00PM"]);
	expect(dates("short")).toStrictEqual(["Mon, Nov 2, 11:59PM", "Tue, Dec 8, 9:00AM–12:00PM"]);
	expect(timeOfDay("11:59 pm")).toBe("11:59PM");
});

test("the rubric's Due column is short by default, and long with date-style", async () => {
	const render = async (attrs) => {
		const page = new WebC();
		page.defineComponents(path.join(packageRoot, "components", "ui", "table-rubric.webc"));
		page.setHelper("dateIn", dateIn);
		page.setHelper("timeOfDay", timeOfDay);
		page.setContent(`<table-rubric :@criteria="criteria" :@copy="copy" ${attrs}></table-rubric>`);
		const copy = { milestone: "Milestone", due: "Due", points: "Points", whatIsGraded: "What is graded", totalPointsPossible: "Total" };
		const criteria = [{ title: "Plan", due: "2026-10-23", dueTime: "12:00 pm", points: 10, description: "A plan" }, { title: "Draft", points: 5, description: "A draft" }];
		return (await page.compile({ data: { criteria, copy } })).html;
	};
	const due = (html) => [...html.matchAll(/<td role="cell" class="due">.*?<\/td>/g)].map((match) => match[0].replace(/<[^>]+>/g, "").replace(/^Due/, ""));
	expect(due(await render(""))).toStrictEqual(["Fri, Oct 23, 12:00PM", ""]);
	expect(due(await render('@date-style="full"'))).toStrictEqual(["Friday, October 23, 2026, 12:00PM", ""]);
	expect(due(await render('@date-style="short"'))).toStrictEqual(["Fri, Oct 23, 12:00PM", ""]);
});

test("checkOptions accepts the date formats and says what is wrong with one that would be ignored", () => {
	expect(() => checkOptions({ dateFormats: { locale: "fr-CA", full: { dateStyle: "full" }, short: { month: "numeric", day: "numeric" } } })).not.toThrow();
	expect(() => checkOptions({ dateFormats: { local: "en-US" } })).toThrow(/unknown option `dateFormats\.local`\. Did you mean `locale`\?/);
	expect(() => checkOptions({ dateFormats: { locale: "not a tag" } })).toThrow(/not a language tag/);
	expect(() => checkOptions({ dateFormats: { short: "Oct 23" } })).toThrow(/`dateFormats\.short` must be Intl\.DateTimeFormat options/);
	expect(() => checkOptions({ dateFormats: { full: { month: "huge" } } })).toThrow(/`dateFormats\.full` must be Intl\.DateTimeFormat options/);
});

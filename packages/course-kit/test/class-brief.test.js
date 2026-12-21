/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "vitest";

import { briefContext, briefDates, configTimezone, deckFacts, pagesSite, resolveTimezone } from "../skills/class-brief/scripts/context.js";

const starter = path.resolve(import.meta.dirname, "../examples/starter");
const zone = "America/New_York";

/** A copy of the starter course whose origin is `remote`. */
const course = (remote = "https://github.com/example-college/cs101.git") => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "class-brief-"));
	fs.cpSync(starter, dir, { recursive: true, filter: (file) => !file.includes("node_modules") });
	execFileSync("git", ["-C", dir, "init", "-q"]);
	execFileSync("git", ["-C", dir, "remote", "add", "origin", remote]);
	return dir;
};

test("an evening run briefs the next day in the course's zone, not UTC's", () => {
	// 7:40 PM Wednesday in New York is already Thursday in UTC.
	const { today, tomorrow, lateRun } = briefDates(new Date("2026-09-02T23:40:00Z"), zone);
	expect([today.date, today.weekday, tomorrow.date, tomorrow.weekday, lateRun]).toStrictEqual(["2026-09-02", "Wednesday", "2026-09-03", "Thursday", false]);
});

test("a run delayed past midnight still briefs the day after the evening it was meant for", () => {
	const { today, tomorrow, lateRun } = briefDates(new Date("2026-09-03T05:30:00Z"), zone);
	expect([today.date, tomorrow.date, lateRun]).toStrictEqual(["2026-09-02", "2026-09-03", true]);
});

test("the time zone comes from the Eleventy config, then the fallback, then UTC with a warning", () => {
	expect(configTimezone(starter)).toBe(zone);
	const empty = fs.mkdtempSync(path.join(os.tmpdir(), "class-brief-"));
	expect(configTimezone(empty)).toBe("");
	expect(resolveTimezone(starter, "America/Chicago")).toStrictEqual({ timeZone: zone });
	expect(resolveTimezone(empty, "America/Chicago")).toStrictEqual({ timeZone: "America/Chicago" });
	const { timeZone, warning } = resolveTimezone(empty);
	expect(timeZone).toBe("UTC");
	expect(warning).toMatch(/institution\.timezone is not set/);
});

test("the deck address follows the origin's GitHub Pages site", () => {
	expect(pagesSite(course())).toBe("https://example-college.github.io/cs101");
	expect(pagesSite(course("git@github.com:example-college/example-college.github.io.git"))).toBe("https://example-college.github.io");
	expect(pagesSite(fs.mkdtempSync(path.join(os.tmpdir(), "class-brief-")))).toBe("");
});

test("a deck's title and draft flag come from its front matter", () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "class-brief-"));
	const file = path.join(dir, "deck.md");
	fs.writeFileSync(file, '---\ntitle: "Loops"\ndraft: true\n---\n# Slide\n');
	expect(deckFacts(file)).toStrictEqual({ title: "Loops", draft: true });
	expect(deckFacts(path.join(dir, "none.md"))).toBe(null);
});

test("a meeting day gets the lesson, its decks, the room and the deadlines in the window", () => {
	const context = briefContext({ repo: course(), now: new Date("2026-09-02T23:40:00Z") });
	expect(context.status).toBe("class");
	expect([context.lesson.week, context.lesson.day, context.lesson.room]).toStrictEqual([2, 2, "Science Hall 101"]);
	expect(context.deck.url).toBe("https://example-college.github.io/cs101/slides/week-2-day-2/");
	expect(context.deck.missing).toBe(true);
	expect(context.previous.date).toBe("2026-09-01");
	expect(context.window.every((lesson) => lesson.date >= "2026-09-02" && lesson.date <= "2026-09-23")).toBeTruthy();
	expect(context.lesson.outline).toBe(undefined);
});

test("days without a meeting, or without a calendar entry, say which", () => {
	const repo = course();
	expect(briefContext({ repo, now: new Date("2026-09-01T23:40:00Z") }).status).toBe("no-meeting");
	// The starter's schedule ends in week 3, so a later Thursday has no entry.
	expect(briefContext({ repo, now: new Date("2026-10-07T23:40:00Z") }).status).toBe("no-entry");
	// With a full term, Thanksgiving is a holiday on a Thursday.
	const file = path.join(repo, "_data", "schedule.json");
	const schedule = JSON.parse(fs.readFileSync(file, "utf8"));
	fs.writeFileSync(file, JSON.stringify({ ...schedule, weeks: Array.from({ length: 16 }, () => ({ topics: ["Topic"] })) }));
	const holiday = briefContext({ repo, now: new Date("2026-11-25T23:40:00Z") });
	expect([holiday.status, holiday.lesson.noClass]).toStrictEqual(["no-class", "Thanksgiving Recess"]);
});

test("a site address overrides the Pages default", () => {
	const context = briefContext({ repo: course(), now: new Date("2026-09-02T23:40:00Z"), siteUrl: "https://cs101.example.edu/" });
	expect(context.deck.url).toBe("https://cs101.example.edu/slides/week-2-day-2/");
});

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import path from "node:path";
import { expect, test } from "vitest";

import { WebC } from "@11ty/webc";

import { fill, resolveCopy } from "../lib/copy.js";
import { packageRoot } from "../lib/paths.js";

const COURSE = { outcomes: ["Write a page."], textbook: { required: "None." } };
const GRADING = { homework: { title: "Homework", weight: "100%", body: "Weekly." } };

/** Render `<syllabus>` with page data, as a course page would. */
async function render(data = {}, attrs = "") {
	const page = new WebC();
	page.defineComponents([path.join(packageRoot, "components", "site", "syllabus.webc"), path.join(packageRoot, "components", "ui", "callout.webc")]);
	for (const helper of ["fullDate", "timeOfDay", "examSlot", "lastMeeting", "expandTokens", "calloutLabel"]) page.setHelper(helper, (value) => String(value));
	page.setHelper("fill", fill);
	page.setContent(`<syllabus ${attrs}></syllabus>`);
	const compiled = await page.compile({ data: { course: COURSE, grading: GRADING, copy: resolveCopy(), term: { keyDates: [] }, site: {}, schedule: {}, project: {}, ...data } });
	return compiled.html.replace(/<(style|script)[\s\S]*?<\/\1>/g, "");
}

/** The ids the contents list links to, in order. */
const linked = (html) => [...html.matchAll(/<a href="#([\w-]+)">/g)].map((match) => match[1]);

test("the syllabus lists its parts in a labelled nav, in page order, each linking to a heading that exists", async () => {
	const html = await render({ term: { keyDates: [{ label: "Classes begin", display: "Aug 25" }] } });
	expect(html).toMatch(/<nav aria-labelledby="syllabus-contents-label"[^>]*class="syllabus-contents screen-only"/);
	expect(html).toMatch(/<p id="syllabus-contents-label" class="rail-label">Contents<\/p>/);
	const ids = linked(html);
	expect(ids).toStrictEqual(["outcomes", "text", "technology", "coursework", "grading", "key-dates"]);
	for (const id of ids) expect(html, `${id} is a heading`).toMatch(new RegExp(`<h3 id="${id}">`));
	expect([...html.matchAll(/<h3 id="([\w-]+)">/g)].map((match) => match[1]), "the headings are in the same order as the links").toStrictEqual(ids);
	expect(html).toMatch(/style="--parts: 6"/);
});

test("a part the course leaves out is not listed", async () => {
	expect(!linked(await render()).includes("additional-outcomes")).toBeTruthy();
	expect(!linked(await render()).includes("key-dates")).toBeTruthy();
	expect(linked(await render({ grading: undefined }))).toStrictEqual(["outcomes", "text", "technology"]);
	const html = await render({ course: { ...COURSE, additionalOutcomes: ["Compare."] } });
	expect(linked(html).slice(0, 2)).toStrictEqual(["outcomes", "additional-outcomes"]);
	expect(html).toMatch(/<a href="#additional-outcomes">Additional outcomes<\/a>/);
	expect(html).toMatch(/<h3 id="additional-outcomes">/);
});

test("contents=\"false\" and course.syllabusContents false leave the list out, and the prop wins over the data", async () => {
	for (const html of [await render({}, '@contents="false"'), await render({ course: { ...COURSE, syllabusContents: false } })]) {
		expect(html).not.toMatch(/syllabus-contents/);
		expect(html, "the syllabus itself is unchanged").toMatch(/<h3 id="outcomes">/);
	}
	expect(await render({ course: { ...COURSE, syllabusContents: false } }, '@contents="true"')).toMatch(/syllabus-contents/);
	expect(await render({}, '@contents="true"')).toMatch(/syllabus-contents/);
	expect(await render({ course: { ...COURSE, syllabusContents: true } })).toMatch(/syllabus-contents/);
});

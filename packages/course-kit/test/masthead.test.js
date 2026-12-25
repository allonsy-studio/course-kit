/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import path from "node:path";
import { expect, test } from "vitest";

import { WebC } from "@11ty/webc";

import { resolveCopy } from "../lib/copy.js";
import { packageRoot } from "../lib/paths.js";

const LINKS = [
	{ url: "/", title: "Home" },
	{ url: "/schedule/", title: "Schedule" },
	{ url: "/slides/", title: "Slides" },
	{ url: "/demo/", title: "Demos" },
	{ url: "/glossary/", title: "Glossary" },
];

/** The pages of the site menu: Home, then `count - 1` more. The masthead labels Home as Syllabus. */
const pages = (count) => LINKS.slice(0, count);

/** Render `<masthead>` with course data and optional attributes, as the base layout would. */
async function render(course = {}, attrs = "", { count = 2, instructor, schedule = {} } = {}) {
	const page = new WebC();
	const site = path.join(packageRoot, "components", "site");
	page.defineComponents([path.join(site, "masthead.webc"), path.join(site, "nav-links.webc"), path.join(packageRoot, "components", "ui", "eyebrow.webc")]);
	page.setHelper("eleventyNavigation", () => pages(count));
	page.setContent(`<masthead ${attrs}></masthead>`);
	const data = { site: { institution: "Example College" }, term: { label: "Fall 2026" }, course: { code: "CS101", name: "Intro", ...course }, schedule, instructor, page: { url: "/" }, collections: { all: [] }, copy: resolveCopy() };
	return (await page.compile({ data })).html;
}

/** The opening tag of the hero menu. */
const menu = (html) => html.match(/<nav[^>]*data-context="hero"[^>]*>/)[0];

test("the menu is one column with 3 links or fewer, and two with more", async () => {
	expect(menu(await render({}, "", { count: 2 })), "2 links").not.toMatch(/two-column/);
	expect(menu(await render({}, "", { count: 3 })), "3 links").not.toMatch(/two-column/);
	expect(menu(await render({}, "", { count: 4 })), "4 links").toMatch(/two-column/);
	expect(menu(await render({}, "", { count: 5 })), "5 links").toMatch(/two-column/);
	expect(menu(await render({}, "", { count: 4 })), "still the column variant").toMatch(/\bcolumn\b/);
});

test("the instructor's contact link counts toward the 3", async () => {
	expect(menu(await render({}, "", { count: 3 }))).not.toMatch(/two-column/);
	expect(menu(await render({}, "", { count: 3, instructor: { contact: "/contact/" } }))).toMatch(/two-column/);
});

test("navColumns auto is the same as nothing", async () => {
	expect(menu(await render({ navColumns: "auto" }, "", { count: 3 }))).not.toMatch(/two-column/);
	expect(menu(await render({ navColumns: "auto" }, "", { count: 4 }))).toMatch(/two-column/);
	expect(menu(await render({}, '@nav-columns="auto"', { count: 4 }))).toMatch(/two-column/);
});

test("navColumns 1 and 2 fix the layout however many links there are", async () => {
	expect(menu(await render({ navColumns: 1 }, "", { count: 5 }))).not.toMatch(/two-column/);
	expect(menu(await render({ navColumns: 2 }, "", { count: 1 }))).toMatch(/two-column/);
});

test("the tag's nav-columns wins over the data, in either direction", async () => {
	expect(menu(await render({ navColumns: 2 }, '@nav-columns="1"', { count: 1 }))).not.toMatch(/two-column/);
	expect(menu(await render({ navColumns: 1 }, '@nav-columns="2"', { count: 1 }))).toMatch(/two-column/);
	expect(menu(await render({}, '@nav-columns="1"', { count: 5 }))).not.toMatch(/two-column/);
});

test("both layouts list every link", async () => {
	for (const count of [1, 5]) {
		const html = await render({}, "", { count });
		for (const { title } of pages(count).slice(1)) expect(html).toMatch(new RegExp(`>${title}</a>`));
		expect(html).toMatch(/>Syllabus<\/a>/);
		expect(html, "the home page is labeled Syllabus").not.toMatch(/>Home<\/a>/);
		expect(html, "no separate Syllabus link").not.toMatch(/#syllabus/);
	}
});

test("a booking link shows in the header and takes Contact out of the menu", async () => {
	const instructor = { contact: "/contact/", booking: { url: "https://calendar.example.edu/sam", label: "Book a time" } };
	const html = await render({}, "", { count: 2, instructor });
	expect(html).toMatch(/<p class="booking[^"]*"[^>]*>\s*<a href="https:\/\/calendar\.example\.edu\/sam">Book a time<\/a>/);
	expect(html).not.toMatch(/>Contact<\/a>/);
	expect(menu(html), "Contact no longer counts toward the 3").not.toMatch(/two-column/);
	const fallback = await render({}, "", { count: 2, instructor: { booking: { url: "https://calendar.example.edu/sam" } } });
	expect(fallback, "the copy key labels it when the data has no label").toMatch(/>Book an appointment<\/a>/);
});

test("without a booking link the header has none, and the menu keeps Contact", async () => {
	const html = await render({}, "", { count: 2, instructor: { contact: "/contact/" } });
	expect(html).not.toMatch(/class="booking/);
	expect(html).toMatch(/>Contact<\/a>/);
});

test("a page with children is a group: its link, then theirs in a nested list", async () => {
	const page = new WebC();
	const site = path.join(packageRoot, "components", "site");
	page.defineComponents([path.join(site, "masthead.webc"), path.join(site, "nav-links.webc"), path.join(packageRoot, "components", "ui", "eyebrow.webc")]);
	const study = { url: "/study/", title: "Study tools", children: [{ url: "/practice/", title: "Practice" }, { url: "/glossary/", title: "Glossary" }, { url: "/hidden/", title: "Hidden", menu: false }] };
	page.setHelper("eleventyNavigation", () => [{ url: "/", title: "Home" }, study]);
	page.setContent("<masthead></masthead>");
	const data = { site: { institution: "Example College" }, term: { label: "Fall 2026" }, course: { code: "CS101", name: "Intro" }, schedule: {}, page: { url: "/glossary/" }, collections: { all: [] }, copy: resolveCopy() };
	const html = (await page.compile({ data })).html;
	expect(html).toMatch(/<li class="group">\s*<a href="\/study\/" class="eyebrow">Study tools<\/a>\s*<ul role="list">/);
	expect(html, "a child marks the current page").toMatch(/<a href="\/glossary\/" aria-current="page">Glossary<\/a>/);
	expect(html, "a child with menu: false stays out").not.toMatch(/>Hidden<\/a>/);
	expect(menu(html), "Home, Syllabus, the group and its two children make five links").toMatch(/two-column/);
});

test("the meeting line names the classroom from meetings.room, never the instructor's office", async () => {
	const meetings = { days: ["Monday", "Wednesday", "Friday"], time: "9:00AM–9:50AM" };
	const line = (html) => html.match(/<p class="meta separators"[^]*?<\/p>/)[0];
	const withRoom = line(await render({}, "", { schedule: { meetings: { ...meetings, room: "SMB 262" } }, instructor: { office: "SMB 251" } }));
	expect(withRoom).toMatch(/SMB 262/);
	expect(withRoom, "the office is not where class meets").not.toMatch(/SMB 251/);
	const noRoom = line(await render({}, "", { schedule: { meetings }, instructor: { office: "SMB 251" } }));
	expect(noRoom, "no room, no location").not.toMatch(/SMB 251/);
	expect(noRoom).toMatch(/9:00AM–9:50AM/);
});

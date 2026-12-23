import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";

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
	assert.doesNotMatch(menu(await render({}, "", { count: 2 })), /two-column/, "2 links");
	assert.doesNotMatch(menu(await render({}, "", { count: 3 })), /two-column/, "3 links");
	assert.match(menu(await render({}, "", { count: 4 })), /two-column/, "4 links");
	assert.match(menu(await render({}, "", { count: 5 })), /two-column/, "5 links");
	assert.match(menu(await render({}, "", { count: 4 })), /\bcolumn\b/, "still the column variant");
});

test("the instructor's contact link counts toward the 3", async () => {
	assert.doesNotMatch(menu(await render({}, "", { count: 3 })), /two-column/);
	assert.match(menu(await render({}, "", { count: 3, instructor: { contact: "/contact/" } })), /two-column/);
});

test("navColumns auto is the same as nothing", async () => {
	assert.doesNotMatch(menu(await render({ navColumns: "auto" }, "", { count: 3 })), /two-column/);
	assert.match(menu(await render({ navColumns: "auto" }, "", { count: 4 })), /two-column/);
	assert.match(menu(await render({}, '@nav-columns="auto"', { count: 4 })), /two-column/);
});

test("navColumns 1 and 2 fix the layout however many links there are", async () => {
	assert.doesNotMatch(menu(await render({ navColumns: 1 }, "", { count: 5 })), /two-column/);
	assert.match(menu(await render({ navColumns: 2 }, "", { count: 1 })), /two-column/);
});

test("the tag's nav-columns wins over the data, in either direction", async () => {
	assert.doesNotMatch(menu(await render({ navColumns: 2 }, '@nav-columns="1"', { count: 1 })), /two-column/);
	assert.match(menu(await render({ navColumns: 1 }, '@nav-columns="2"', { count: 1 })), /two-column/);
	assert.doesNotMatch(menu(await render({}, '@nav-columns="1"', { count: 5 })), /two-column/);
});

test("both layouts list every link", async () => {
	for (const count of [1, 5]) {
		const html = await render({}, "", { count });
		for (const { title } of pages(count).slice(1)) assert.match(html, new RegExp(`>${title}</a>`));
		assert.match(html, />Syllabus<\/a>/);
		assert.doesNotMatch(html, />Home<\/a>/, "the home page is labeled Syllabus");
		assert.doesNotMatch(html, /#syllabus/, "no separate Syllabus link");
	}
});

test("a booking link shows in the header and takes Contact out of the menu", async () => {
	const instructor = { contact: "/contact/", booking: { url: "https://calendar.example.edu/sam", label: "Book a time" } };
	const html = await render({}, "", { count: 2, instructor });
	assert.match(html, /<p class="booking[^"]*"[^>]*>\s*<a href="https:\/\/calendar\.example\.edu\/sam">Book a time<\/a>/);
	assert.doesNotMatch(html, />Contact<\/a>/);
	assert.doesNotMatch(menu(html), /two-column/, "Contact no longer counts toward the 3");
	const fallback = await render({}, "", { count: 2, instructor: { booking: { url: "https://calendar.example.edu/sam" } } });
	assert.match(fallback, />Book an appointment<\/a>/, "the copy key labels it when the data has no label");
});

test("without a booking link the header has none, and the menu keeps Contact", async () => {
	const html = await render({}, "", { count: 2, instructor: { contact: "/contact/" } });
	assert.doesNotMatch(html, /class="booking/);
	assert.match(html, />Contact<\/a>/);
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
	assert.match(html, /<li class="group">\s*<a href="\/study\/" class="eyebrow">Study tools<\/a>\s*<ul role="list">/);
	assert.match(html, /<a href="\/glossary\/" aria-current="page">Glossary<\/a>/, "a child marks the current page");
	assert.doesNotMatch(html, />Hidden<\/a>/, "a child with menu: false stays out");
	assert.match(menu(html), /two-column/, "Home, Syllabus, the group and its two children make five links");
});

test("the meeting line names the classroom from meetings.room, never the instructor's office", async () => {
	const meetings = { days: ["Monday", "Wednesday", "Friday"], time: "9:00AM–9:50AM" };
	const line = (html) => html.match(/<p class="meta separators"[^]*?<\/p>/)[0];
	const withRoom = line(await render({}, "", { schedule: { meetings: { ...meetings, room: "SMB 262" } }, instructor: { office: "SMB 251" } }));
	assert.match(withRoom, /SMB 262/);
	assert.doesNotMatch(withRoom, /SMB 251/, "the office is not where class meets");
	const noRoom = line(await render({}, "", { schedule: { meetings }, instructor: { office: "SMB 251" } }));
	assert.doesNotMatch(noRoom, /SMB 251/, "no room, no location");
	assert.match(noRoom, /9:00AM–9:50AM/);
});

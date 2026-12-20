/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { beforeAll, expect, test } from "vitest";

import Eleventy from "@11ty/eleventy";

import { TOKENS } from "../lib/theme.js";
import { buildCatalog, NO_STORY } from "../preview/lib/catalog.js";

/** @type {Record<string, string>} output url -> HTML */
let pages = {};
let catalog;

beforeAll(async () => {
	catalog = await buildCatalog();
	const eleventy = new Eleventy("preview/content", "preview/_site", { configPath: "preview/eleventy.config.js", quietMode: true });
	pages = Object.fromEntries((await eleventy.toJSON()).map((page) => [page.url, page.content]));
});

test("every component has a page, and an example unless it renders only inside another", () => {
	expect(catalog.components.length > 40, "the catalog found the components").toBeTruthy();
	for (const component of catalog.components) {
		expect(component.url in pages, `${component.url} was not built`).toBeTruthy();
		expect(component.hasStory || NO_STORY.has(component.tag), `${component.tag} needs an example: add preview/stories/${component.group}/${component.tag}.stories.js`).toBeTruthy();
	}
});

test("every story has a frame that rendered with no leftover error", () => {
	for (const frame of catalog.frames) {
		expect(frame.url in pages, `${frame.url} was not built`).toBeTruthy();
		expect(!/\[object Object\]|undefined/.test(pages[frame.url].replace(/<(script|style)[\s\S]*?<\/\1>/g, "")), `${frame.url} shows an unfilled value`).toBeTruthy();
	}
});

test("a component page lists its props, slots and examples", () => {
	const html = pages["/components/ui/assigned-list/"];
	for (const text of ["&lt;assigned-list&gt;", "label", "items", "dueOn", "data-canvas"]) expect(html.includes(text), `the assigned-list page is missing "${text}"`).toBeTruthy();
});

test("the theme page lists every color token", () => {
	const html = pages["/theme/"];
	for (const { key } of TOKENS) expect(html.includes(`--color-${key}`), `--color-${key} is missing from the theme page`).toBeTruthy();
});

test("no story names an argument its component does not declare", () => {
	// buildCatalog throws on an arg with no argType; reaching here means every arg matched.
	expect(catalog.frames.length >= catalog.components.length).toBeTruthy();
});

test("every page has a readable tab title", () => {
	for (const [url, html] of Object.entries(pages)) {
		const title = typeof html === "string" ? html.match(/<title>([^<]*)<\/title>/)?.[1] : undefined;
		if (title === undefined) continue;
		expect(title.trim() && !/function|=>|\[object/.test(title), `${url} has the title "${title}"`).toBeTruthy();
	}
});

test("built under a path prefix, every link and asset stays under it", async () => {
	const prefix = "/course-kit/preview/12/";
	process.env.PATH_PREFIX = prefix;
	try {
		const eleventy = new Eleventy("preview/content", "preview/_site", { configPath: "preview/eleventy.config.js", quietMode: true });
		const built = await eleventy.toJSON();
		expect(built.length > catalog.components.length, "the preview built").toBeTruthy();
		for (const page of built.filter((entry) => typeof entry.url === "string" && entry.url.endsWith("/") && typeof entry.content === "string")) {
			const html = page.content.replace(/<(script|style|pre|code)[\s\S]*?<\/\1>/g, "");
			for (const [, url] of html.matchAll(/\s(?:href|src)="(\/[^"]*)"/g)) {
				if (url.startsWith("//")) continue;
				expect(url.startsWith(prefix), `${page.url} links to ${url}, outside ${prefix}`).toBeTruthy();
			}
		}
	} finally {
		delete process.env.PATH_PREFIX;
	}
});

test("a story's wrap and note frame it; the Today link story has a target, and its twin has none", () => {
	const html = (url) => pages[url].replace(/<(script|style)[\s\S]*?<\/\1>/g, "");
	const withTarget = catalog.frames.find((frame) => frame.title === "today-link: Default");
	const without = catalog.frames.find((frame) => frame.title === "today-link: No target");
	expect(html(withTarget.url)).toMatch(/id="today"/);
	expect(html(without.url)).not.toMatch(/id="today"/);
	for (const frame of [withTarget, without]) expect(html(frame.url), `${frame.url} says what it shows`).toMatch(/class="story-note"/);
});

/** The `<main>` of a built page. */
const mainOf = (html) => /<main[\s\S]*<\/main>/.exec(html)?.[0] ?? "";

test("no page repeats the masthead's term and course code in an eyebrow above its heading", () => {
	for (const url of ["/examples/glossary/", "/examples/schedule/", "/examples/practice/", "/lessons/", "/lessons/week-1/day-1/", "/examples/document/", "/examples/practice-index/"]) {
		const main = mainOf(pages[url]);
		expect(main, `${url} has a main`).toBeTruthy();
		const eyebrows = [...main.matchAll(/<eyebrow[\s\S]*?<\/eyebrow>/g)].map((match) => match[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
		for (const text of eyebrows) expect(!/Fall 2026|CS101/.test(text), `${url} has the eyebrow "${text}"`).toBeTruthy();
	}
});

test("every page still names the course and the term in its footer, which prints when the masthead does not", () => {
	for (const url of ["/examples/glossary/", "/examples/schedule/", "/examples/practice/", "/lessons/"]) {
		const footer = /<footer>[\s\S]*?<\/footer>/.exec(pages[url])?.[0] ?? "";
		expect(footer, url).toMatch(/CS101/);
		expect(footer, url).toMatch(/Fall 2026/);
	}
});

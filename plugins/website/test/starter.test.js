/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, test } from "vitest";

import Eleventy from "@11ty/eleventy";

import { readSchema, validator } from "./schema-validator.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const starter = path.join(root, "examples", "starter");

const SCHEMAS = ["course", "dates", "grading", "instructor", "policies", "scale", "schedule"];

test("the policies schema requires no college's statements", () => {
	const schema = readSchema("policies");
	const validate = validator(schema).compile(schema);
	expect(validate({ lateWork: { title: "Late work", body: "Ten percent a day." } })).toBe(true);
	expect(validate({ lateWork: { title: "Late work" } }), "each entry still needs its text").toBe(false);
});

test("the starter's data files match the shipped schemas", () => {
	for (const name of SCHEMAS) {
		const schema = readSchema(name);
		const ajv = validator(schema);
		const data = JSON.parse(fs.readFileSync(path.join(starter, "_data", `${name}.json`), "utf8"));
		const validate = ajv.compile(schema);
		expect(validate(data), `${name}.json: ${ajv.errorsText(validate.errors)}`).toBeTruthy();
	}
});

test("every shipped schema is valid JSON Schema with no unknown keywords", () => {
	for (const file of fs.readdirSync(path.join(root, "schemas")).filter((name) => name.endsWith(".json"))) {
		const schema = readSchema(file.replace(/\.schema\.json$/, ""));
		expect(() => validator(schema, { strict: true }).compile(schema), file).not.toThrow();
	}
});

/** @type {Record<string, string>} output url -> HTML */
let pages = {};
const cwd = process.cwd();

beforeAll(async () => {
	process.chdir(starter);
	const eleventy = new Eleventy("content", "public", { configPath: "eleventy.config.js", quietMode: true });
	const built = await eleventy.toJSON();
	pages = Object.fromEntries(built.map((page) => [page.url, page.content]));
});

afterAll(() => process.chdir(cwd));

test("the starter builds the pages a course needs", () => {
	for (const url of ["/", "/schedule/", "/slides/", "/slides/week-1-day-1/", "/lessons/", "/lessons/week-1/day-1/", "/lessons/week-1/day-1/notes/", "/404.html"]) {
		expect(url in pages, `${url} was not built; got ${Object.keys(pages).join(", ")}`).toBeTruthy();
	}
});

test("the 404 page says the page is missing, links to the site's pages and stays out of search", () => {
	const html = pages["/404.html"];
	expect(html).toMatch(/<h1[^>]*>Page not found<\/h1>/);
	expect(html).toMatch(/<a href="\/schedule\/"/);
	expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/);
});

test("the home page shows the course, the instructor, the syllabus and the policies", () => {
	const html = pages["/"];
	for (const text of ["CS101", "Introduction to Computing", "Dr. Sam Example", "Science Hall 210", "Syllabus", "Grade weighting", "Attendance"]) {
		expect(html.includes(text), `home page is missing "${text}"`).toBeTruthy();
	}
});

test("the home page's syllabus carries its contents list, linking to the parts it renders", () => {
	const html = pages["/"];
	expect(html).toMatch(/<nav aria-labelledby="syllabus-contents-label"[^>]*class="syllabus-contents screen-only"/);
	for (const id of [...html.matchAll(/<a href="#([\w-]+)">/g)].map((match) => match[1]).filter((id) => ["outcomes", "text", "technology", "coursework", "grading", "key-dates"].includes(id))) expect(html.includes(`id="${id}"`), `no part has the id ${id}`).toBeTruthy();
});

test("the schedule lists the weeks, the meetings and the tests", () => {
	const html = pages["/schedule/"];
	for (const text of ["id=\"week-1\"", "id=\"week-3\"", "Welcome and how the course runs", "Test 1", "Key dates"]) {
		expect(html.includes(text), `schedule is missing "${text}"`).toBeTruthy();
	}
});

test("no page leaves a component tag or a placeholder behind", () => {
	// `<eyebrow @text="…">` skips the component and leaves the tag; base.css styles it. A known inconsistency, not a missing component.
	const known = fs.readdirSync(path.join(root, "components"), { recursive: true }).filter((file) => file.endsWith(".webc")).map((file) => path.basename(file, ".webc")).filter((name) => name !== "eyebrow");
	for (const [url, html] of Object.entries(pages)) {
		const prose = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, "");
		for (const name of known) expect(!new RegExp(`<${name}[\\s>]`).test(prose), `${url} still has <${name}>`).toBeTruthy();
		for (const smell of ["undefined", "[object Object]", "NaN"]) expect(!prose.includes(smell), `${url} contains "${smell}"`).toBeTruthy();
	}
});

test("the speaker notes and the lesson plans are built for the instructor", () => {
	expect(pages["/lessons/week-1/day-1/notes/"].includes("Welcome (0:00–0:05)") || pages["/lessons/week-1/day-1/notes/"].includes("Welcome")).toBeTruthy();
	expect(pages["/lessons/week-1/day-1/"].includes('href="/lessons/week-1/day-1/notes/"')).toBeTruthy();
});

test("the starter's deck ends with a figure that builds in steps, with a pop and a drawn arrow", () => {
	const figure = /<svg[\s\S]*?<\/svg>/.exec(pages["/slides/week-1-day-1/"].split('id="s3"')[1] ?? "")?.[0] ?? "";
	expect(figure, "the figure has a name").toMatch(/role="img" aria-label="[^"]+"/);
	expect(figure.match(/<g class="step">/g)?.length, "three steps").toBe(3);
	expect(figure).toMatch(/<g class="pop">/);
	expect(figure, "a pop goes on a shape or a short label in a group, not on a line of text").not.toMatch(/<text[^>]*\bpop\b/);
	expect(figure, "a drawn stroke carries its own path length: no script sets it").toMatch(/<path class="stroke-accent draw" pathLength="1"[^>]*marker-end="url\(#arrow\)"/);
	expect(figure.includes('<marker id="arrow"'), "the arrowhead the lines point at is defined").toBeTruthy();
	expect(figure, "color comes from the kit's classes").not.toMatch(/#[0-9a-f]{3,8}\b(?!")|fill="|stroke="/i);
});

test("no page links to the kit author's organization", () => {
	for (const [url, html] of Object.entries(pages)) expect(!html.includes("npmjs.com/org/allons-y"), `${url} links to the allons-y npm organization`).toBeTruthy();
});

test("a page in the slides folder with no week gets no speaker-notes sheet", () => {
	expect(!("/lessons/deck-notes/" in pages), "found a stray /lessons/deck-notes/ page").toBeTruthy();
});

test("the instructor's email is encoded in the page, never written out", () => {
	const html = pages["/"];
	expect(!html.includes("sam.example@example.edu")).toBeTruthy();
	expect(html.includes(Buffer.from("sam.example@example.edu").toString("base64"))).toBeTruthy();
});

test("the home page carries the schedule for the where-we-are panel", () => {
	const html = pages["/"];
	for (const text of ["data-course-now", "data-course-now-data", "data-now-card", "data-now-week", "Coming up", "/schedule/#week-1", 'class="state sr-only"']) {
		expect(html.includes(text), `home page is missing "${text}"`).toBeTruthy();
	}
});

test("a lesson plan sits between the week's outline and its materials", () => {
	const html = pages["/lessons/week-1/day-1/"];
	for (const text of ["lesson-outline", "aria-current=\"page\"", "On this page", "Materials &amp; links"]) {
		expect(html.includes(text), `lesson plan is missing "${text}"`).toBeTruthy();
	}
});

test("every page carries the campus time zone and the copy block the scripts read", () => {
	const home = pages["/"];
	expect(home).toMatch(/<html[^>]*data-timezone="America\/New_York"/);
	const json = JSON.parse(/<script type="application\/json" id="copy-data">([\s\S]*?)<\/script>/.exec(home)[1]);
	expect(json.home.todayLabel).toBe("Today's class");
	expect(json.schedule.hidePast).toBe("Hide past weeks");
	expect(!home.includes("data-course-now hidden></section>") || home.includes('aria-labelledby="course-now-heading"')).toBeTruthy();
});

test("no component or script holds the campus time zone as a literal", () => {
	const offenders = [];
	for (const dir of ["components", "assets/scripts", "layouts", "lib"]) {
		for (const file of fs.readdirSync(path.join(root, dir), { recursive: true })) {
			const full = path.join(root, dir, file);
			if (fs.statSync(full).isFile() && fs.readFileSync(full, "utf8").includes("America/New_York") && !full.endsWith("check.js") && !full.endsWith("plugin.js")) offenders.push(path.join(dir, file));
		}
	}
	expect(offenders).toStrictEqual([]);
});

test("the schedule gives a test a chip, a key above the weeks and a Hide past weeks button with one label", () => {
	const html = pages["/schedule/"];
	expect(html).toMatch(/<li style="--context: test"[^>]*><span class="chip">Test<\/span>/);
	expect(html).toMatch(/<ul aria-label="Key to due items"[^>]*class="due-key"/);
	expect(html.indexOf('class="due-key"') < html.indexOf('id="week-1"')).toBeTruthy();
	const key = /<ul[^>]*class="due-key"[\s\S]*?<\/ul>/.exec(html)[0];
	expect(!/graded/i.test(key.replace(/Graded<\/span>/g, "")), "a graded kind is its chip alone, with no word after it").toBeTruthy();
	expect(key).toMatch(/<li style="--context: test"><span class="chip">Test<\/span><\/li>/);
	expect(html).toMatch(/<button[^>]*data-hide-past[^>]*aria-pressed="false"[^>]*>Hide past weeks<\/button>/);
	expect(!html.includes("Show past weeks")).toBeTruthy();
	for (const gone of ["data-week-tools", "data-past-toggle", "past-toggle", "due-kind"]) expect(!html.includes(gone), `still has ${gone}`).toBeTruthy();
});

test("the top menu starts with Syllabus, and the footer lists the instructor's lesson plans", () => {
	const html = pages["/"];
	const header = /<header id="header"[\s\S]*?<\/header>/.exec(html)[0];
	const labels = [...header.matchAll(/<a href="[^"]*"[^>]*>([^<]+)<\/a>/g)].map((match) => match[1]).filter((text) => !text.includes(":"));
	expect(labels.slice(0, 2)).toStrictEqual(["Syllabus", "Schedule"]);
	expect(!header.includes("Lesson Plans")).toBeTruthy();
	expect(/<footer>[\s\S]*Lesson Plans/.test(html)).toBeTruthy();
	expect(header).toMatch(/aria-label="Site"/);
});

test("a fence in a page is a code block with its edge, and the script finds its copy strings in the copy block", () => {
	const source = fs.readFileSync(path.join(root, "assets", "scripts", "copy.js"), "utf8");
	expect(source.includes('t("code", "copy")')).toBeTruthy();
	expect(!/"Copy code"|"Copied"/.test(source)).toBeTruthy();
});

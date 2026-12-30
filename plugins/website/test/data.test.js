/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "vitest";

import { buildGlossary, buildLessons, resolveAudience, resolvePdf, resolveSite, resolveTerm } from "../lib/data/index.js";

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

test("buildGlossary turns vocab and api slides into tagged terms", () => {
	const slidesDir = fs.mkdtempSync(path.join(os.tmpdir(), "glossary-"));
	const deck = [
		"---", "title: Week 1", "---", "",
		">>> slide vocab", "::: eyebrow", "- Vocabulary · Basics", ":::", "# variable", "", "A name for a value.", "", "::: tags", "topic: types", ":::", ">>>", "",
	].join("\n");
	fs.writeFileSync(path.join(slidesDir, "week-1-day-2.md"), deck);
	const term = resolveTerm({ course, dates });
	const lessons = buildLessons({ course, dates, schedule, term });
	const glossary = buildGlossary({ lessons, schedule, course, slidesDir });
	expect(glossary.terms.length).toBe(1);
	expect(glossary.terms[0].plain).toBe("variable");
	expect(glossary.terms[0].group).toBe("Basics");
	expect(glossary.terms[0].tags.topic.map((tag) => tag.label)).toStrictEqual(["types"]);
	expect(glossary.terms[0].tags.test[0].label).toBe("Test 1");
	expect(glossary.az[0].label).toBe("V");
	expect(buildGlossary({ lessons, schedule, course, slidesDir: path.join(slidesDir, "missing") })).toBe(null);
});

test("resolveSite derives the address and metadata", () => {
	const env = { CONTEXT: "production", URL: "https://cs101.example.edu/", GITHUB_REPOSITORY: "o/r" };
	const site = resolveSite({ course, pkg: { author: "Ada Lovelace <ada@example.edu> (https://example.edu)" }, institution: { name: "Example College" }, env });
	expect(site.url).toBe("https://cs101.example.edu");
	expect(site.hostname).toBe("https://cs101.example.edu");
	expect(site.preview).toBe(false);
	expect(site.author).toBe("Ada Lovelace");
	expect(site.description).toBe("Course content for Example College.");
	expect(site.keywords).toBe("Example College, CS101, Intro, syllabus, course schedule, class resources");
	expect(resolveSite({ course, site: { keywords: "custom" }, env }).keywords).toBe("custom");
	expect(resolveSite({ course, institution: { timezone: "America/Chicago" }, env }).timezone).toBe("America/Chicago");
	expect(resolveSite({ course, env }).timezone).toBe("UTC");
});

test("resolveSite falls back to the CI repo for the address", () => {
	const site = resolveSite({ course, env: { GITHUB_REPOSITORY: "Owner/repo" } });
	expect(site.hostname).toBe("https://owner.github.io/repo");
	expect(site.url).toBe("");
	expect(site.preview).toBe(true);
});

test("audience and PDF follow the build environment", () => {
	expect(resolveAudience({}).value).toBe("instructor");
	expect(resolveAudience({ ELEVENTY_ENV: "production" }).student).toBe(true);
	expect(resolveAudience({ ELEVENTY_ENV: "production", AUDIENCE: "instructor" }).instructor).toBe(true);
	expect(resolvePdf({}).available).toBe(false);
	expect(resolvePdf({ BUILD_PDF: "1" }).available).toBe(true);
	expect(resolvePdf({ ELEVENTY_ENV: "production" }).available).toBe(true);
});

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { expect, test } from "vitest";

import { NO_TIMEZONE } from "@allons-y/course-kit/data";

import { checkOptions, courseWarnings, optionWarnings } from "../lib/check.js";

test("checkOptions accepts the options the README lists", () => {
	expect(() =>
		checkOptions({
			inputDir: "content",
			institution: { name: "Example College", timezone: "America/New_York", lms: "Canvas" },
			site: { language: "en-US" },
			demos: { runtime: "codepen" },
			components: ["components/*.webc"],
		})).not.toThrow();
	expect(() => checkOptions()).not.toThrow();
	expect(() => checkOptions({ pdf: false })).not.toThrow();
});

test("checkOptions names a misspelled option and suggests the right one", () => {
	expect(() => checkOptions({ demo: {} })).toThrow(/unknown option `demo`\. Did you mean `demos`\?/);
	expect(() => checkOptions({ institution: { nmae: "X" } })).toThrow(/unknown option `institution\.nmae`\. Did you mean `name`\?/);
	expect(() => checkOptions({ banana: 1 })).toThrow(/unknown option `banana`\. The options are: root, inputDir/);
});

test("checkOptions rejects a runtime, a time zone and a shape that would be ignored", () => {
	expect(() => checkOptions({ demos: { runtime: "python" } })).toThrow(/must be one of "none", "codepen", "pyscript"/);
	expect(() => checkOptions({ institution: { timezone: "Mars/Olympus" } })).toThrow(/not a time zone name/);
	expect(() => checkOptions({ institution: "Example College" })).toThrow(/`institution` must be an object/);
	expect(() => checkOptions({ components: "components/*.webc" })).toThrow(/list of file patterns/);
	expect(() => checkOptions("content")).toThrow(/options must be an object/);
});

test("courseWarnings catches weights and project points that do not add up", () => {
	const grading = { homework: { weight: "40%" }, tests: { weight: "50%" } };
	expect(courseWarnings({ grading })).toStrictEqual(["grading.json: the weights add up to 90%, not 100%."]);
	expect(courseWarnings({ grading: { $schema: "x", a: { weight: "60%" }, b: { weight: "40%" } } })).toStrictEqual([]);
	expect(courseWarnings({ project: { scale: 100, components: [{ points: 40 }, { points: 50 }] } })[0]).toMatch(/add up to 90 points, but the project's scale is 100/);
	expect(courseWarnings({})).toStrictEqual([]);
});

test("optionWarnings warns when institution.timezone is unset", () => {
	expect(optionWarnings({ institution: { timezone: "America/New_York" } })).toStrictEqual([]);
	expect(optionWarnings({ institution: { name: "Example College" } })).toStrictEqual([NO_TIMEZONE]);
	expect(optionWarnings()).toStrictEqual([NO_TIMEZONE]);
});

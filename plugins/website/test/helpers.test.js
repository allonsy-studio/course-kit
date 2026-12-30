/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "vitest";

import { assetPath, componentFiles, registerAssets, registerGlue } from "../index.js";

/**
 * @returns {string} a fresh temp directory
 */
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "course-kit-"));

/**
 * @returns {{ templates: Record<string, unknown[]>, copies: Record<string, string>[], directoryAssignments: Record<string, string>, addTemplate: Function, addPassthroughCopy: Function }} a stand-in Eleventy config that records registrations
 */
const fakeConfig = () => {
	const config = {
		templates: {},
		copies: [],
		directoryAssignments: { fonts: "fonts" },
		addTemplate: (virtualPath, content, data) => (config.templates[virtualPath] = [content, data]),
		addPassthroughCopy: (map) => config.copies.push(map),
	};
	return config;
};

test("componentFiles lists package components when the course has none", () => {
	const files = componentFiles(path.join(tmp(), "none"));
	expect(files.length > 30).toBeTruthy();
	expect(files.every((file) => file.endsWith(".webc"))).toBeTruthy();
});

test("componentFiles drops a package component the course defines, and keeps the course's", () => {
	const dir = tmp();
	fs.writeFileSync(path.join(dir, "eyebrow.webc"), "<p></p>");
	const files = componentFiles(dir);
	const names = files.map((file) => path.basename(file, ".webc"));
	expect(names.filter((name) => name === "eyebrow").length).toBe(1);
	expect(files.includes(path.join(dir, "eyebrow.webc"))).toBeTruthy();
});

test("assetPath prefers the course copy, falls back to the package, else null", () => {
	const input = tmp();
	fs.mkdirSync(path.join(input, "styles"));
	fs.writeFileSync(path.join(input, "styles", "base.css"), "/* course */");
	expect(assetPath("styles/base.css", input)).toBe(path.join(input, "styles", "base.css"));
	expect(assetPath("styles/deck.css", input)).toMatch(/assets[\\/]styles[\\/]deck\.css$/);
	expect(assetPath("styles/missing.css", input)).toBe(null);
});

test("registerAssets skips excluded and course-owned files", () => {
	const input = tmp();
	fs.mkdirSync(path.join(input, "scripts"));
	fs.writeFileSync(path.join(input, "scripts", "email.js"), "");
	const config = fakeConfig();
	registerAssets(config, { inputDir: input, exclude: ["styles/semantics.css"] });
	expect("styles/base.css" in config.templates).toBeTruthy();
	expect(!("styles/semantics.css" in config.templates)).toBeTruthy();
	expect(!("scripts/email.js" in config.templates)).toBeTruthy();
	expect("scripts/deck.js" in config.templates).toBeTruthy();
	expect(Object.keys(config.copies[0]).length).toBe(3);
});

test("registerGlue registers a page, and skips one the course defines", async () => {
	const input = tmp();
	const pages = { "lesson-day": "lessons/lesson-day.webc" };
	const config = fakeConfig();
	await registerGlue(config, { inputDir: input, pages });
	expect("lessons/lesson-day.webc" in config.templates).toBeTruthy();
	expect(config.templates["lessons/lesson-day.webc"][1].instructorOnly).toBe(true);

	fs.mkdirSync(path.join(input, "lessons"));
	fs.writeFileSync(path.join(input, "lessons", "lesson-day.webc"), "");
	const skipped = fakeConfig();
	await registerGlue(skipped, { inputDir: input, pages });
	expect(skipped.templates).toStrictEqual({});
});

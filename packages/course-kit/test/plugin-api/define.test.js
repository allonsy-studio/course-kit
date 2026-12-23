/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { describe, expect, it } from "vitest";
import { checkDefinition, checkManifest, definePlugin } from "../../lib/plugin-api/index.js";

describe("plugin manifests", () => {
	it("accepts a complete courseKit field", () => {
		expect(checkManifest({ id: "grading", apiVersion: 1, title: "Grading", entry: "./plugin.js" })).toEqual([]);
	});

	it("names each problem", () => {
		expect(checkManifest(undefined)).toEqual(['has no "courseKit" field, so it is not a course-kit plugin']);
		expect(checkManifest({ id: "Grading", apiVersion: "1" })).toHaveLength(4);
	});
});

describe("plugin definitions", () => {
	it("returns the definition unchanged", () => {
		const definition = { settings: {} };
		expect(definePlugin(definition)).toBe(definition);
	});

	it("accepts an empty plugin and a full one", () => {
		expect(checkDefinition({})).toEqual([]);
		expect(
			checkDefinition({
				settings: { lateDays: { type: "integer", default: 2, title: "Late days" } },
				schemas: { rubric: { type: "object" } },
				commands: [{ name: "export", title: "Export", run() {} }],
				pages: [{ path: "queue/row", title: "Row first", entry: "./row.js" }],
				components: ["./components/*.webc"],
				migrations: "./migrations",
				skills: "./skills",
				lms: { platform: "canvas", name: "Canvas", readRoster() {} },
			}),
		).toEqual([]);
	});

	it("rejects a definition that is not an object", () => {
		expect(checkDefinition(null)).toEqual(["does not export a plugin definition as its default export"]);
	});

	it("names bad settings, duplicates and missing functions", () => {
		const problems = checkDefinition({
			settings: { "late-days": { default: 1, title: "Late" }, untitled: { default: 1 }, noDefault: { title: "x" } },
			commands: [
				{ name: "go", title: "Go", run() {} },
				{ name: "go", title: "Again", run() {} },
				{ name: "stop", title: "Stop" },
			],
			pages: [{ path: "/queue", title: "Queue", entry: "./q.js" }],
			components: "./x.webc",
			skills: 3,
			lms: { platform: "Canvas", name: "", readRoster: "no" },
		});
		expect(problems).toEqual([
			'setting "late-days" must be camelCase letters and digits',
			'setting "untitled" needs a "title"',
			'setting "noDefault" needs a "default"',
			'has two commands named "go"',
			'command "stop" needs a run function',
			'every page needs a lowercase path such as "queue" or "queue/row"',
			'"components" must be a list',
			'"skills" must be a folder in the package',
			'"lms.platform" must be a lowercase name such as "canvas"',
			'"lms.name" is missing',
			'"lms.readRoster" must be a function',
		]);
	});

	it("needs an LMS adapter to do something", () => {
		expect(checkDefinition({ lms: { platform: "canvas", name: "Canvas" } })).toEqual(['"lms" must read a roster or write grades or feedback']);
	});
});

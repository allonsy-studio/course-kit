/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { findPackage, isEnabled, loadPlugins, savePluginEnabled, setPluginEnabled } from "../../lib/plugin-api/index.js";
import { publisherName, sourceOf } from "../../lib/plugin-api/loader.js";
import { CANVAS, GRADING, pluginWorkspace } from "./helpers.js";

describe("finding plugins", () => {
	it("looks in node_modules beside the workspace, then in parent folders", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading"] });
		const nested = path.join(workspace.root, "inner");
		await mkdir(nested);
		expect((await findPackage(nested, GRADING))?.dir).toBe(path.join(workspace.root, "node_modules", "@example", "course-kit-grading"));
		expect(await findPackage(nested, "@example/nowhere")).toBeUndefined();
	});
});

describe("loading plugins", () => {
	it("loads the listed plugins, and only reads the package.json of installed ones that are not listed", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading", "canvas", "old"], listed: [GRADING, "@example/course-kit-old", "@example/not-installed"] });
		const importModule = vi.fn((/** @type {string} */ url) => import(url));
		const { statuses, plugins } = await loadPlugins(workspace, { importModule });
		expect(importModule).toHaveBeenCalledTimes(1);
		expect(plugins.map((p) => p.manifest.id)).toEqual(["grading"]);
		expect(statuses.map((s) => [s.name, s.state, s.enabled])).toEqual([
			[GRADING, "on", true],
			["@example/course-kit-old", "incompatible", true],
			["@example/not-installed", "missing", true],
			[CANVAS, "off", false],
		]);
		expect(statuses[0]).toEqual({
			name: GRADING,
			enabled: true,
			state: "on",
			id: "grading",
			title: "Grading",
			version: "0.1.0",
			description: "Sample grading plugin for the tests.",
			publisher: "Example Studio",
			source: "npm",
			message: "Grading is on.",
		});
		expect(statuses[1]).toMatchObject({ message: "Old is too old for this course-kit. Update the plugin.", details: "written for plugin API 0; this kit has 1" });
		expect(statuses[2]).toMatchObject({ source: "unknown", message: "@example/not-installed is turned on but not installed. Install it, or turn it off." });
		expect(statuses[3]).toEqual({ name: CANVAS, enabled: false, state: "off", id: "canvas", title: "Canvas", version: "0.1.0", source: "npm", message: "Canvas is installed but off." });
	});

	it("loads nothing when course-kit.json lists no plugins", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading", "notPlugin"] });
		const { statuses, plugins } = await loadPlugins(workspace);
		expect(plugins).toEqual([]);
		expect(statuses.map((s) => [s.name, s.state])).toEqual([[GRADING, "off"]]);
	});

	it("reports a broken plugin without stopping the others", async () => {
		const workspace = await pluginWorkspace({ installed: ["broken", "grading"], listed: ["@example/course-kit-broken", GRADING] });
		const { statuses, plugins } = await loadPlugins(workspace);
		expect(plugins.map((p) => p.name)).toEqual([GRADING]);
		expect(statuses[0]).toMatchObject({ state: "broken", details: 'setting "Bad Key" must be camelCase letters and digits; setting "Bad Key" needs a "default"; command "go" needs a run function' });
	});

	it("reports a module that fails to import", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading"], listed: [GRADING] });
		const { statuses } = await loadPlugins(workspace, { importModule: () => Promise.reject(new Error("Unexpected token")) });
		expect(statuses[0]).toMatchObject({ state: "broken", message: "Grading has a problem, so it was not loaded. Ask its publisher for a fixed version.", details: "could not be loaded: Unexpected token" });
	});

	it("keeps entries and package paths inside the package", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading", "canvas"], listed: [GRADING, CANVAS] });
		const file = path.join(workspace.root, "node_modules", "@example", "course-kit-canvas", "package.json");
		const pkg = JSON.parse(await readFile(file, "utf8"));
		await writeFile(file, JSON.stringify({ ...pkg, courseKit: { ...pkg.courseKit, entry: "../../../evil.js" } }));
		const escape = await loadPlugins(workspace, { importModule: async () => ({ default: { skills: "../outside" } }) });
		expect(escape.statuses.map((s) => s.details)).toEqual(['"../outside" points outside the package', '"courseKit.entry" points outside the package']);
	});

	it("reports committed tables the store could not create, without stopping other plugins", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading", "canvas"], listed: [GRADING, CANVAS] });
		const committed = { grading_level: { columns: ["id"], sql: "CREATE TABLE c.grading_level (id TEXT" } };
		const { plugins, statuses } = await loadPlugins(workspace, { importModule: async (url) => (url.includes("grading") ? { default: { committed } } : { default: {} }) });
		expect(plugins.map((p) => p.name)).toEqual([CANVAS]);
		expect(statuses[0]).toMatchObject({ state: "broken", details: 'committed table "grading_level" could not be created: incomplete input' });
	});

	it("turns off the second of two plugins with the same ID or LMS platform", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading", "canvas"], listed: [GRADING, CANVAS] });
		const same = await loadPlugins(workspace, { importModule: async () => ({ default: { lms: { platform: "canvas", name: "Canvas", readRoster: () => [] } } }) });
		expect(same.plugins.map((p) => p.name)).toEqual([GRADING]);
		expect(same.statuses[1]).toMatchObject({ state: "broken", message: `Canvas does the same job as ${GRADING}, so it was not loaded. Turn one of them off.`, details: `uses the same LMS platform "canvas" as ${GRADING}` });
	});

	it("reports a listed package that is not a plugin", async () => {
		const workspace = await pluginWorkspace({ installed: ["notPlugin"], listed: ["left-pad"] });
		expect((await loadPlugins(workspace)).statuses[0]).toMatchObject({ state: "broken", version: "1.3.0", message: "left-pad is not a course-kit plugin, so it was not loaded. Turn it off." });
	});

	it("names the publisher and where each plugin comes from", () => {
		expect([publisherName("Ada <a@example.com> (https://example.com)"), publisherName({ name: "Ada" }), publisherName(""), publisherName(undefined)]).toEqual(["Ada", "Ada", undefined, undefined]);
		expect(["^1.2.0", "latest", "npm:other@1", "file:../plugin", "link:../plugin", "./plugin", "github:org/plugin", "org/plugin#main", "git+https://example.com/p.git", undefined].map(sourceOf)).toEqual([
			"npm",
			"npm",
			"npm",
			"local",
			"local",
			"local",
			"git",
			"git",
			"git",
			"unknown",
		]);
	});
});

describe("the enable list", () => {
	const config = { schemaVersion: /** @type {const} */ (1), id: "w-1", courses: [], plugins: [GRADING] };

	it("counts a plugin as on when it is listed", () => {
		expect(isEnabled(config, GRADING)).toBe(true);
		expect(isEnabled(config, CANVAS)).toBe(false);
		expect(isEnabled({ ...config, plugins: undefined }, GRADING)).toBe(false);
	});

	it("adds a plugin to turn it on, once, and leaves the original as it was", () => {
		expect(setPluginEnabled(config, CANVAS, true).plugins).toEqual([GRADING, CANVAS]);
		expect(setPluginEnabled(config, GRADING, true).plugins).toEqual([GRADING]);
		expect(config.plugins).toEqual([GRADING]);
	});

	it("takes a plugin out to turn it off, and drops an empty list", () => {
		expect(setPluginEnabled(config, GRADING, false)).not.toHaveProperty("plugins");
		expect(setPluginEnabled(setPluginEnabled(config, CANVAS, true), GRADING, false).plugins).toEqual([CANVAS]);
	});

	it("saves course-kit.json, updates the loaded workspace and reloads the plugins", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading"] });
		const { statuses } = await savePluginEnabled(workspace, GRADING, true);
		expect(statuses[0]).toMatchObject({ name: GRADING, state: "on" });
		const saved = JSON.parse(await readFile(path.join(workspace.root, "course-kit.json"), "utf8"));
		expect(saved.plugins).toEqual([GRADING]);
		expect(workspace.config.plugins).toEqual(saved.plugins);
	});
});

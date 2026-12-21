/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { findPackage, isEnabled, loadPlugins, removePlugin, savePluginEnabled, setPluginEnabled, unlistedPlugins } from "../../lib/plugin-api/index.js";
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
	it("loads enabled plugins and only reads the package.json of the rest", async () => {
		const workspace = await pluginWorkspace({
			installed: ["grading", "canvas", "old"],
			listed: [
				{ name: GRADING, enabled: true },
				{ name: CANVAS, enabled: false },
				{ name: "@example/course-kit-old", enabled: true },
				{ name: "@example/not-installed", enabled: true },
			],
		});
		const importModule = vi.fn((/** @type {string} */ url) => import(url));
		const { statuses, plugins } = await loadPlugins(workspace, { importModule });
		expect(importModule).toHaveBeenCalledTimes(1);
		expect(plugins.map((p) => p.manifest.id)).toEqual(["grading"]);
		expect(statuses.map((s) => [s.name, s.state])).toEqual([
			[GRADING, "on"],
			[CANVAS, "off"],
			["@example/course-kit-old", "incompatible"],
			["@example/not-installed", "missing"],
		]);
		expect(statuses[0]).toMatchObject({ id: "grading", title: "Grading", version: "0.1.0", description: "Sample grading plugin for the tests." });
		expect(statuses[2].message).toBe("was written for plugin API 0; this kit has 1. Update the plugin.");
	});

	it("loads nothing when course-kit.json lists no plugins", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading"] });
		expect(await loadPlugins(workspace)).toEqual({ statuses: [], plugins: [] });
	});

	it("reports a broken plugin without stopping the others", async () => {
		const workspace = await pluginWorkspace({
			installed: ["broken", "grading"],
			listed: [
				{ name: "@example/course-kit-broken", enabled: true },
				{ name: GRADING, enabled: true },
			],
		});
		const { statuses, plugins } = await loadPlugins(workspace);
		expect(plugins.map((p) => p.name)).toEqual([GRADING]);
		expect(statuses[0]).toMatchObject({ state: "broken", message: 'setting "Bad Key" must be camelCase letters and digits; setting "Bad Key" needs a "default"; command "go" needs a run function' });
	});

	it("reports a module that fails to import", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading"], listed: [{ name: GRADING, enabled: true }] });
		const { statuses } = await loadPlugins(workspace, { importModule: () => Promise.reject(new Error("Unexpected token")) });
		expect(statuses[0]).toMatchObject({ state: "broken", message: "could not be loaded: Unexpected token" });
	});

	it("keeps entries and package paths inside the package", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading", "canvas"], listed: [{ name: GRADING, enabled: true }, { name: CANVAS, enabled: true }] });
		const file = path.join(workspace.root, "node_modules", "@example", "course-kit-canvas", "package.json");
		const pkg = JSON.parse(await readFile(file, "utf8"));
		await writeFile(file, JSON.stringify({ ...pkg, courseKit: { ...pkg.courseKit, entry: "../../../evil.js" } }));
		const escape = await loadPlugins(workspace, { importModule: async () => ({ default: { skills: "../outside" } }) });
		expect(escape.statuses.map((s) => s.message)).toEqual(['"../outside" points outside the package', '"courseKit.entry" points outside the package']);
	});

	it("turns off the second of two plugins with the same ID or LMS platform", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading", "canvas"], listed: [{ name: GRADING, enabled: true }, { name: CANVAS, enabled: true }] });
		const same = await loadPlugins(workspace, { importModule: async () => ({ default: { lms: { platform: "canvas", name: "Canvas", readRoster: () => [] } } }) });
		expect(same.plugins.map((p) => p.name)).toEqual([GRADING]);
		expect(same.statuses[1]).toMatchObject({ state: "broken", message: `uses the same LMS platform "canvas" as ${GRADING}. Turn one of them off.` });
	});

	it("rejects a package.json without a usable courseKit field", async () => {
		const workspace = await pluginWorkspace({ installed: ["notPlugin"], listed: [{ name: "left-pad", enabled: true }] });
		const { statuses } = await loadPlugins(workspace);
		expect(statuses[0]).toMatchObject({ state: "broken", version: "1.3.0", message: 'has no "courseKit" field, so it is not a course-kit plugin' });
	});

	it("finds installed plugins that course-kit.json does not list yet", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading", "canvas", "notPlugin"], listed: [{ name: GRADING, enabled: true }] });
		expect(await unlistedPlugins(workspace)).toEqual([{ name: CANVAS, enabled: false, state: "off", id: "canvas", title: "Canvas", version: "0.1.0" }]);
	});
});

describe("the enable list", () => {
	const config = { schemaVersion: /** @type {const} */ (1), id: "w-1", courses: [], plugins: [{ name: GRADING, enabled: false }] };

	it("keeps every plugin off until it is enabled", () => {
		expect(isEnabled(config, GRADING)).toBe(false);
		expect(isEnabled(setPluginEnabled(config, GRADING, true), GRADING)).toBe(true);
		expect(isEnabled({ ...config, plugins: undefined }, GRADING)).toBe(false);
	});

	it("adds an unlisted plugin and leaves the original as it was", () => {
		const next = setPluginEnabled(config, CANVAS, true);
		expect(next.plugins).toEqual([
			{ name: GRADING, enabled: false },
			{ name: CANVAS, enabled: true },
		]);
		expect(config.plugins).toHaveLength(1);
	});

	it("removes a plugin, and the list when it is empty", () => {
		expect(removePlugin(config, GRADING)).not.toHaveProperty("plugins");
		expect(removePlugin(setPluginEnabled(config, CANVAS, true), GRADING).plugins).toEqual([{ name: CANVAS, enabled: true }]);
	});

	it("saves course-kit.json and updates the loaded workspace", async () => {
		const workspace = await pluginWorkspace({ installed: ["grading"] });
		await savePluginEnabled(workspace, GRADING, true);
		const saved = JSON.parse(await readFile(path.join(workspace.root, "course-kit.json"), "utf8"));
		expect(saved.plugins).toEqual([{ name: GRADING, enabled: true }]);
		expect(workspace.config.plugins).toEqual(saved.plugins);
		expect((await loadPlugins(workspace)).plugins).toHaveLength(1);
	});
});

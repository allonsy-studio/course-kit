/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { cp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadWorkspace } from "../../lib/workspace/index.js";
import { copyFixture } from "../workspace/helpers.js";

export { COURSE, INSTITUTION, TERM } from "../workspace/helpers.js";

const PLUGINS = fileURLToPath(new URL("../fixtures/plugins/", import.meta.url));

/** Sample plugins by package name, and their fixture folders. */
export const SAMPLES = /** @type {const} */ ({
	grading: ["@example/course-kit-grading", "grading"],
	canvas: ["@example/course-kit-canvas", "canvas"],
	old: ["@example/course-kit-old", "old"],
	broken: ["@example/course-kit-broken", "broken"],
	notPlugin: ["left-pad", "not-a-plugin"],
});

export const GRADING = SAMPLES.grading[0];
export const CANVAS = SAMPLES.canvas[0];

/**
 * A throwaway sample workspace with sample plugins installed in its node_modules.
 * @param {object} options
 * @param {(keyof typeof SAMPLES)[]} [options.installed] installed and in package.json
 * @param {{ name: string, enabled: boolean }[]} [options.listed] course-kit.json `plugins`
 */
export async function pluginWorkspace({ installed = [], listed = [] } = {}) {
	const root = await copyFixture();
	/** @type {Record<string, string>} */
	const dependencies = {};
	for (const key of installed) {
		const [name, folder] = SAMPLES[key];
		await cp(path.join(PLUGINS, folder), path.join(root, "node_modules", ...name.split("/")), { recursive: true });
		dependencies[name] = "0.1.0";
	}
	await writeFile(path.join(root, "package.json"), JSON.stringify({ private: true, dependencies }));
	const configFile = path.join(root, "course-kit.json");
	const config = JSON.parse(await readFile(configFile, "utf8"));
	await writeFile(configFile, JSON.stringify({ ...config, plugins: listed }));
	return loadWorkspace(root);
}

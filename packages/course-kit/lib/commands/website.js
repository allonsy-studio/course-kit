/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { exists } from "./workspace.js";

/** The student website plugin's package name. */
export const WEBSITE_PLUGIN = "@allons-y/course-kit-website";

const CORE = "@allons-y/course-kit";
const CONFIGS = ["eleventy.config.js", "eleventy.config.mjs", "eleventy.config.cjs", ".eleventy.js"];

/**
 * Whether a course folder builds a student website with course-kit: it depends on the website
 * plugin or, from before 1.0.0, on core with an Eleventy config.
 * @param {string} dir course folder
 * @returns {Promise<"current" | "outdated" | undefined>} `outdated` needs the 1.0.0 migration; undefined when there is no site
 */
export async function courseWebsite(dir) {
	/** @type {{ dependencies?: Record<string, string>, devDependencies?: Record<string, string> }} */
	let pkg;
	try {
		pkg = JSON.parse(await readFile(path.join(dir, "package.json"), "utf8"));
	} catch {
		return undefined; // no readable package.json, so nothing to build
	}
	const dependencies = { ...pkg.devDependencies, ...pkg.dependencies };
	if (WEBSITE_PLUGIN in dependencies) return "current";
	if (!(CORE in dependencies)) return undefined;
	const configs = await Promise.all(CONFIGS.map((name) => exists(path.join(dir, name))));
	return configs.includes(true) ? "outdated" : undefined;
}

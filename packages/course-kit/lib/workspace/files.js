/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { validate } from "./schemas.js";

/** @typedef {import("./schemas.js").FileKind} FileKind */
/** @typedef {import("./types.js").Issue} Issue */
/** @typedef {import("./types.js").LoadedCourse} LoadedCourse */
/** @typedef {import("./types.js").Offering} Offering */
/** @typedef {import("./types.js").Workspace} Workspace */

/** File names at the workspace root. */
export const FILES = /** @type {const} */ ({
	config: "course-kit.json",
	settings: "settings.json",
	machine: "settings.local.json",
	institutions: "institutions.json",
	course: "course.json",
	offerings: "offerings",
});

/**
 * Reads a JSON file.
 * @param {string} file
 * @returns {Promise<{ data?: unknown, missing?: true, error?: string }>}
 */
async function readJson(file) {
	let text;
	try {
		text = await readFile(file, "utf8");
	} catch (error) {
		if (/** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT") return { missing: true };
		throw error;
	}
	try {
		return { data: JSON.parse(text) };
	} catch (error) {
		return { error: `is not valid JSON: ${/** @type {Error} */ (error).message}` };
	}
}

/**
 * Reads and validates one workspace file.
 * @template T
 * @param {string} root
 * @param {string} relative
 * @param {FileKind} kind
 * @param {Issue[]} issues collects problems
 * @param {T} [fallback] used when the file is optional and missing
 * @returns {Promise<T | undefined>}
 */
async function load(root, relative, kind, issues, fallback) {
	const result = await readJson(path.join(root, relative));
	const file = relative.split(path.sep).join("/");
	if (result.missing) {
		if (fallback === undefined) issues.push({ severity: "error", file, path: "", message: "is missing" });
		return fallback;
	}
	if (result.error) {
		issues.push({ severity: "error", file, path: "", message: result.error });
		return fallback;
	}
	for (const { path: pointer, message } of validate(kind, result.data)) issues.push({ severity: "error", file, path: pointer, message });
	return /** @type {T} */ (result.data);
}

/**
 * Loads a course folder: course.json and every file in offerings/, read in parallel.
 * @param {string} root
 * @param {string} folder relative to the workspace root
 * @param {Issue[]} issues
 * @returns {Promise<LoadedCourse | undefined>}
 */
async function loadCourse(root, folder, issues) {
	const dir = path.join(root, folder);
	const data = await load(root, path.join(folder, FILES.course), "course", issues);
	if (!data) return undefined;
	/** @type {string[]} */
	let names = [];
	try {
		names = (await readdir(path.join(dir, FILES.offerings))).filter((name) => name.endsWith(".json")).sort();
	} catch (error) {
		if (/** @type {NodeJS.ErrnoException} */ (error).code !== "ENOENT") throw error;
	}
	const offerings = await Promise.all(
		names.map(async (name) => {
			const file = path.join(dir, FILES.offerings, name);
			const offering = await load(root, path.relative(root, file), "offering", issues);
			return offering ? { data: /** @type {Offering} */ (offering), file } : undefined;
		}),
	);
	return { data: /** @type {LoadedCourse["data"]} */ (data), dir, offerings: offerings.filter((o) => o !== undefined) };
}

/**
 * Loads every committed workspace file, plus this computer's settings.local.json. Problems
 * are collected in `issues`, not thrown, so the Settings page can show them beside the data.
 * @param {string} root absolute workspace folder
 * @returns {Promise<Workspace>}
 * @throws {Error} when course-kit.json is missing or unreadable
 */
export async function loadWorkspace(root) {
	/** @type {Issue[]} */
	const issues = [];
	const config = /** @type {Workspace["config"] | undefined} */ (await load(root, FILES.config, "course-kit", issues));
	if (!config) throw new Error(`${path.join(root, FILES.config)} ${issues[0]?.message ?? "could not be read"}. Is this a course-kit workspace?`);
	const [settings, machine, institutions, courses] = await Promise.all([
		load(root, FILES.settings, "settings", issues, {}),
		load(root, FILES.machine, "settings", issues, {}),
		load(root, FILES.institutions, "institutions", issues, { institutions: [] }),
		Promise.all((config.courses ?? []).filter((c) => !c.archived).map((c) => loadCourse(root, c.path, issues))),
	]);
	return {
		root,
		config,
		settings: /** @type {Workspace["settings"]} */ (settings),
		machine: /** @type {Workspace["machine"]} */ (machine),
		institutions: /** @type {{ institutions: Workspace["institutions"] }} */ (institutions).institutions ?? [],
		courses: courses.filter((c) => c !== undefined),
		// Files load in parallel; sort so the same workspace always reports in the same order.
		issues: issues.sort((a, b) => a.file.localeCompare(b.file) || a.path.localeCompare(b.path)),
	};
}

/**
 * Writes JSON safely: to a temporary file beside the target, then renamed over it, so a crash
 * never leaves half a file. Tabs and a final newline match the repository's formatting.
 * @param {string} file
 * @param {unknown} data
 */
export async function writeJson(file, data) {
	const temp = `${file}.${randomBytes(4).toString("hex")}.tmp`;
	try {
		await writeFile(temp, `${JSON.stringify(data, null, "\t")}\n`, { flag: "wx" });
		await rename(temp, file);
	} catch (error) {
		await rm(temp, { force: true });
		throw error;
	}
}

/**
 * Validates and writes one workspace file.
 * @param {FileKind} kind
 * @param {string} file absolute path
 * @param {unknown} data
 * @throws {Error} listing every schema problem; nothing is written
 */
export async function saveFile(kind, file, data) {
	const errors = validate(kind, data);
	if (errors.length) throw new Error(`${path.basename(file)} was not saved:\n${errors.map((e) => `  ${e.path || "(file)"} ${e.message}`).join("\n")}`);
	await mkdir(path.dirname(file), { recursive: true });
	await writeJson(file, data);
}

/**
 * Where an offering's file lives.
 * @param {LoadedCourse} course
 * @param {Offering} offering
 */
export const offeringFile = (course, offering) => path.join(course.dir, FILES.offerings, `${offering.id}.json`);

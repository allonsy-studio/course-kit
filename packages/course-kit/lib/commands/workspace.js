/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { access, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { FILES, saveFile } from "../workspace/files.js";
import { validate } from "../workspace/schemas.js";

/** @typedef {import("../workspace/types.js").WorkspaceConfig} WorkspaceConfig */

/** Where a file's `$schema` points from the workspace root, for editor help. */
export const schemaPath = (/** @type {string} */ name) => `./node_modules/@allons-y/course-kit/schemas/workspace/${name}.schema.json`;

/** The starter folders shipped with the kit. */
export const STARTERS = new URL("../../starters/", import.meta.url);

/**
 * Whether a path exists.
 * @param {string} file
 */
export const exists = (file) =>
	access(file).then(
		() => true,
		() => false,
	);

/**
 * Finds the workspace that holds a folder: the nearest folder upward with a course-kit.json.
 * @param {string} from
 * @returns {Promise<string | undefined>}
 */
export async function findWorkspace(from) {
	for (let dir = path.resolve(from); ; ) {
		if (await exists(path.join(dir, FILES.config))) return dir;
		const parent = path.dirname(dir);
		if (parent === dir) return undefined;
		dir = parent;
	}
}

/**
 * Reads and validates course-kit.json without loading any course, so it works when course
 * folders are missing, as on a new computer.
 * @param {string} root
 * @returns {Promise<WorkspaceConfig>}
 * @throws {Error} when the file is missing, not JSON or fails its schema
 */
export async function readConfig(root) {
	const file = path.join(root, FILES.config);
	let data;
	try {
		data = JSON.parse(await readFile(file, "utf8"));
	} catch (error) {
		const code = /** @type {NodeJS.ErrnoException} */ (error).code;
		throw new Error(code === "ENOENT" ? `${file} is missing. Is this a course-kit workspace?` : `${file} could not be read: ${/** @type {Error} */ (error).message}`, { cause: error });
	}
	const errors = validate("course-kit", data);
	if (errors.length) throw new Error(`${file} has problems:\n${errors.map((e) => `  ${e.path || "(file)"} ${e.message}`).join("\n")}`);
	return /** @type {WorkspaceConfig} */ (data);
}

/**
 * Validates and writes course-kit.json.
 * @param {string} root
 * @param {WorkspaceConfig} config
 */
export const saveConfig = (root, config) => saveFile("course-kit", path.join(root, FILES.config), config);

const BLOCK_START = "# course-kit: course folders, each its own repo (kept up to date by course-kit)";
const BLOCK_END = "# end course-kit course folders";

/**
 * Lists the course folders in the workspace's .gitignore, in a block course-kit manages, so the
 * workspace repo never tracks a course's contents. Lines outside the block are kept as written.
 * @param {string} root
 * @param {string[]} folders every course folder in course-kit.json
 */
export async function ignoreCourseFolders(root, folders) {
	const file = path.join(root, ".gitignore");
	let text = "";
	try {
		text = await readFile(file, "utf8");
	} catch (error) {
		if (/** @type {NodeJS.ErrnoException} */ (error).code !== "ENOENT") throw error;
	}
	const block = [BLOCK_START, ...[...new Set(folders)].sort().map((folder) => `/${folder}/`), BLOCK_END].join("\n");
	const start = text.indexOf(BLOCK_START);
	const end = text.indexOf(BLOCK_END);
	const next =
		start !== -1 && end > start
			? `${text.slice(0, start)}${block}${text.slice(end + BLOCK_END.length)}`
			: `${text}${text && !text.endsWith("\n") ? "\n" : ""}${text ? "\n" : ""}${block}\n`;
	if (next !== text) await writeFile(file, next);
}

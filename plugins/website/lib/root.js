import { statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * @typedef {object} CourseDirs
 * @property {string} root the course folder
 * @property {string} input pages
 * @property {string} output the built site
 * @property {string} data authored data files
 * @property {string} includes the course's components and partials, beside the input folder
 * @property {string} env the `.env` file
 * @property {string} pkg the course's package.json
 */

/** @type {CourseDirs | null} */
let current = null;

/**
 * The course root as an absolute path.
 * @param {unknown} root an absolute path or a `file:` URL, such as `import.meta.dirname`
 * @returns {string}
 * @throws {Error} when it is missing, relative or not a folder
 */
export function resolveRoot(root) {
	const example = "{ root: import.meta.dirname }";
	if (root === undefined || root === null || root === "") throw new Error(`courseKit: pass your course folder as \`root\`, such as ${example} in eleventy.config.js. The kit no longer guesses it from the folder the build runs in.`);
	let dir;
	if (root instanceof URL || (typeof root === "string" && root.startsWith("file:"))) dir = fileURLToPath(root);
	else if (typeof root === "string") dir = root;
	else throw new Error(`courseKit: \`root\` must be a folder path or a file: URL, such as ${example}.`);
	if (!path.isAbsolute(dir)) throw new Error(`courseKit: \`root\` is "${dir}", a relative path, which would change with the folder the build runs in. Use an absolute path, such as ${example}.`);
	let stats;
	try {
		stats = statSync(dir);
	} catch {
		throw new Error(`courseKit: \`root\` is "${dir}", which does not exist.`);
	}
	if (!stats.isDirectory()) throw new Error(`courseKit: \`root\` is "${dir}", which is a file. Pass its folder, such as ${example}.`);
	return path.normalize(dir);
}

/**
 * Every folder the kit reads or writes, absolute, from the course root.
 * The includes folder sits beside the input folder: `_includes` for `content`.
 * @param {{ root: unknown, inputDir?: string, outputDir?: string, dataDir?: string }} options
 * @returns {CourseDirs}
 */
export function courseDirs({ root, inputDir = "content", outputDir = "public", dataDir = "_data" }) {
	const base = resolveRoot(root);
	const input = path.resolve(base, inputDir);
	return {
		root: base,
		input,
		output: path.resolve(base, outputDir),
		data: path.resolve(base, dataDir),
		includes: path.join(path.dirname(input), "_includes"),
		env: path.join(base, ".env"),
		pkg: path.join(base, "package.json"),
	};
}

/**
 * Remember the folders of the course being built, for helpers a course calls without them (`worksheetData`).
 * @param {CourseDirs} dirs
 */
export const setCurrentDirs = (dirs) => {
	current = dirs;
};

/**
 * The folders of the course being built.
 * @returns {CourseDirs}
 * @throws {Error} before `courseKit` has run
 */
export function currentDirs() {
	if (!current) throw new Error("course-kit: no course root yet. Call courseKit(config, { root }) in eleventy.config.js before this helper runs.");
	return current;
}

/**
 * A path as Eleventy takes it: relative to the folder the build runs in, with forward slashes.
 * @param {string} absolute
 * @param {string} [cwd]
 * @returns {string} "." for the folder itself
 */
export const forEleventy = (absolute, cwd = process.cwd()) => path.relative(cwd, absolute).split(path.sep).join("/") || ".";

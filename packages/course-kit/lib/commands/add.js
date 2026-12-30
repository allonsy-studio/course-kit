/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { randomBytes } from "node:crypto";
import { copyFile, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { isEnabled, setPluginEnabled } from "../plugin-api/registry.js";
import { FILES, loadWorkspace, saveFile } from "../workspace/files.js";
import { createId, isId } from "../workspace/ids.js";
import { workspaceIds } from "../workspace/model.js";
import { validate } from "../workspace/schemas.js";
import { commitAll, commitFiles, git, hasGit, initRepo } from "./git.js";
import { quiet } from "./progress.js";
import { courseWebsite, WEBSITE_PLUGIN } from "./website.js";
import { exists, ignoreCourseFolders, saveConfig, STARTERS } from "./workspace.js";

/** @typedef {import("./progress.js").OnStep} OnStep */
/** @typedef {import("../workspace/types.js").Course} Course */

/** Mirrors the `path` pattern in course-kit.schema.json: one folder directly inside the workspace. */
const FOLDER = /^[^/\\.][^/\\]*$/;

/**
 * @typedef {object} AddOptions
 * @property {string} root workspace folder
 * @property {string} [title] required unless the cloned repo already has a course.json
 * @property {string} [code] catalog code, such as "CS 210"
 * @property {string} [institutionId]
 * @property {string} [remote] an existing repo to clone instead of starting a new course
 * @property {string} [folder] defaults to the course ID
 * @property {boolean} [git] start a git repository in a new course; default true
 * @property {OnStep} [onStep]
 */

/**
 * @typedef {object} AddResult
 * @property {string} id
 * @property {string} folder relative to the workspace
 * @property {string} dir absolute
 * @property {boolean} cloned
 */

/**
 * Adds a course to the workspace. With `remote`, clones that repo and uses its course.json,
 * writing one when the repo has none. Otherwise starts a new course folder with a local git
 * repository. Either way the course joins the course list in course-kit.json, and its folder
 * is git-ignored by the workspace. A cloned course that has a student website turns the website
 * plugin on. Nothing is pushed. Run one at a time per workspace: the
 * course list is one file.
 * @param {AddOptions} options
 * @returns {Promise<AddResult>}
 * @throws {Error} when the folder exists, an ID clashes or the clone fails; the workspace is left as it was
 */
export async function addCourse(options) {
	const { root, onStep = quiet } = options;
	const workspace = await loadWorkspace(root);
	const ids = workspaceIds(workspace);
	if (options.institutionId && !workspace.institutions.some((i) => i.id === options.institutionId)) {
		throw new Error(`No institution "${options.institutionId}" in ${FILES.institutions}. Add it first, or leave it out.`);
	}
	if (options.folder !== undefined && !FOLDER.test(options.folder)) throw new Error(`"${options.folder}" can't be a course folder: use one name, with no slashes, that doesn't start with a dot.`);
	if (options.folder && (await exists(path.join(root, options.folder)))) throw new Error(`${options.folder} is already in the workspace. Choose another folder name.`);

	const added = options.remote ? await cloneCourse(options, ids, onStep) : await newCourse(options, ids, onStep);
	const website = added.cloned ? await courseWebsite(added.dir) : undefined;
	const turnOn = website !== undefined && !isEnabled(workspace.config, WEBSITE_PLUGIN);
	const current = turnOn ? setPluginEnabled(workspace.config, WEBSITE_PLUGIN, true) : workspace.config;
	const config = { ...current, courses: [...workspace.config.courses, { id: added.id, path: added.folder, ...(options.remote && { remote: options.remote }) }] };
	try {
		await saveConfig(root, config);
	} catch (error) {
		await rm(added.dir, { recursive: true, force: true });
		throw error;
	}
	await ignoreCourseFolders(
		root,
		config.courses.map((c) => c.path),
	);
	const { committed } = await commitFiles(root, [FILES.config, ".gitignore"], `Add ${added.id} to the course list`);
	onStep({ status: "done", message: `Added ${added.folder} to the course list${committed ? " and saved it in the workspace's history" : ""}` });
	if (turnOn) onStep({ status: "done", message: `Turned on the student website, because this course has one. Install it in the workspace too: npm install ${WEBSITE_PLUGIN}` });
	if (website === "outdated") onStep({ status: "warning", message: "This course's website was built for a course-kit before 1.0.0. Follow the 1.0.0 migration guide before you update its course-kit version." });
	return added;
}

/**
 * Makes course.json for a course that has none.
 * @param {AddOptions} options
 * @param {Set<string>} ids every ID in the workspace
 * @returns {Course}
 */
function courseData(options, ids) {
	const title = options.title?.trim();
	if (!title) throw new Error("A course needs a title.");
	const code = options.code?.trim();
	const id = createId(code || title, (candidate) => ids.has(candidate));
	return { $schema: "../node_modules/@allons-y/course-kit/schemas/workspace/course.schema.json", id, title, ...(code && { code }), ...(options.institutionId && { institutionId: options.institutionId }) };
}

/**
 * Writes course.json, after checking it against its schema.
 * @param {string} dir
 * @param {Course} course
 */
const writeCourse = (dir, course) => saveFile("course", path.join(dir, FILES.course), course);

/**
 * Starts a new course folder from the course starter.
 * @param {AddOptions} options
 * @param {Set<string>} ids
 * @param {OnStep} onStep
 * @returns {Promise<AddResult>}
 */
async function newCourse(options, ids, onStep) {
	const course = courseData(options, ids);
	const folder = options.folder ?? course.id;
	const dir = path.join(options.root, folder);
	if (await exists(dir)) throw new Error(`${folder} is already in the workspace. Choose another folder name.`);
	await mkdir(dir);
	try {
		await writeCourse(dir, course);
		const readme = (await readFile(new URL("course/README.md", STARTERS), "utf8")).replace("{{title}}", course.code ? `${course.code}: ${course.title}` : course.title);
		await Promise.all([copyFile(new URL("course/gitignore", STARTERS), path.join(dir, ".gitignore")), writeFile(path.join(dir, "README.md"), readme)]);
		onStep({ status: "done", message: `Created ${folder} with ${FILES.course}` });
		if (options.git === false) onStep({ status: "skipped", message: "Git repository (turned off)" });
		else if (!(await hasGit())) onStep({ status: "warning", message: "Git is not installed, so the course has no history yet. Install it from https://git-scm.com/downloads." });
		else {
			const { committed } = await initRepo(dir, `Start ${course.title}`);
			onStep(committed ? { status: "done", message: "Started its git repository" } : { status: "warning", message: "Started its git repository. Git doesn't know your name and email yet, so nothing was committed." });
		}
	} catch (error) {
		await rm(dir, { recursive: true, force: true });
		throw error;
	}
	return { id: course.id, folder, dir, cloned: false };
}

/**
 * Clones an existing course repo into the workspace. The clone goes to a hidden folder first,
 * so a failed or interrupted clone never leaves a half-made course behind.
 * @param {AddOptions} options
 * @param {Set<string>} ids
 * @param {OnStep} onStep
 * @returns {Promise<AddResult>}
 */
async function cloneCourse(options, ids, onStep) {
	const remote = /** @type {string} */ (options.remote);
	if (!(await hasGit())) throw new Error("Git is not installed, so the course can't be fetched. Install it from https://git-scm.com/downloads.");
	const temp = path.join(options.root, `.course-kit-clone-${randomBytes(4).toString("hex")}`);
	try {
		await git(["clone", "--quiet", "--", remote, temp], { cwd: options.root, env: { GIT_TERMINAL_PROMPT: "0" } });
		onStep({ status: "done", message: `Fetched ${remote}` });
		const file = path.join(temp, FILES.course);
		/** @type {Course} */
		let course;
		if (await exists(file)) {
			course = JSON.parse(await readFile(file, "utf8"));
			const errors = validate("course", course);
			if (errors.length) throw new Error(`The repo's ${FILES.course} has problems:\n${errors.map((e) => `  ${e.path || "(file)"} ${e.message}`).join("\n")}`);
			if (!isId(course.id) || ids.has(course.id)) throw new Error(`The repo's course ID "${course.id}" is already used in this workspace. Is this course here already?`);
		} else {
			course = courseData(options, ids);
			await writeCourse(temp, course);
			const { committed } = await commitAll(temp, `Add ${FILES.course} for course-kit`);
			onStep({ status: committed ? "done" : "warning", message: committed ? `Added ${FILES.course} to the repo (not pushed)` : `Added ${FILES.course}; commit it when git knows your name and email` });
		}
		const folder = options.folder ?? course.id;
		const dir = path.join(options.root, folder);
		if (await exists(dir)) throw new Error(`${folder} is already in the workspace. Choose another folder name.`);
		await rename(temp, dir);
		return { id: course.id, folder, dir, cloned: true };
	} finally {
		await rm(temp, { recursive: true, force: true });
	}
}

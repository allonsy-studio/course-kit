/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { copyFile, readFile } from "node:fs/promises";
import path from "node:path";
import { FILES, writeJson } from "../workspace/files.js";
import { createId } from "../workspace/ids.js";
import { hasGit, initRepo, isRepoRoot } from "./git.js";
import { quiet } from "./progress.js";
import { syncService } from "./safety.js";
import { exists, saveConfig, schemaPath, STARTERS } from "./workspace.js";

/** @typedef {import("./progress.js").OnStep} OnStep */

/** Starter files, by the name each is shipped under. npm drops `.gitignore` from packages. */
const STARTER_FILES = /** @type {const} */ ([
	["gitignore", ".gitignore"],
	["README.md", "README.md"],
	[FILES.settings, FILES.settings],
	[FILES.institutions, FILES.institutions],
]);

/** Scripts a workspace's package.json gets, so `npm start` and friends work. */
export const WORKSPACE_SCRIPTS = /** @type {const} */ ({
	start: "course-kit start",
	add: "course-kit add",
	fetch: "course-kit fetch",
	check: "course-kit check",
});

/**
 * @typedef {object} InitOptions
 * @property {string} dir an existing folder
 * @property {string} [name] display name; defaults to the folder name
 * @property {boolean} [git] start a git repository; default true
 * @property {OnStep} [onStep]
 */

/**
 * @typedef {object} InitResult
 * @property {string} id the new workspace ID
 * @property {string} root
 */

/**
 * Sets up a workspace in a folder: course-kit.json with a new permanent ID, the starter files,
 * scripts in package.json and a git repository. Never writes over a file that is already there.
 * @param {InitOptions} options
 * @returns {Promise<InitResult>}
 * @throws {Error} naming every file that is already there; nothing is written
 */
export async function initWorkspace({ dir, name, git = true, onStep = quiet }) {
	const root = path.resolve(dir);
	const targets = [FILES.config, ...STARTER_FILES.map(([, to]) => to)];
	const present = (await Promise.all(targets.map(async (file) => ((await exists(path.join(root, file))) ? file : undefined)))).filter(Boolean);
	if (present.length) throw new Error(`${root} already has ${present.join(", ")}. course-kit never writes over a file, so nothing was changed.`);

	const id = createId(name ?? path.basename(root));
	await saveConfig(root, { $schema: schemaPath("course-kit"), schemaVersion: 1, id, ...(name && { name }), courses: [], plugins: [] });
	onStep({ status: "done", message: `Wrote ${FILES.config} (workspace ${id})` });

	await Promise.all(STARTER_FILES.map(([from, to]) => copyFile(new URL(`workspace/${from}`, STARTERS), path.join(root, to))));
	onStep({ status: "done", message: `Wrote ${STARTER_FILES.map(([, to]) => to).join(", ")}` });

	const pkg = path.join(root, "package.json");
	if (await exists(pkg)) {
		const data = JSON.parse(await readFile(pkg, "utf8"));
		const scripts = { ...WORKSPACE_SCRIPTS, ...data.scripts };
		await writeJson(pkg, { ...data, scripts });
		onStep({ status: "done", message: "Added the course-kit scripts to package.json" });
	}

	const service = syncService(root);
	if (service) onStep({ status: "warning", message: `This folder is inside ${service}. Syncing can damage course-kit's files; a folder outside ${service} is safer.` });

	if (!git) onStep({ status: "skipped", message: "Git repository (turned off)" });
	else if (!(await hasGit())) onStep({ status: "warning", message: "Git is not installed, so the workspace has no history. Install it from https://git-scm.com/downloads." });
	else if (await isRepoRoot(root)) onStep({ status: "skipped", message: "Git repository (already one here)" });
	else {
		const { committed } = await initRepo(root, "Set up the course-kit workspace");
		onStep(
			committed
				? { status: "done", message: "Started a git repository and saved the first version" }
				: { status: "warning", message: "Started a git repository. Git doesn't know your name and email yet, so nothing was committed." },
		);
	}
	return { id, root };
}

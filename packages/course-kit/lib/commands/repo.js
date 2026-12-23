/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import path from "node:path";
import { FILES } from "../workspace/files.js";
import { commitAll, commitFiles, git, GitError, hasCommits, hasGit, initRepo, isRepoRoot } from "./git.js";
import { quiet } from "./progress.js";
import { checkPrivacy, findPrivateFiles } from "./safety.js";
import { exists, readConfig, saveConfig } from "./workspace.js";

/** @typedef {import("./progress.js").OnStep} OnStep */
/** @typedef {import("../workspace/types.js").WorkspaceConfig} WorkspaceConfig */

/** Thrown when a remote's privacy can't be checked; retry with `allowUnverified` once the instructor confirms it is private. */
export class UnverifiedRemoteError extends Error {
	/** @param {string} detail why it couldn't be checked */
	constructor(detail) {
		super(`Nothing was pushed: ${detail}. Make sure it is private, then confirm.`);
		this.name = "UnverifiedRemoteError";
		this.detail = detail;
	}
}

/**
 * Finds a course in the course list by ID or folder name.
 * @param {WorkspaceConfig} config
 * @param {string} course
 */
export function findCourse(config, course) {
	const found = config.courses.find((c) => c.id === course) ?? config.courses.find((c) => c.path === course);
	if (!found) throw new Error(`No course "${course}" in ${FILES.config}. Use its ID or folder name: ${config.courses.map((c) => c.id).join(", ") || "the list is empty"}.`);
	return found;
}

/**
 * The repository name course-kit suggests for a course: `instructor-` and its readable ID stem.
 * @param {string} id such as "cs-210-web-k4m9qz"
 */
export const suggestedRepoName = (id) => `instructor-${id.replace(/-[0-9a-z]{6}$/, "")}`;

/**
 * @typedef {object} RepoOptions
 * @property {string} root workspace folder
 * @property {string} course ID or folder
 * @property {string} remote the empty repository the instructor made for it
 * @property {boolean} [allowUnverified] push to a host whose privacy can't be checked
 * @property {typeof fetch} [fetch]
 * @property {NodeJS.ProcessEnv} [env]
 * @property {OnStep} [onStep]
 */

/**
 * Gives a course its own repo: checks for student data and keys, checks the repo is private,
 * adds it as `origin`, pushes the history and records the address in the course list. If any
 * step fails, the local repository and course-kit.json are left as they were.
 * @param {RepoOptions} options
 * @returns {Promise<{ remote: string, branch: string }>}
 */
export async function giveRepo({ root, course, remote, allowUnverified = false, fetch, env, onStep = quiet }) {
	const config = await readConfig(root);
	const entry = findCourse(config, course);
	if (entry.remote) throw new Error(`${entry.id} already has a repo: ${entry.remote}.`);
	const dir = path.join(root, entry.path);
	if (!(await exists(dir))) throw new Error(`${entry.path} is not in the workspace. Fetch or restore it first.`);
	if (!(await hasGit())) throw new Error("Git is not installed. Install it from https://git-scm.com/downloads, then try again.");

	if (!(await isRepoRoot(dir))) {
		await git(["init", "--quiet", "--initial-branch=main"], { cwd: dir });
		onStep({ status: "done", message: `Started a git repository in ${entry.path}` });
	}

	const unsafe = await findPrivateFiles(dir);
	if (unsafe.length) {
		const list = unsafe.map((f) => `  ${f.file}: ${f.reason}${f.history ? " (in an earlier commit)" : ""}`).join("\n");
		throw new Error(`${entry.path} has files that must stay on this computer, so nothing was pushed:\n${list}\nMove them out of the course folder. A file in an earlier commit needs its history rewritten; ask for help before pushing.`);
	}
	onStep({ status: "done", message: "Found no student data or keys" });

	const privacy = await checkPrivacy(remote, { fetch, env });
	if (privacy.status === "public") throw new Error(`${privacy.message}. Course repos hold lesson plans and answer keys, so course-kit only pushes to a private one. Make it private on GitHub, then try again.`);
	if (privacy.status === "error") throw new Error(`Nothing was pushed: ${privacy.message}.`);
	if (privacy.status === "unverified" && !allowUnverified) throw new UnverifiedRemoteError(privacy.message);
	onStep({ status: privacy.status === "unverified" ? "warning" : "done", message: privacy.status === "unverified" ? `Pushing without a privacy check: ${privacy.message}` : `Checked the repo: ${privacy.message}` });

	const saved = (await hasCommits(dir)) ? await commitAll(dir, "Save changes before the first push") : await initRepo(dir, `Start ${entry.id}`);
	if (saved.committed) onStep({ status: "done", message: "Saved your changes in git" });
	if (!(await hasCommits(dir))) throw new Error("There is nothing to push yet: git doesn't know your name and email, so no commit could be made.");

	const remotes = (await git(["remote"], { cwd: dir })).split("\n").filter(Boolean);
	if (remotes.includes("origin")) {
		const current = await git(["remote", "get-url", "origin"], { cwd: dir });
		if (current !== remote) throw new Error(`${entry.path} already pushes to ${current}. Nothing was changed.`);
	} else await git(["remote", "add", "origin", remote], { cwd: dir });

	const branch = await git(["symbolic-ref", "--short", "HEAD"], { cwd: dir });
	try {
		await git(["push", "--quiet", "--set-upstream", "origin", branch], { cwd: dir, env: { GIT_TERMINAL_PROMPT: "0" } });
	} catch (error) {
		if (!remotes.includes("origin")) await git(["remote", "remove", "origin"], { cwd: dir });
		const detail = error instanceof GitError ? error.stderr.trim() : /** @type {Error} */ (error).message;
		throw new Error(`The push failed, so ${entry.path} is as it was. Check the address and that you can sign in to it.\n${detail}`, { cause: error });
	}
	onStep({ status: "done", message: `Pushed ${branch} to ${remote}` });

	await saveConfig(root, { ...config, courses: config.courses.map((c) => (c === entry ? { ...c, remote } : c)) });
	await commitFiles(root, [FILES.config], `Record the repo for ${entry.id}`);
	onStep({ status: "done", message: `Recorded the repo in ${FILES.config}` });
	return { remote, branch };
}

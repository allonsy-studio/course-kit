/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { randomBytes } from "node:crypto";
import { rename, rm } from "node:fs/promises";
import { availableParallelism } from "node:os";
import path from "node:path";
import { git, GitError, hasGit } from "./git.js";
import { quiet } from "./progress.js";
import { exists, readConfig } from "./workspace.js";

/** @typedef {import("./progress.js").OnStep} OnStep */

/**
 * @typedef {object} FetchResult
 * @property {string[]} fetched course IDs
 * @property {string[]} present already in the workspace, left alone
 * @property {string[]} noRemote never given a repo, so they can't be fetched
 * @property {{ id: string, reason: string }[]} failed
 */

/**
 * Clones every course in the course list that isn't in the workspace yet, a few at a time.
 * Never touches a folder that exists. Each clone goes to a hidden folder first, so a failed
 * one leaves nothing behind and can simply be tried again. Git never asks for a password
 * here; a saved sign-in (credential helper or SSH key) is used if there is one.
 * @param {object} options
 * @param {string} options.root workspace folder
 * @param {number} [options.jobs] clones at once
 * @param {OnStep} [options.onStep]
 * @returns {Promise<FetchResult>}
 */
export async function fetchCourses({ root, jobs = Math.min(4, availableParallelism()), onStep = quiet }) {
	const config = await readConfig(root);
	if (!(await hasGit())) throw new Error("Git is not installed, so courses can't be fetched. Install it from https://git-scm.com/downloads.");
	/** @type {FetchResult} */
	const result = { fetched: [], present: [], noRemote: [], failed: [] };
	/** @type {typeof config.courses} */
	const queue = [];
	for (const course of config.courses) {
		if (course.archived) continue;
		if (await exists(path.join(root, course.path))) {
			result.present.push(course.id);
			onStep({ status: "skipped", message: `${course.path} (already here)` });
		} else if (!course.remote) {
			result.noRemote.push(course.id);
			onStep({ status: "warning", message: `${course.path} has no repo, so it can't be fetched. Restore it from a backup.` });
		} else queue.push(course);
	}
	const worker = async () => {
		for (let course = queue.shift(); course; course = queue.shift()) {
			const dir = path.join(root, course.path);
			const temp = path.join(root, `.course-kit-clone-${randomBytes(4).toString("hex")}`);
			try {
				await git(["clone", "--quiet", "--", /** @type {string} */ (course.remote), temp], { cwd: root, env: { GIT_TERMINAL_PROMPT: "0" } });
				await rename(temp, dir);
				result.fetched.push(course.id);
				onStep({ status: "done", message: `Fetched ${course.path}` });
			} catch (error) {
				const reason = explain(error);
				result.failed.push({ id: course.id, reason });
				onStep({ status: "warning", message: `${course.path} wasn't fetched: ${reason}` });
			} finally {
				await rm(temp, { recursive: true, force: true });
			}
		}
	};
	await Promise.all(Array.from({ length: Math.max(1, Math.min(jobs, queue.length)) }, worker));
	for (const list of [result.fetched, result.present, result.noRemote]) list.sort();
	result.failed.sort((a, b) => a.id.localeCompare(b.id));
	return result;
}

/**
 * A short reason a clone failed, from what git printed.
 * @param {unknown} error
 */
function explain(error) {
	if (!(error instanceof GitError)) return /** @type {Error} */ (error).message;
	const text = error.stderr;
	if (/could not read Username|Authentication failed|Permission denied \(publickey\)|terminal prompts disabled/i.test(text)) return "you need to sign in to this repo (save your GitHub sign-in or SSH key, then try again)";
	if (/not found|does not exist|Could not read from remote/i.test(text)) return "the repo wasn't found, or you don't have access to it";
	if (/Could not resolve host|unable to access/i.test(text)) return "couldn't connect; check your internet connection";
	return text.trim().split("\n").at(-1) ?? "git failed";
}

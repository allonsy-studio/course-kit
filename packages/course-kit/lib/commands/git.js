/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { execFile } from "node:child_process";
import { realpath } from "node:fs/promises";
import { promisify } from "node:util";

const run = promisify(execFile);

/**
 * @typedef {object} GitOptions
 * @property {string} cwd
 * @property {NodeJS.ProcessEnv} [env] added to the process environment
 */

/** A git command that failed, with what git printed. */
export class GitError extends Error {
	/**
	 * @param {string[]} args
	 * @param {string} stderr
	 * @param {number | string | undefined} code
	 */
	constructor(args, stderr, code) {
		super(`git ${args[0]} failed: ${stderr.trim() || `exit code ${code}`}`);
		this.name = "GitError";
		this.args = args;
		this.stderr = stderr;
		this.code = code;
	}
}

/**
 * Runs git without a shell, so no argument is ever interpreted.
 * @param {string[]} args
 * @param {GitOptions} options
 * @returns {Promise<string>} stdout, trimmed
 * @throws {GitError}
 */
export async function git(args, { cwd, env }) {
	try {
		const { stdout } = await run("git", args, { cwd, env: env ? { ...process.env, ...env } : process.env, maxBuffer: 64 * 1024 * 1024 });
		return stdout.trim();
	} catch (error) {
		const failure = /** @type {NodeJS.ErrnoException & { stderr?: string }} */ (error);
		if (failure.code === "ENOENT" && !failure.stderr) throw new Error("Git is not installed. Install it from https://git-scm.com/downloads, then try again.", { cause: error });
		throw new GitError(args, failure.stderr ?? "", failure.code);
	}
}

/** @type {Promise<boolean> | undefined} */
let installed;

/**
 * Whether git is installed. Checked once per process.
 * @returns {Promise<boolean>}
 */
export const hasGit = () =>
	(installed ??= git(["--version"], { cwd: process.cwd() }).then(
		() => true,
		() => false,
	));

/**
 * Whether git knows who is committing. Without a name and email a commit fails, so the kit
 * skips its own commits and says so instead of inventing an author.
 * @param {string} cwd
 */
export async function hasIdentity(cwd) {
	try {
		return Boolean((await git(["config", "user.name"], { cwd })) && (await git(["config", "user.email"], { cwd })));
	} catch {
		return false;
	}
}

/**
 * Whether a folder is the top of its own git repository, not inside another one.
 * @param {string} dir
 */
export async function isRepoRoot(dir) {
	try {
		const top = await git(["rev-parse", "--show-toplevel"], { cwd: dir });
		return (await realpath(top)) === (await realpath(dir));
	} catch {
		return false;
	}
}

/**
 * Whether the repository has at least one commit.
 * @param {string} dir
 */
export async function hasCommits(dir) {
	try {
		await git(["rev-parse", "--verify", "--quiet", "HEAD"], { cwd: dir });
		return true;
	} catch {
		return false;
	}
}

/**
 * Starts a repository on `main` and commits everything in it when git knows the author.
 * @param {string} dir
 * @param {string} message
 * @returns {Promise<{ committed: boolean }>}
 */
export async function initRepo(dir, message) {
	await git(["init", "--quiet", "--initial-branch=main"], { cwd: dir });
	return commitAll(dir, message);
}

/**
 * Commits every change in the repository, if there is any and git knows the author.
 * @param {string} dir
 * @param {string} message
 * @returns {Promise<{ committed: boolean, reason?: "identity" | "clean" }>}
 */
export async function commitAll(dir, message) {
	if (!(await hasIdentity(dir))) return { committed: false, reason: "identity" };
	await git(["add", "--all"], { cwd: dir });
	if (!(await git(["status", "--porcelain"], { cwd: dir }))) return { committed: false, reason: "clean" };
	await git(["commit", "--quiet", "--message", message], { cwd: dir });
	return { committed: true };
}

/**
 * Commits only the named files, leaving any other change in the repository alone. Does nothing
 * when the folder isn't the top of a repository, git doesn't know the author or nothing changed.
 * @param {string} dir
 * @param {string[]} files relative to `dir`
 * @param {string} message
 * @returns {Promise<{ committed: boolean }>}
 */
export async function commitFiles(dir, files, message) {
	if (!(await hasGit()) || !(await isRepoRoot(dir)) || !(await hasIdentity(dir))) return { committed: false };
	await git(["add", "--", ...files], { cwd: dir });
	if (!(await git(["diff", "--cached", "--name-only", "--", ...files], { cwd: dir }))) return { committed: false };
	await git(["commit", "--quiet", "--message", message, "--", ...files], { cwd: dir });
	return { committed: true };
}

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { randomBytes } from "node:crypto";
import { readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "dotenv";
import { git, GitError, hasGit } from "../commands/git.js";
import { Problem } from "./problem.js";

const FILE = ".env";

/**
 * @param {string} root
 * @returns {Promise<string>} empty when there is no .env
 */
const read = (root) =>
	readFile(path.join(root, FILE), "utf8").catch((error) => {
		if (error.code === "ENOENT") return "";
		throw error;
	});

/**
 * Which of these variables have a value in the workspace's .env. Values are never returned.
 * @param {string} root
 * @param {Iterable<string>} names
 */
export async function envSet(root, names) {
	const values = parse(await read(root));
	return [...names].filter((name) => values[name]);
}

/**
 * Whether git would leave .env out of a commit.
 * @param {string} root
 */
async function isIgnored(root) {
	if (!(await hasGit())) return true;
	try {
		await git(["check-ignore", "--quiet", FILE], { cwd: root });
		return true;
	} catch (error) {
		// 1: git would commit it. 128: not a repository, so there is nothing to commit to.
		return !(error instanceof GitError && error.code === 1);
	}
}

/** @param {string} value */
function quote(value) {
	if (/^[\w.+/=:@-]+$/.test(value)) return value;
	const mark = ["'", "`", '"'].find((m) => !value.includes(m)) ?? "'";
	return `${mark}${value}${mark}`;
}

/**
 * Saves keys to the workspace's .env, readable only by the instructor. Other lines stay as they are.
 * @param {string} root
 * @param {Record<string, string>} values by variable name
 * @throws {Problem} when git would commit the file, or a value cannot be stored
 */
export async function saveEnv(root, values) {
	const entries = Object.entries(values);
	if (!entries.length) return;
	if (!(await isIgnored(root))) throw new Problem(409, "The key was not saved, because git would commit it. Add a line with .env to the workspace's .gitignore file, then save again.");
	const before = await read(root);
	let text = before;
	for (const [name, value] of entries) {
		const line = `${name}=${quote(value)}`;
		const lines = text.split("\n");
		const at = lines.findIndex((l) => new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=`).test(l));
		if (at !== -1) lines[at] = line;
		else lines.splice(lines.at(-1) === "" ? -1 : lines.length, 0, line);
		text = lines.join("\n");
	}
	if (!text.endsWith("\n")) text += "\n";
	// Reads the result back, so a key with odd characters or an unusual .env is refused, not mangled.
	const expected = { ...parse(before), ...values };
	const actual = parse(text);
	if (Object.keys(actual).length !== Object.keys(expected).length || Object.entries(expected).some(([name, value]) => actual[name] !== value)) throw new Problem(409, "The key could not be added to the .env file without changing other lines. Add it to the file by hand.");

	const file = await realpath(path.join(root, FILE)).catch(() => path.join(root, FILE));
	const temp = `${file}.${randomBytes(4).toString("hex")}.tmp`;
	try {
		await writeFile(temp, text, { flag: "wx", mode: 0o600 });
		await rename(temp, file);
	} catch (error) {
		await rm(temp, { force: true });
		throw error;
	}
}

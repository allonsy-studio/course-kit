/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { open } from "node:fs/promises";
import path from "node:path";
import { git, hasCommits } from "./git.js";

/**
 * @typedef {object} PrivateFile a file that must not leave this computer
 * @property {string} file path relative to the repository, with `/` separators
 * @property {string} reason
 * @property {boolean} [history] only in an earlier commit, not in the current files
 */

/** The first 16 bytes of every SQLite database. */
const SQLITE_HEADER = Buffer.from("SQLite format 3\0", "latin1");

/** @type {[RegExp, string][]} */
const NAME_RULES = [
	[/\.(db|sqlite3?)(-wal|-shm|-journal)?$/i, "a database file"],
	[/^\.env(\..+)?$/i, "a key file"],
	[/^settings\.local\.json$/i, "this computer's private settings"],
	[/\.(ckbackup|ckbundle)$/i, "a backup or grading bundle"],
];

/** Example key files are safe to share; they hold variable names, not values. */
const SAFE_NAMES = new Set([".env.example", ".env.sample", ".env.template"]);

/** Folder names the private data folder uses, by default `<workspace>-private`. */
const PRIVATE_FOLDER = /(^|\/)(private|[^/]+-private)\//i;

/**
 * Why a path looks private, judged by its name alone.
 * @param {string} file relative path with `/` separators
 * @returns {string | undefined}
 */
export function privateName(file) {
	const base = file.slice(file.lastIndexOf("/") + 1);
	if (SAFE_NAMES.has(base.toLowerCase())) return undefined;
	for (const [pattern, reason] of NAME_RULES) if (pattern.test(base)) return reason;
	if (PRIVATE_FOLDER.test(file)) return "inside a private data folder";
	return undefined;
}

/**
 * Whether a file starts with the SQLite header, whatever it is named.
 * @param {string} file absolute path
 */
async function isDatabase(file) {
	let handle;
	try {
		handle = await open(file, "r");
		const { buffer, bytesRead } = await handle.read(Buffer.alloc(SQLITE_HEADER.length), 0, SQLITE_HEADER.length, 0);
		return bytesRead === SQLITE_HEADER.length && buffer.equals(SQLITE_HEADER);
	} catch {
		return false;
	} finally {
		await handle?.close();
	}
}

/** @param {string} out NUL-separated git output */
const paths = (out) => out.split("\0").filter(Boolean);

/**
 * Finds files a push would send that look like student data or keys: database files (by name
 * and by content), key files, private settings, backups and anything in a private data folder.
 * Covers the files git tracks or would add, and every path ever committed, because a push sends
 * the whole history. A safety net behind keeping private data outside the workspace.
 * @param {string} dir repository folder
 * @returns {Promise<PrivateFile[]>}
 */
export async function findPrivateFiles(dir) {
	const [current, history] = await Promise.all([
		git(["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: dir }).then(paths),
		hasCommits(dir).then((yes) => (yes ? git(["log", "--all", "--diff-filter=A", "--name-only", "-z", "--format="], { cwd: dir }).then(paths) : [])),
	]);
	const now = new Set(current);
	/** @type {Map<string, PrivateFile>} */
	const found = new Map();
	for (const file of new Set([...current, ...history])) {
		const reason = privateName(file);
		if (reason) found.set(file, now.has(file) ? { file, reason } : { file, reason, history: true });
	}
	const unnamed = current.filter((file) => !found.has(file));
	const databases = await Promise.all(unnamed.map((file) => isDatabase(path.join(dir, file))));
	unnamed.forEach((file, i) => databases[i] && found.set(file, { file, reason: "a database file" }));
	return [...found.values()].sort((a, b) => a.file.localeCompare(b.file));
}

/**
 * @typedef {object} ParsedRemote
 * @property {"local" | "github" | "other"} kind
 * @property {string} [host]
 * @property {string} [owner] GitHub only
 * @property {string} [repo] GitHub only
 */

/**
 * Reads a git remote address: a local path, `file:` URL, SSH (`git@host:owner/repo.git`) or HTTPS.
 * @param {string} remote
 * @returns {ParsedRemote}
 */
export function parseRemote(remote) {
	const address = remote.trim();
	if (address.startsWith("file:") || path.isAbsolute(address) || /^\.{1,2}[/\\]/.test(address)) return { kind: "local" };
	let host;
	let rest;
	const scp = /^(?:[^@/\s]+@)?([^:/\s]+):(?!\/)(.+)$/.exec(address);
	if (/^[a-z][a-z0-9+.-]*:\/\//i.test(address)) {
		try {
			const url = new URL(address);
			host = url.hostname;
			rest = url.pathname.slice(1);
		} catch {
			return { kind: "other" };
		}
	} else if (scp) [, host, rest] = scp;
	else return { kind: "other" };
	host = host.toLowerCase();
	const match = /^([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(rest);
	if ((host === "github.com" || host === "www.github.com") && match) return { kind: "github", host: "github.com", owner: match[1], repo: match[2] };
	return { kind: "other", host };
}

/**
 * @typedef {object} Privacy
 * @property {"private" | "public" | "local" | "unverified" | "error"} status
 * @property {string} message
 */

/**
 * Checks that a remote is private before anything is pushed to it. A public GitHub repository is
 * visible without signing in, so the check needs no token; a token in `GH_TOKEN` or `GITHUB_TOKEN`
 * lets it confirm a private one too. Other hosts cannot be checked.
 * @param {string} remote
 * @param {object} [options]
 * @param {typeof fetch} [options.fetch]
 * @param {NodeJS.ProcessEnv} [options.env]
 * @returns {Promise<Privacy>}
 */
export async function checkPrivacy(remote, { fetch = globalThis.fetch, env = process.env } = {}) {
	const parsed = parseRemote(remote);
	if (parsed.kind === "local") return { status: "local", message: "a folder on this computer" };
	if (parsed.kind === "other") return { status: "unverified", message: `course-kit can't check whether a repository on ${parsed.host ?? "that host"} is private` };
	const name = `${parsed.owner}/${parsed.repo}`;
	const token = env.GH_TOKEN || env.GITHUB_TOKEN;
	/** @type {Response} */
	let response;
	try {
		response = await fetch(`https://api.github.com/repos/${encodeURIComponent(parsed.owner ?? "")}/${encodeURIComponent(parsed.repo ?? "")}`, {
			headers: { accept: "application/vnd.github+json", "user-agent": "course-kit", ...(token && { authorization: `Bearer ${token}` }) },
			signal: AbortSignal.timeout(15_000),
		});
	} catch (error) {
		return { status: "error", message: `couldn't reach GitHub to check ${name}: ${/** @type {Error} */ (error).message}` };
	}
	if (response.ok) {
		const body = /** @type {{ private?: boolean }} */ (await response.json());
		return body.private ? { status: "private", message: `${name} is private` } : { status: "public", message: `${name} is public` };
	}
	// Without a token, a private repository and a missing one both answer 404: either way, not public.
	if (response.status === 404) return { status: "private", message: token ? `${name} was not found` : `${name} is not public` };
	return { status: "error", message: `GitHub answered ${response.status} when checking ${name}` };
}

/**
 * Known sync services, by a folder name they use. The `-…` forms are macOS File Provider
 * folders, such as ~/Library/CloudStorage/OneDrive-Personal.
 * @type {[RegExp, string][]}
 */
const SYNC_FOLDERS = [
	[/^dropbox( \(.+\))?$/i, "Dropbox"],
	[/^onedrive( - .+)?$|^onedrive-/i, "OneDrive"],
	[/^(google drive|my drive)$|^googledrive-/i, "Google Drive"],
	[/^(icloud drive|mobile documents)$/i, "iCloud Drive"],
	[/^box( sync)?$/i, "Box"],
	[/^pcloud drive$/i, "pCloud"],
];

/**
 * The sync service a folder sits inside, by name, such as "Dropbox". Syncing can damage an open
 * database and uploads whatever it finds. No check finds every service, so callers say so.
 * @param {string} dir absolute path
 * @returns {string | undefined}
 */
export function syncService(dir) {
	for (const part of path.resolve(dir).split(/[/\\]/)) for (const [pattern, name] of SYNC_FOLDERS) if (pattern.test(part)) return name;
	return undefined;
}

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { chmodSync, closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/** The database file inside the private data folder. */
export const DB_FILE = "private.db";
/** The database and the files SQLite keeps beside it. */
export const DB_FILES = [DB_FILE, `${DB_FILE}-wal`, `${DB_FILE}-shm`];
/** Folder inside the private data folder that holds backups when `backupFolder` is empty. */
export const BACKUP_FOLDER = "backups";

/** SQLite's file locks end with the process, so a crash never leaves the folder locked. */
const LOCK_FILE = ".lock.db";
const JOURNAL = ".restore-journal.json";
export const SNAPSHOT_PREFIX = ".snapshot-";
export const STAGING_PREFIX = ".restore-";
export const REPLACED_PREFIX = ".before-restore-";
const REPLACED_NAME = /^\.before-restore-(\d{4}-\d{2}-\d{2})T(\d{2}-\d{2}-\d{2})Z(?:-\d+)?$/;

const SYSTEM_FILES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

/**
 * Whether the operating system made this file, so it holds nothing of the instructor's.
 * @param {string} name
 */
export const isSystemFile = (name) => SYSTEM_FILES.has(name);

/**
 * Whether the kit made this entry at the top of the private data folder for its own use.
 * @param {string} name
 */
export const isKitEntry = (name) => name.startsWith(LOCK_FILE) || [SNAPSHOT_PREFIX, STAGING_PREFIX, REPLACED_PREFIX].some((prefix) => name.startsWith(prefix));

/**
 * Makes a folder readable only by the instructor's account. Ignored on Windows.
 * @param {string} folder
 */
export function makePrivate(folder) {
	mkdirSync(folder, { recursive: true, mode: 0o700 });
	chmodSync(folder, 0o700);
}

/**
 * Removes readable copies a crash left behind: database snapshots and half-made restores. Only
 * safe when nothing else has the folder open, and after {@link undoSwap}.
 * @param {string} folder
 */
export function removeLeftovers(folder) {
	for (const name of readdirSync(folder)) if (name.startsWith(SNAPSHOT_PREFIX) || name.startsWith(STAGING_PREFIX)) rmSync(path.join(folder, name), { recursive: true, force: true });
}

/**
 * Data that restores replaced, newest first. Each is a full, readable copy, so the instructor
 * should be able to see them and delete them with {@link deleteReplaced}.
 * @param {string} folder the private data folder
 * @returns {{ name: string, replacedAt: string }[]} `replacedAt` is ISO 8601
 */
export const listReplaced = (folder) =>
	readdirSync(folder)
		.flatMap((name) => {
			const match = REPLACED_NAME.exec(name);
			return match ? [{ name, replacedAt: `${match[1]}T${match[2].replaceAll("-", ":")}Z` }] : [];
		})
		.sort((a, b) => (a.name < b.name ? 1 : -1));

/**
 * Deletes one copy that {@link listReplaced} lists. This cannot be undone.
 * @param {string} folder the private data folder
 * @param {string} name
 */
export function deleteReplaced(folder, name) {
	if (!listReplaced(folder).some((copy) => copy.name === name)) throw new Error(`${name} is not a copy that a restore kept in ${folder}.`);
	rmSync(path.join(folder, name), { recursive: true });
}

/**
 * Flushes a folder's own entries to disk. Windows cannot open a folder and does not need this.
 * @param {string} folder
 */
function syncFolder(folder) {
	if (process.platform === "win32") return;
	const fd = openSync(folder, "r");
	try {
		fsyncSync(fd);
	} finally {
		closeSync(fd);
	}
}

/** @param {unknown} error */
const isBusy = (error) => (Number(/** @type {{ errcode?: number }} */ (error).errcode) & 0xff) === 5;

/**
 * @typedef {object} FolderLock
 * @property {() => void} release
 */

/**
 * Marks the folder as in use, so a restore cannot replace it. Any number of stores can share it.
 * @param {string} folder
 * @param {{ readOnly?: boolean, whenAlone?: () => void }} [options] `whenAlone` runs first if nothing else has the folder open
 * @returns {FolderLock}
 * @throws {Error} while a restore is running
 */
export function shareFolder(folder, { readOnly = false, whenAlone } = {}) {
	const file = path.join(folder, LOCK_FILE);
	if (readOnly && !existsSync(file)) return { release() {} };
	const db = new DatabaseSync(file, { readOnly, timeout: 0 });
	try {
		if (!readOnly && beginAlone(db)) {
			whenAlone?.();
			db.exec("COMMIT");
		}
		db.exec("PRAGMA busy_timeout = 5000; BEGIN");
		db.prepare("SELECT COUNT(*) FROM sqlite_schema").get();
		return { release: () => db.close() };
	} catch (error) {
		db.close();
		if (isBusy(error)) throw new Error(`A backup is being restored into ${folder}. Try again when it finishes.`, { cause: error });
		throw error;
	}
}

/**
 * Takes the folder for a restore.
 * @param {string} folder
 * @returns {FolderLock}
 * @throws {Error} while any store in the folder is open
 */
export function claimFolder(folder) {
	const db = new DatabaseSync(path.join(folder, LOCK_FILE), { timeout: 0 });
	if (beginAlone(db)) return { release: () => db.close() };
	db.close();
	throw new Error(`The private store in ${folder} is open. Close the dashboard and anything else using it, then restore again.`);
}

/**
 * @param {DatabaseSync} db
 * @returns {boolean} false when another connection holds the lock
 */
function beginAlone(db) {
	try {
		db.exec("BEGIN EXCLUSIVE");
		// A lock on an empty file is not kept, so it needs one page.
		db.exec("CREATE TABLE IF NOT EXISTS held (by TEXT)");
		return true;
	} catch (error) {
		if (isBusy(error)) return false;
		throw error;
	}
}

/**
 * @typedef {object} Swap a restore's file moves, written to disk before the first one
 * @property {string} staging folder name that holds the restored entries
 * @property {string} previous folder name the current entries move to
 * @property {string[]} out entries to move from the folder to `previous`
 * @property {string[]} in entries to move from `staging` to the folder
 */

/**
 * Swaps the folder's entries for restored ones: all of them, or none. Needs {@link claimFolder}.
 * @param {string} folder
 * @param {Swap} swap
 */
export function swapEntries(folder, swap) {
	const journal = path.join(folder, JOURNAL);
	writeFileSync(journal, JSON.stringify(swap), { mode: 0o600, flush: true });
	syncFolder(folder);
	try {
		mkdirSync(path.join(folder, swap.previous), { recursive: true, mode: 0o700 });
		for (const name of swap.out) renameSync(path.join(folder, name), path.join(folder, swap.previous, name));
		for (const name of swap.in) renameSync(path.join(folder, swap.staging, name), path.join(folder, name));
		syncFolder(folder);
	} catch (error) {
		undoSwap(folder);
		throw error;
	}
	rmSync(journal);
	syncFolder(folder);
}

/**
 * Puts everything back after a restore that stopped partway. Safe to repeat, and does nothing
 * when no restore was interrupted.
 * @param {string} folder
 */
export function undoSwap(folder) {
	if (!swapInterrupted(folder)) return;
	const journal = path.join(folder, JOURNAL);
	/** @type {Swap} */
	let swap;
	try {
		swap = JSON.parse(readFileSync(journal, "utf8"));
	} catch {
		// The journal is on disk in full before anything moves, so a partial one means nothing moved.
		rmSync(journal);
		return;
	}
	const { staging, previous } = swap;
	for (const name of swap.in) {
		const [here, staged] = [path.join(folder, name), path.join(folder, staging, name)];
		if (existsSync(here) && !existsSync(staged)) renameSync(here, staged);
	}
	for (const name of swap.out) {
		const kept = path.join(folder, previous, name);
		if (existsSync(kept)) renameSync(kept, path.join(folder, name));
	}
	syncFolder(folder);
	rmSync(journal);
	rmSync(path.join(folder, previous), { recursive: true, force: true });
}

/** @param {string} folder */
export const swapInterrupted = (folder) => existsSync(path.join(folder, JOURNAL));

/**
 * Whether the folder holds anything besides a database, such as student files or backups. A
 * missing private.db beside these was lost, not never made.
 * @param {string} folder
 */
export const holdsOtherData = (folder) =>
	readdirSync(folder, { withFileTypes: true }).some((entry) => {
		if (isSystemFile(entry.name) || entry.name === DB_FILE) return false;
		if (isKitEntry(entry.name)) return entry.name.startsWith(REPLACED_PREFIX);
		return !entry.isDirectory() || readdirSync(path.join(folder, entry.name), { recursive: true, withFileTypes: true }).some((e) => !e.isDirectory() && !isSystemFile(e.name));
	});

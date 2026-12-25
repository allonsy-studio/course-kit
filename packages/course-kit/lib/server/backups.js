/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { existsSync } from "node:fs";
import { mkdir, readdir, rm, rmdir, stat } from "node:fs/promises";
import path from "node:path";
import { BACKUP_EXTENSION, backupFolder, createBackup, readBackupHeader, restoreBackup, WrongPassphraseError } from "../private/backup.js";
import { passphraseProblem } from "../private/passphrase.js";
import { privatePlugins } from "../private/plugins.js";
import { openPrivateStore, privateFolder } from "../private/store.js";
import { invalid, Problem } from "./problem.js";
import { shortPath } from "./setup.js";

/** @typedef {import("./context.js").Context} Context */
/** @typedef {import("../workspace/types.js").Workspace} Workspace */

/**
 * @typedef {object} BackupEntry
 * @property {string} id the file name
 * @property {string} takenAt ISO 8601
 * @property {number} bytes
 * @property {true} [damaged] only its student files can be restored
 * @property {string} [problem] why it cannot be restored
 */

/**
 * @param {string} folder
 * @param {string} name
 * @returns {Promise<BackupEntry>}
 */
async function describe(folder, name) {
	const file = path.join(folder, name);
	const { size, mtime } = await stat(file);
	try {
		const { createdAt, damaged } = await readBackupHeader(file);
		return { id: name, takenAt: createdAt, bytes: size, ...(damaged && { damaged }) };
	} catch (error) {
		return { id: name, takenAt: mtime.toISOString(), bytes: size, problem: /** @type {Error} */ (error).message };
	}
}

/**
 * Backup file names in a folder.
 * @param {string} folder
 */
async function backupNames(folder) {
	try {
		return (await readdir(folder, { withFileTypes: true })).filter((e) => e.isFile() && e.name.endsWith(BACKUP_EXTENSION)).map((e) => e.name);
	} catch (error) {
		if (/** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT") return [];
		throw error;
	}
}

/**
 * Where backups go and the ones there now, newest first.
 * @param {Workspace} workspace
 * @returns {Promise<{ location: string | null, problem?: string, recent: BackupEntry[] }>}
 */
export async function listBackups(workspace) {
	let folder;
	try {
		folder = backupFolder(workspace);
	} catch (error) {
		return { location: null, problem: /** @type {Error} */ (error).message, recent: [] };
	}
	try {
		const recent = await Promise.all((await backupNames(folder)).map((name) => describe(folder, name)));
		return { location: shortPath(folder), recent: recent.sort((a, b) => b.takenAt.localeCompare(a.takenAt)) };
	} catch {
		return { location: shortPath(folder), problem: `${shortPath(folder)} could not be read. Check that the drive is connected and that you can open the folder.`, recent: [] };
	}
}

/**
 * Backs up the private data folder. The passphrase is used once and never stored.
 * @param {Context} context
 * @param {string} passphrase
 */
export async function backUp({ workspace, set }, passphrase) {
	const weak = passphraseProblem(passphrase);
	if (weak) throw invalid({ passphrase: weak });
	const store = openPrivateStore({ folder: privateFolder(workspace), plugins: privatePlugins(set.plugins) });
	try {
		const { file, header, skipped } = await createBackup(store, { passphrase, to: backupFolder(workspace), workspace });
		return { backup: await describe(path.dirname(file), path.basename(file)), check: header.check, skipped };
	} finally {
		store.close();
	}
}

/**
 * The day on this computer's calendar, as YYYY-MM-DD.
 * @param {string} iso
 */
function localDate(iso) {
	const date = new Date(iso);
	return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

/**
 * Makes a new folder beside the private data folder for a restored copy.
 * @param {string} beside
 * @param {string} date YYYY-MM-DD
 */
async function restoreFolder(beside, date) {
	for (let n = 1; ; n++) {
		const folder = `${beside}-restored-${date}${n === 1 ? "" : `-${n}`}`;
		if (existsSync(folder)) continue;
		await mkdir(folder, { recursive: true, mode: 0o700 });
		return folder;
	}
}

/**
 * Restores a backup into a new folder beside the current data, which stays as it is. A backup of a
 * damaged database gives back its student files only.
 * @param {Context} context
 * @param {string} id file name from {@link listBackups}
 * @param {string} passphrase
 */
export async function restore({ workspace, set }, id, passphrase) {
	const backups = backupFolder(workspace);
	if (!(await backupNames(backups)).includes(id)) throw new Problem(404, "That backup is no longer in the backup folder.");
	if (!passphrase) throw invalid({ passphrase: "Enter the backup's passphrase." });
	const file = path.join(backups, id);
	const { createdAt, damaged } = await readBackupHeader(file);
	const folder = await restoreFolder(privateFolder(workspace), localDate(createdAt));
	try {
		const { previous, pluginsOff } = await restoreBackup(file, { passphrase, folder, plugins: privatePlugins(set.plugins), filesOnly: Boolean(damaged) });
		// The folder was new, so nothing was replaced.
		await rmdir(previous);
		return { folder: shortPath(folder), filesOnly: Boolean(damaged), pluginsOff };
	} catch (error) {
		await rm(folder, { recursive: true, force: true });
		if (error instanceof WrongPassphraseError) throw invalid({ passphrase: error.message });
		throw error;
	}
}

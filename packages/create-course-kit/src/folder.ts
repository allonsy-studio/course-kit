/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";

/** Files an operating system drops in folders on its own; they don't make a folder "used". */
const SYSTEM_FILES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

export interface PreparedFolder {
	dir: string;
	/** True when this run made the folder, so a failed setup can remove it. */
	created: boolean;
}

/**
 * Makes the workspace folder, or accepts an existing empty one. Never uses a folder that has
 * files in it, so nothing is ever written over.
 * @param dir absolute path
 * @throws {Error} when the folder has files, or the path is a file
 */
export async function prepareFolder(dir: string): Promise<PreparedFolder> {
	let entries: string[];
	try {
		entries = await readdir(dir);
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code === "ENOENT") {
			await mkdir(dir, { recursive: true });
			return { dir, created: true };
		}
		if (code === "ENOTDIR") throw new Error(`${dir} is a file. Choose a folder name.`, { cause: error });
		throw error;
	}
	const used = entries.filter((name) => !SYSTEM_FILES.has(name));
	if (used.length) throw new Error(`${dir} already has files in it (${used.slice(0, 3).join(", ")}${used.length > 3 ? ", …" : ""}). Choose a new or empty folder; course-kit never writes over files.`);
	return { dir, created: false };
}

/**
 * Undoes a failed setup: removes the folder if this run made it, or empties it again if it was
 * empty before. System files that were already there are kept.
 * @param folder
 */
export async function undoFolder({ dir, created }: PreparedFolder): Promise<void> {
	if (created) {
		await rm(dir, { recursive: true, force: true });
		return;
	}
	const entries = await readdir(dir);
	await Promise.all(entries.filter((name) => !SYSTEM_FILES.has(name)).map((name) => rm(path.join(dir, name), { recursive: true, force: true })));
}

/**
 * An npm package name from a folder name: lowercase letters, digits and hyphens.
 * @param dir
 */
export function packageName(dir: string): string {
	const name = path
		.basename(dir)
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 214);
	return name || "course-kit-workspace";
}

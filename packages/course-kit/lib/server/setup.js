/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import os from "node:os";
import { syncService } from "../commands/safety.js";
import { privateFolder } from "../private/store.js";

/** @typedef {import("../workspace/types.js").Workspace} Workspace */

/**
 * A path as people write it, with `~` for the home folder.
 * @param {string} folder
 */
export function shortPath(folder) {
	const home = os.homedir();
	return folder === home || folder.startsWith(`${home}/`) || folder.startsWith(`${home}\\`) ? `~${folder.slice(home.length)}` : folder;
}

/**
 * The most of these that any one record has.
 * @template T
 * @param {T[]} records
 * @param {number} total
 * @param {(record: T) => unknown[]} values one per required field; empty ones do not count
 */
const best = (records, total, values) => ({ filled: Math.max(0, ...records.map((r) => values(r).filter(Boolean).length)), total });

/**
 * How far each of Welcome's three forms has got, counting only what a workspace file can hold and
 * nothing works without. The furthest institution and course count.
 * @param {Workspace} workspace
 */
export function setupStatus(workspace) {
	return {
		steps: [
			{ key: "details", filled: workspace.config.name?.trim() ? 1 : 0, total: 1 },
			{ key: "institution", ...best(workspace.institutions, 4, (i) => [i.name, i.timezone, i.lms?.length, i.terms?.length]) },
			{ key: "course", ...best(workspace.courses, 3, (c) => [c.data.title, c.offerings.length, c.offerings.some((o) => o.data.meetingTimes?.length)]) },
		],
		warnings: syncWarnings(workspace),
	};
}

/**
 * Folders that a sync service would copy, which can damage an open database and sends student data
 * to the service.
 * @param {Workspace} workspace
 * @returns {{ kind: "cloud-sync", what: "workspace" | "private-data", service: string, folder: string }[]}
 */
export function syncWarnings(workspace) {
	/** @type {ReturnType<typeof syncWarnings>} */
	const out = [];
	const check = (/** @type {"workspace" | "private-data"} */ what, /** @type {string} */ folder) => {
		const service = syncService(folder);
		if (service) out.push({ kind: "cloud-sync", what, service, folder: shortPath(folder) });
	};
	check("workspace", workspace.root);
	try {
		check("private-data", privateFolder(workspace));
	} catch {
		// Settings shows why the folder cannot be used.
	}
	return out;
}

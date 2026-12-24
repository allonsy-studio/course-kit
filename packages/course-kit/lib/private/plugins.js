/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DDL } from "./committed.js";
import { readMigrations } from "./migrations.js";

/** @typedef {import("../plugin-api/types.js").LoadedPlugin} LoadedPlugin */
/** @typedef {import("./store.js").CommittedTable} CommittedTable */
/** @typedef {import("./store.js").PrivatePlugin} PrivatePlugin */

/**
 * What enabled plugins add to the private store, ready for `openPrivateStore({ plugins })`.
 * Check names get the plugin ID in front, such as "grading:score criterion".
 * @param {readonly LoadedPlugin[]} plugins from `loadPlugins`
 * @returns {PrivatePlugin[]}
 */
export const privatePlugins = (plugins) =>
	plugins
		.filter(({ definition: d }) => d.migrations || d.committed || d.checks)
		.map(({ name, dir, manifest, definition: d }) => ({
			owner: name,
			...(d.migrations && { migrations: readMigrations(path.resolve(dir, d.migrations)) }),
			...(d.committed && { committed: d.committed }),
			...(d.checks && { checks: d.checks.map((check) => ({ ...check, name: `${manifest.id}:${check.name}` })) }),
		}));

/**
 * Problems with a plugin's committed tables, found by creating them in a scratch in-memory
 * database, so faulty SQL is caught when the plugin loads and not when the store opens.
 * @param {string} id plugin ID
 * @param {Record<string, CommittedTable>} committed
 * @returns {string[]} empty when they can be used
 */
export function checkCommittedTables(id, committed) {
	const prefix = `${id.replaceAll("-", "_")}_`;
	/** @type {string[]} */
	const out = [];
	const db = new DatabaseSync(":memory:");
	try {
		db.exec("ATTACH ':memory:' AS c");
		db.exec(DDL);
		const tables = () => /** @type {{ at: string }[]} */ (db.prepare("SELECT 'main.' || name AS at FROM main.sqlite_schema WHERE type <> 'index' UNION ALL SELECT 'c.' || name FROM c.sqlite_schema WHERE type <> 'index'").all()).map((row) => row.at);
		for (const [name, { columns, sql }] of Object.entries(committed)) {
			if (!name.startsWith(prefix) || !/^[a-z0-9_]+$/.test(name)) {
				out.push(`committed table "${name}" must be lowercase and start with "${prefix}"`);
				continue;
			}
			const before = new Set(tables());
			try {
				db.exec(sql);
			} catch (error) {
				out.push(`committed table "${name}" could not be created: ${/** @type {Error} */ (error).message}`);
				continue;
			}
			const added = tables().filter((at) => !before.has(at));
			if (added.length !== 1 || added[0] !== `c.${name}`) {
				out.push(`the SQL for committed table "${name}" must create c.${name} and no other table`);
				continue;
			}
			const actual = db.prepare(`PRAGMA c.table_info(${name})`).all().map((column) => /** @type {string} */ (column.name));
			if (actual.toSorted().join() !== columns.toSorted().join()) out.push(`committed table "${name}" lists the columns ${columns.join(", ")}, but its SQL creates ${actual.join(", ")}`);
		}
	} finally {
		db.close();
	}
	return out;
}

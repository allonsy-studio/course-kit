/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** @typedef {import("node:sqlite").DatabaseSync} DatabaseSync */

/**
 * @typedef {object} Migration one numbered SQL step
 * @property {number} version 1, 2, 3… with no gaps
 * @property {string} name
 * @property {string} sql
 */

/**
 * @typedef {object} MigrationSet the migrations one owner adds to the private store
 * @property {string} owner "core", or a plugin's package name
 * @property {Migration[]} migrations
 */

/** @typedef {{ owner: string, version: number, name: string }} Applied */

/** A migration file name, such as `0001-initial.sql`. */
const FILE = /^(\d{4})-([a-z0-9-]+)\.sql$/;

/** The bookkeeping table. Not a migration, so it exists before any migration runs. */
const LEDGER = `CREATE TABLE IF NOT EXISTS schema_migration (
	owner TEXT NOT NULL,
	version INTEGER NOT NULL,
	name TEXT NOT NULL,
	checksum TEXT NOT NULL,
	applied_at TEXT NOT NULL,
	PRIMARY KEY (owner, version)
) STRICT`;

/**
 * Reads numbered `.sql` files from a folder, in order. Plugins call this for their own folder.
 * @param {string | URL} folder
 * @returns {Migration[]}
 * @throws {Error} on a gap or a repeated number
 */
export function readMigrations(folder) {
	const dir = folder instanceof URL ? fileURLToPath(folder) : folder;
	const migrations = readdirSync(dir)
		.flatMap((file) => {
			const match = FILE.exec(file);
			return match ? [{ version: Number(match[1]), name: match[2], sql: readFileSync(path.join(dir, file), "utf8") }] : [];
		})
		.sort((a, b) => a.version - b.version);
	migrations.forEach((m, i) => {
		if (m.version !== i + 1) throw new Error(`Migration ${String(i + 1).padStart(4, "0")} is missing or repeated in ${dir}.`);
	});
	return migrations;
}

/**
 * Migration sets from the plugin API's `collectContributions(plugins).migrations`, keyed by
 * each plugin's package name.
 * @param {{ plugin: { name: string }, dir: string }[]} contributed
 * @returns {MigrationSet[]}
 */
export const pluginMigrations = (contributed) => contributed.map(({ plugin, dir }) => ({ owner: plugin.name, migrations: readMigrations(dir) }));

/** @type {MigrationSet | undefined} */
let core;

/** The kit's own migrations. */
export const coreMigrations = () => (core ??= { owner: "core", migrations: readMigrations(new URL("./migrations/", import.meta.url)) });

/**
 * A checksum that ignores line endings, so a checkout with CRLF matches.
 * @param {string} sql
 */
const checksum = (sql) => createHash("sha256").update(sql.replaceAll("\r\n", "\n")).digest("hex");

/**
 * Brings the database up to date. Each migration runs in its own transaction with its ledger
 * row, so a failure leaves the database at the last good step.
 * @param {DatabaseSync} db
 * @param {MigrationSet[]} sets core first, then plugins
 * @param {{ now?: () => string }} [options]
 * @returns {Applied[]} the migrations this call applied
 * @throws {Error} when an applied migration was edited, or the database is newer than this code
 */
export function migrate(db, sets, { now = () => new Date().toISOString() } = {}) {
	db.exec(LEDGER);
	const done = db.prepare("SELECT version, checksum FROM schema_migration WHERE owner = ? ORDER BY version");
	const record = db.prepare("INSERT INTO schema_migration (owner, version, name, checksum, applied_at) VALUES (?, ?, ?, ?, ?)");
	/** @type {Applied[]} */
	const applied = [];
	for (const { owner, migrations } of sets) {
		const known = new Map(migrations.map((m) => [m.version, m]));
		const rows = /** @type {{ version: number, checksum: string }[]} */ (done.all(owner));
		for (const row of rows) {
			const m = known.get(row.version);
			if (!m) throw new Error(`private.db has ${owner} migration ${row.version}, which this version of course-kit does not know. It was made by a newer version; update course-kit before opening it.`);
			if (checksum(m.sql) !== row.checksum) throw new Error(`${owner} migration ${row.version} (${m.name}) changed after it was applied. Add a new migration instead of editing an old one.`);
		}
		const last = rows.at(-1)?.version ?? 0;
		for (const m of migrations) {
			if (m.version <= last) continue;
			db.exec("BEGIN IMMEDIATE");
			try {
				db.exec(m.sql);
				record.run(owner, m.version, m.name, checksum(m.sql), now());
				db.exec("COMMIT");
			} catch (error) {
				db.exec("ROLLBACK");
				throw new Error(`${owner} migration ${m.version} (${m.name}) failed: ${/** @type {Error} */ (error).message}`, { cause: error });
			}
			applied.push({ owner, version: m.version, name: m.name });
		}
	}
	return applied;
}

/**
 * The latest applied version for each owner.
 * @param {DatabaseSync} db
 * @returns {Record<string, number>}
 */
export function schemaVersions(db) {
	db.exec(LEDGER);
	const rows = /** @type {{ owner: string, version: number }[]} */ (db.prepare("SELECT owner, MAX(version) AS version FROM schema_migration GROUP BY owner ORDER BY owner").all());
	return Object.fromEntries(rows.map((r) => [r.owner, r.version]));
}

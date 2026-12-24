/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { chmodSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { settingDefaults } from "../workspace/settings.js";
import { coreMigrations, migrate, schemaVersions } from "./migrations.js";

/** @typedef {import("node:sqlite").SQLInputValue} SQLInputValue */
/** @typedef {import("node:sqlite").StatementSync} StatementSync */
/** @typedef {import("../workspace/types.js").Workspace} Workspace */
/** @typedef {import("./migrations.js").Applied} Applied */
/** @typedef {import("./migrations.js").Migration} Migration */

/**
 * @typedef {object} LinkCheck a query that returns nothing when all is well
 * @property {"link"} [kind]
 * @property {string} name
 * @property {string[]} needs committed tables it reads; skipped until all are loaded
 * @property {"error" | "warning"} severity
 * @property {string} sql returns `at` (a JSON pointer into private.db) and `message`, which names record IDs only
 */

/**
 * @typedef {object} FileCheck a query for every student file a table names. The kit reports an
 * error for a path outside the private data folder and a warning for a missing file.
 * @property {"file"} kind
 * @property {string} name
 * @property {string[]} needs committed tables it reads; skipped until all are loaded
 * @property {string} sql returns `at` (a JSON pointer into private.db) and `path`, relative to the private data folder
 */

/** @typedef {LinkCheck | FileCheck} CrossCheck */

/**
 * @typedef {object} CommittedTable a table in the `c` schema for committed records
 * @property {string[]} columns every column, in the order rows are filled
 * @property {string} sql creates `c.<name>`, and any indexes on it
 */

/**
 * @typedef {object} PrivatePlugin what a plugin adds to the private store
 * @property {string} owner the plugin's package name
 * @property {Migration[]} [migrations] numbered SQL for its own tables
 * @property {Record<string, CommittedTable>} [committed] its tables in the `c` schema, by name
 * @property {CrossCheck[]} [checks] links its tables must keep, run by checkPrivateStore
 */

/** The database file inside the private data folder. */
export const DB_FILE = "private.db";

/** Only the instructor's account may read the folder and database. Ignored on Windows. */
const FOLDER_MODE = 0o700;
const FILE_MODE = 0o600;

/**
 * Expands a leading `~` to the home folder.
 * @param {string} value
 */
export const expandHome = (value) => (value === "~" || value.startsWith("~/") || value.startsWith("~\\") ? path.join(os.homedir(), value.slice(1)) : value);

/**
 * Whether `child` is `parent` or inside it.
 * @param {string} parent
 * @param {string} child
 */
export const within = (parent, child) => {
	const rel = path.relative(parent, child);
	return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
};

/**
 * The private data folder for a workspace, from `privateDataFolder` in settings.local.json.
 * @param {Workspace} workspace
 * @returns {string} absolute path
 * @throws {Error} when the folder is inside the workspace or a course, where git could commit it
 */
export function privateFolder(workspace) {
	const value = /** @type {string} */ (workspace.machine.privateDataFolder ?? settingDefaults().privateDataFolder);
	const folder = path.resolve(workspace.root, expandHome(value));
	const exposed = [workspace.root, ...workspace.courses.map((c) => c.dir)].find((dir) => within(dir, folder));
	if (exposed) throw new Error(`The private data folder ${folder} is inside ${exposed}, where git could commit student data. Choose a folder outside the workspace in settings.local.json (privateDataFolder).`);
	return folder;
}

/**
 * @typedef {object} OpenOptions
 * @property {string} folder the private data folder; created if missing
 * @property {PrivatePlugin[]} [plugins] what enabled plugins add: migrations, committed tables and checks
 * @property {boolean} [readOnly] open without migrating or writing
 */

/**
 * The private store: student data in `private.db`, one SQLite file on this computer. All calls
 * are synchronous; SQLite answers from local disk in well under a millisecond for typical queries.
 */
export class PrivateStore {
	/** @type {DatabaseSync} */
	#db;
	/** @type {Map<string, StatementSync>} */
	#statements = new Map();
	#depth = 0;

	/**
	 * Use {@link openPrivateStore}.
	 * @param {DatabaseSync} db
	 * @param {string} folder
	 * @param {Applied[]} applied
	 * @param {PrivatePlugin[]} [plugins]
	 * @param {boolean} [readOnly]
	 */
	constructor(db, folder, applied, plugins = [], readOnly = false) {
		this.#db = db;
		/** The private data folder. */
		this.folder = folder;
		/** The database file. */
		this.file = path.join(folder, DB_FILE);
		/** Migrations applied when this store was opened. */
		this.applied = applied;
		/** The plugins this store was opened with. */
		this.plugins = plugins;
		/** Whether the store was opened read-only. */
		this.readOnly = readOnly;
		/** Committed tables loaded into the `c` schema, by name. */
		this.loaded = new Set();
	}

	/** The open database, for plugins that need what this class does not wrap. */
	get db() {
		return this.#db;
	}

	/** Whether the database is open. */
	get isOpen() {
		return this.#db.isOpen;
	}

	/** The latest applied migration for each owner. */
	get versions() {
		return schemaVersions(this.#db);
	}

	/**
	 * A prepared statement, cached by its SQL text.
	 * @param {string} sql
	 * @returns {StatementSync}
	 */
	prepare(sql) {
		let statement = this.#statements.get(sql);
		if (!statement) {
			statement = this.#db.prepare(sql);
			this.#statements.set(sql, statement);
		}
		return statement;
	}

	/**
	 * Every row a query returns.
	 * @template [T=Record<string, unknown>]
	 * @param {string} sql
	 * @param {...(SQLInputValue | Record<string, SQLInputValue>)} params positional values, or one object of named values
	 * @returns {T[]}
	 */
	all(sql, ...params) {
		return /** @type {T[]} */ (this.prepare(sql).all(.../** @type {SQLInputValue[]} */ (params)));
	}

	/**
	 * The first row a query returns.
	 * @template [T=Record<string, unknown>]
	 * @param {string} sql
	 * @param {...(SQLInputValue | Record<string, SQLInputValue>)} params
	 * @returns {T | undefined}
	 */
	get(sql, ...params) {
		return /** @type {T | undefined} */ (this.prepare(sql).get(.../** @type {SQLInputValue[]} */ (params)));
	}

	/**
	 * Runs a statement that changes data.
	 * @param {string} sql
	 * @param {...(SQLInputValue | Record<string, SQLInputValue>)} params
	 */
	run(sql, ...params) {
		return this.prepare(sql).run(.../** @type {SQLInputValue[]} */ (params));
	}

	/**
	 * Runs `fn` in a transaction: all of its writes land, or none do. Nested calls use savepoints.
	 * @template T
	 * @param {() => T} fn synchronous
	 * @returns {T}
	 */
	transaction(fn) {
		const name = `sp${this.#depth}`;
		this.#db.exec(this.#depth === 0 ? "BEGIN IMMEDIATE" : `SAVEPOINT ${name}`);
		this.#depth++;
		try {
			const result = fn();
			if (result instanceof Promise) throw new TypeError("transaction() takes a synchronous function. Await before the transaction, not inside it.");
			this.#depth--;
			this.#db.exec(this.#depth === 0 ? "COMMIT" : `RELEASE ${name}`);
			return result;
		} catch (error) {
			this.#depth--;
			this.#db.exec(this.#depth === 0 ? "ROLLBACK" : `ROLLBACK TO ${name}; RELEASE ${name}`);
			throw error;
		}
	}

	/** Closes the database, letting SQLite tidy its query planner statistics first. */
	close() {
		if (!this.#db.isOpen) return;
		this.#statements.clear();
		if (!this.readOnly && !this.#db.isTransaction) this.#db.exec("PRAGMA optimize");
		this.#db.close();
	}

	[Symbol.dispose]() {
		this.close();
	}
}

/**
 * Opens the private store, creating the folder and database on first use and applying any
 * pending migrations.
 * @param {OpenOptions} options
 * @returns {PrivateStore}
 */
export function openPrivateStore({ folder, plugins = [], readOnly = false }) {
	if (!readOnly) mkdirSync(folder, { recursive: true, mode: FOLDER_MODE });
	const file = path.join(folder, DB_FILE);
	const db = new DatabaseSync(file, { readOnly, timeout: 5000, enableForeignKeyConstraints: true, defensive: true });
	try {
		if (readOnly) return new PrivateStore(db, folder, [], plugins, true);
		chmodSync(file, FILE_MODE);
		// WAL lets the dashboard read while a write is in progress; NORMAL is durable in WAL mode.
		db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;");
		const sets = plugins.filter((p) => p.migrations?.length).map((p) => ({ owner: p.owner, migrations: /** @type {Migration[]} */ (p.migrations) }));
		return new PrivateStore(db, folder, migrate(db, [coreMigrations(), ...sets]), plugins);
	} catch (error) {
		db.close();
		throw error;
	}
}

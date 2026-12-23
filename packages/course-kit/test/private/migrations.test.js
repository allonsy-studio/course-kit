/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { coreMigrations, migrate, pluginMigrations, readMigrations, schemaVersions } from "../../lib/private/migrations.js";
import { tempDir } from "./helpers.js";

const plugin = (/** @type {string[]} */ ...sql) => ({ owner: "@allons-y/course-kit-grading", migrations: sql.map((s, i) => ({ version: i + 1, name: `step-${i + 1}`, sql: s })) });

describe("readMigrations", () => {
	it("reads numbered files in order and ignores everything else", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "0002-second.sql"), "SELECT 2;");
		await writeFile(path.join(dir, "0001-first.sql"), "SELECT 1;");
		await writeFile(path.join(dir, "README.md"), "notes");
		expect(readMigrations(dir)).toEqual([
			{ version: 1, name: "first", sql: "SELECT 1;" },
			{ version: 2, name: "second", sql: "SELECT 2;" },
		]);
	});

	it("rejects a gap or a repeated number", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "0001-first.sql"), "");
		await writeFile(path.join(dir, "0003-third.sql"), "");
		expect(() => readMigrations(dir)).toThrow(/Migration 0002 is missing or repeated/);
	});

});

describe("pluginMigrations", () => {
	it("reads each contributed folder under the plugin's package name", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "0001-badges.sql"), "CREATE TABLE example_badge (id TEXT) STRICT;");
		expect(pluginMigrations([{ plugin: { name: "@example/badges" }, dir }])).toEqual([{ owner: "@example/badges", migrations: [{ version: 1, name: "badges", sql: "CREATE TABLE example_badge (id TEXT) STRICT;" }] }]);
	});
});

describe("migrate", () => {
	it("applies core, then a plugin's migrations, and records them", () => {
		const db = new DatabaseSync(":memory:");
		const applied = migrate(db, [coreMigrations(), plugin("CREATE TABLE rubric_cache (id TEXT PRIMARY KEY) STRICT;")], { now: () => "2027-01-01T00:00:00Z" });
		expect(applied.map((a) => `${a.owner}#${a.version}`)).toEqual(["core#1", "@allons-y/course-kit-grading#1"]);
		expect(schemaVersions(db)).toEqual({ "@allons-y/course-kit-grading": 1, core: 1 });
	});

	it("leaves the database at the last good step when a migration fails", () => {
		const db = new DatabaseSync(":memory:");
		expect(() => migrate(db, [plugin("CREATE TABLE a (x INTEGER) STRICT;", "CREATE TABLE b (x INTEGER); INSERT INTO nowhere VALUES (1);")])).toThrow(/migration 2 \(step-2\) failed: no such table: nowhere/);
		expect(schemaVersions(db)).toEqual({ "@allons-y/course-kit-grading": 1 });
		expect(db.prepare("SELECT name FROM sqlite_schema WHERE name = 'b'").get()).toBeUndefined();
	});

	it("refuses a migration edited after it was applied, ignoring line endings", () => {
		const db = new DatabaseSync(":memory:");
		migrate(db, [plugin("CREATE TABLE a (x);\n")]);
		expect(() => migrate(db, [plugin("CREATE TABLE a (x);\r\n")])).not.toThrow();
		expect(() => migrate(db, [plugin("CREATE TABLE a (y);\n")])).toThrow(/changed after it was applied/);
	});
});

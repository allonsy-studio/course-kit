/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DB_FILE, openPrivateStore, privateFolder } from "../../lib/private/store.js";
import { sample, tempStore } from "./helpers.js";

describe("openPrivateStore", () => {
	it("creates the folder and database, applies core migrations and turns on WAL and foreign keys", async () => {
		const store = await tempStore();
		expect(store.applied).toEqual([{ owner: "core", version: 1, name: "initial" }]);
		expect(store.versions).toEqual({ core: 1 });
		expect(store.get("PRAGMA journal_mode")).toEqual({ journal_mode: "wal" });
		expect(store.get("PRAGMA foreign_keys")).toEqual({ foreign_keys: 1 });
		expect(store.file).toBe(path.join(store.folder, DB_FILE));
	});

	it.skipIf(os.platform() === "win32")("keeps the folder and database private to the instructor's account", async () => {
		const store = await tempStore();
		expect(statSync(store.folder).mode & 0o777).toBe(0o700);
		expect(statSync(store.file).mode & 0o777).toBe(0o600);
	});

	it("applies nothing the second time", async () => {
		const first = await tempStore();
		first.close();
		const again = await tempStore({ folder: first.folder });
		expect(again.applied).toEqual([]);
	});

	it("opens read-only without migrating", async () => {
		const first = await tempStore();
		first.close();
		const store = await tempStore({ folder: first.folder, readOnly: true });
		expect(() => store.run("INSERT INTO grader (id, name) VALUES ('g', 'G')")).toThrow(/readonly/);
	});

	it("enforces the schema's rules", async () => {
		const store = await tempStore();
		expect(() => store.run("INSERT INTO enrollment (id, student_id, offering_id, status) VALUES ('e', 'nobody', 'o', 'enrolled')")).toThrow(/FOREIGN KEY/);
		store.run("INSERT INTO student (id, name) VALUES ('s', 'Sam')");
		expect(() => store.run("INSERT INTO enrollment (id, student_id, offering_id, status) VALUES ('e', 's', 'o', 'dropped')")).toThrow(/CHECK/);
		store.run("INSERT INTO enrollment (id, student_id, offering_id, status) VALUES ('e', 's', 'o', 'enrolled')");
		expect(() => store.run("INSERT INTO note (id, enrollment_id, written_at, body, done_at) VALUES ('n', 'e', 'now', 'x', 'now')")).toThrow(/CHECK/);
		store.run("DELETE FROM student WHERE id = 's'");
		expect(store.get("SELECT COUNT(*) AS n FROM enrollment")).toEqual({ n: 0 });
	});
});

describe("PrivateStore", () => {
	it("caches prepared statements by SQL", async () => {
		const store = await tempStore();
		expect(store.prepare("SELECT 1")).toBe(store.prepare("SELECT 1"));
	});

	it("takes named parameters", async () => {
		const store = await tempStore();
		store.run("INSERT INTO grader (id, name) VALUES (:id, :name)", { id: "g1", name: "Grader" });
		expect(store.all("SELECT * FROM grader WHERE id = ?", "g1")).toEqual([{ id: "g1", name: "Grader" }]);
	});

	it("rolls back a failed transaction, and only the inner part of a failed nested one", async () => {
		const store = await tempStore();
		expect(() =>
			store.transaction(() => {
				store.run("INSERT INTO grader (id, name) VALUES ('a', 'A')");
				throw new Error("stop");
			}),
		).toThrow("stop");
		expect(store.all("SELECT id FROM grader")).toEqual([]);

		const result = store.transaction(() => {
			store.run("INSERT INTO grader (id, name) VALUES ('outer', 'O')");
			expect(() =>
				store.transaction(() => {
					store.run("INSERT INTO grader (id, name) VALUES ('inner', 'I')");
					throw new Error("inner");
				}),
			).toThrow("inner");
			return "kept";
		});
		expect(result).toBe("kept");
		expect(store.all("SELECT id FROM grader")).toEqual([{ id: "outer" }]);
	});

	it("refuses an async function in a transaction and rolls it back", async () => {
		const store = await tempStore();
		expect(() => store.transaction(async () => store.run("INSERT INTO grader (id, name) VALUES ('a', 'A')"))).toThrow(/synchronous/);
		expect(store.all("SELECT id FROM grader")).toEqual([]);
	});

	it("closes once, also through `using`", async () => {
		const store = await tempStore();
		{
			using same = store;
			expect(same.isOpen).toBe(true);
		}
		expect(store.isOpen).toBe(false);
		expect(() => store.close()).not.toThrow();
	});
});

describe("privateFolder", () => {
	it("defaults to ~/instructor-private and expands ~", async () => {
		const workspace = await sample();
		expect(privateFolder(workspace)).toBe(path.join(os.homedir(), "instructor-private"));
		workspace.machine.privateDataFolder = "~/elsewhere/data";
		expect(privateFolder(workspace)).toBe(path.join(os.homedir(), "elsewhere", "data"));
	});

	it("refuses a folder inside the workspace, where git could commit it", async () => {
		const workspace = await sample();
		workspace.machine.privateDataFolder = "./private";
		expect(() => privateFolder(workspace)).toThrow(/inside .* where git could commit student data/);
	});

	it("does not open a database that a newer course-kit migrated", async () => {
		const store = await tempStore();
		store.run("INSERT INTO schema_migration VALUES ('core', 2, 'future', 'x', 'now')");
		store.close();
		expect(() => openPrivateStore({ folder: store.folder })).toThrow(/newer version/);
	});
});

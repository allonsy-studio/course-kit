/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createBackup, deleteReplaced, generatePassphrase, inspectBackup, listReplaced, openPrivateStore, passphraseProblem, privateFolder, restoreBackup } from "../../lib/private/index.js";
import { COST, PASSPHRASE, sample, tempDir, tempStore } from "./helpers.js";

const posix = os.platform() !== "win32";
const now = new Date("2027-01-20T12:34:56.789Z");

describe("passphrases", () => {
	it.each(["short", "aaaaaaaaaaaa", " ".repeat(12), "   tooshort   ", "password1234", "Password 2027!", "123456789012", "abcdefghijkl", "lkjihgfedcba", "abcabcabcabc", "qwertyuiop[]"])("refuses %j", (text) => {
		expect(passphraseProblem(text)).toEqual(expect.any(String));
	});

	it.each([PASSPHRASE, "mossy kettle orbit", "Überraschung-Tee-9"])("accepts %j", (text) => expect(passphraseProblem(text)).toBeUndefined());

	it("generates ones that pass and differ", () => {
		const made = Array.from({ length: 200 }, generatePassphrase);
		expect(new Set(made).size).toBe(200);
		for (const text of made) {
			expect(text).toMatch(/^([2-9a-hjkmnp-tv-z]{4}-){4}[2-9a-hjkmnp-tv-z]{4}$/);
			expect(passphraseProblem(text)).toBeUndefined();
		}
	});
});

describe("what stays readable on disk", () => {
	it("does not include a deleted student, here or in a backup", async () => {
		const store = await tempStore();
		for (let i = 0; i < 300; i++) store.run("INSERT INTO student (id, name) VALUES (?, ?)", `s${i}`, i === 150 ? "ZEBRAMADEUP" : `Filler ${i}`);
		store.run("INSERT INTO change_log (student_id, table_name, row_key, old_value, changed_at) VALUES ('s150', 'student', 's150', 'ZEBRAMADEUP', 'now')");
		store.close();
		expect(readFileSync(store.file).includes("ZEBRAMADEUP")).toBe(true);

		const again = await tempStore({ folder: store.folder });
		again.run("DELETE FROM student WHERE id = 's150'");
		const { file } = await createBackup(again, { passphrase: PASSPHRASE, cost: COST });
		again.close();
		const folder = path.join(await tempDir(), "new");
		await restoreBackup(file, { passphrase: PASSPHRASE, folder });
		for (const dir of [store.folder, folder]) expect(readFileSync(path.join(dir, "private.db")).includes("ZEBRAMADEUP")).toBe(false);
	});

	it("clears what a crash left, but not while another store is open", async () => {
		const store = await tempStore();
		const leave = () => {
			writeFileSync(path.join(store.folder, ".snapshot-dead.db"), "x");
			mkdirSync(path.join(store.folder, ".restore-dead"));
		};
		const left = () => readdirSync(store.folder).filter((n) => n.endsWith("dead") || n.endsWith("dead.db"));
		leave();
		openPrivateStore({ folder: store.folder }).close();
		expect(left()).toHaveLength(2);
		store.close();
		openPrivateStore({ folder: store.folder }).close();
		expect(left()).toEqual([]);
	});

	it("lists replaced data, and deletes only that", async () => {
		const store = await tempStore();
		const { file } = await createBackup(store, { passphrase: PASSPHRASE, cost: COST });
		store.close();
		for (let i = 0; i < 2; i++) await restoreBackup(file, { passphrase: PASSPHRASE, folder: store.folder, now });
		const copies = listReplaced(store.folder);
		expect(copies.map((c) => c.replacedAt)).toEqual(["2027-01-20T12:34:56Z", "2027-01-20T12:34:56Z"]);
		expect(() => deleteReplaced(store.folder, "backups")).toThrow(/is not a copy/);
		expect(() => deleteReplaced(store.folder, "../private")).toThrow(/is not a copy/);
		deleteReplaced(store.folder, copies[0].name);
		expect(listReplaced(store.folder)).toEqual([copies[1]]);
		expect(existsSync(store.file)).toBe(true);
	});

	it.skipIf(!posix)("tightens a folder that already existed", async () => {
		const folder = path.join(await tempDir(), "open");
		mkdirSync(folder);
		chmodSync(folder, 0o755);
		await tempStore({ folder });
		expect(statSync(folder).mode & 0o777).toBe(0o700);
	});
});

describe("privateFolder", () => {
	it("refuses the home folder, a folder around the workspace, and the root", async () => {
		const workspace = await sample();
		for (const value of ["~", path.dirname(workspace.root), path.parse(workspace.root).root]) {
			workspace.machine.privateDataFolder = value;
			expect(() => privateFolder(workspace), value).toThrow(/Choose a folder that holds only student data/);
		}
	});

	it("follows links, and is not fooled by a name that starts with dots", async () => {
		const workspace = await sample();
		const link = path.join(await tempDir(), "link");
		symlinkSync(workspace.root, link, "junction");
		for (const value of [path.join(link, "not-made-yet"), path.join(workspace.root, "..private")]) {
			workspace.machine.privateDataFolder = value;
			expect(() => privateFolder(workspace), value).toThrow(/git could commit/);
		}
	});
});

it("keeps both backups made in the same second", async () => {
	const store = await tempStore();
	const files = [];
	for (let i = 0; i < 2; i++) files.push((await createBackup(store, { passphrase: PASSPHRASE, cost: COST, now })).file);
	expect(files.map((f) => path.basename(f))).toEqual(["course-kit-backup-2027-01-20T12-34-56Z.ckbackup", "course-kit-backup-2027-01-20T12-34-56Z-2.ckbackup"]);
	for (const file of files) await expect(inspectBackup(file, { passphrase: PASSPHRASE })).resolves.toBeTruthy();
});

describe("a plugin's data", () => {
	const plugin = (/** @type {number} */ steps) => [{ owner: "@example/badges", migrations: Array.from({ length: steps }, (_, i) => ({ version: i + 1, name: `step-${i + 1}`, sql: `CREATE TABLE badge_${i + 1} (id TEXT) STRICT;` })) }];

	it("restores while the plugin is off, and says which one", async () => {
		const store = await tempStore({ plugins: plugin(1) });
		store.run("INSERT INTO badge_1 VALUES ('gold')");
		const { file } = await createBackup(store, { passphrase: PASSPHRASE, cost: COST });
		store.close();
		expect((await restoreBackup(file, { passphrase: PASSPHRASE, folder: store.folder })).pluginsOff).toEqual(["@example/badges"]);
		openPrivateStore({ folder: store.folder }).close();
		using on = openPrivateStore({ folder: store.folder, plugins: plugin(1) });
		expect(on.all("SELECT id FROM badge_1")).toHaveLength(1);
	});

	it("asks for the plugin's update when the backup is newer", async () => {
		const store = await tempStore({ plugins: plugin(2) });
		const { file } = await createBackup(store, { passphrase: PASSPHRASE, cost: COST });
		await expect(inspectBackup(file, { passphrase: PASSPHRASE, plugins: plugin(1) })).rejects.toThrow(/newer @example\/badges \(migration 2\). Update @example\/badges/);
	});
});

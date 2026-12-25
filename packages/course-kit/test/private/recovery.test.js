/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createBackup, DAMAGED_DB, inspectBackup, localName, restoreBackup } from "../../lib/private/backup.js";
import { swapEntries } from "../../lib/private/folder.js";
import { openPrivateStore } from "../../lib/private/store.js";
import { COST, PASSPHRASE, sample, tempDir, tempStore } from "./helpers.js";

const posix = os.platform() !== "win32";
const day = (/** @type {number} */ d) => new Date(`2027-01-${d}T12:00:00Z`);

/**
 * A store holding one made-up student and one student file.
 * @param {string} [file]
 */
async function filled(file = "submissions/essay.txt") {
	const store = await tempStore();
	store.run("INSERT INTO student (id, name) VALUES ('s', 'Made Up')");
	put(store.folder, file);
	return store;
}

/** @param {string} folder @param {string} file @param {string} [text] */
function put(folder, file, text = "My essay.") {
	mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
	writeFileSync(path.join(folder, file), text);
}

/** @param {string} folder */
function students(folder) {
	using store = openPrivateStore({ folder });
	return store.all("SELECT name FROM student").map((r) => r.name);
}

const back = (/** @type {import("../../lib/private/store.js").PrivateStore} */ store, options = {}) => createBackup(store, { passphrase: PASSPHRASE, cost: COST, ...options });
const restore = (/** @type {string} */ file, /** @type {string} */ folder, options = {}) => restoreBackup(file, { passphrase: PASSPHRASE, folder, ...options });

/**
 * Damages every third page after the schema, and reopens the store.
 * @param {Awaited<ReturnType<typeof filled>>} store
 */
async function damage(store) {
	for (let i = 0; i < 3000; i++) store.run("INSERT INTO student (id, name) VALUES (?, ?)", `x${i}`, `Made Up ${i}`);
	store.close();
	const bytes = readFileSync(store.file);
	for (let page = 20; page * 4096 < bytes.length; page += 3) bytes.fill(0xa5, page * 4096, (page + 1) * 4096);
	writeFileSync(store.file, bytes);
	return tempStore({ folder: store.folder });
}

describe("restore, all or nothing", () => {
	it("works after the backup folder changed, without packing old backups", async () => {
		const store = await filled();
		const old = await back(store, { now: day(10) });
		const { file, header } = await back(store, { to: await tempDir(), now: day(11) });
		expect(header.files).toBe(1);
		store.close();
		await restore(file, store.folder);
		expect(students(store.folder)).toEqual(["Made Up"]);
		expect(existsSync(path.join(store.folder, "submissions/essay.txt"))).toBe(true);
		expect(existsSync(old.file)).toBe(true);
	});

	it("puts everything back when a move fails", async () => {
		const store = await filled();
		store.close();
		put(store.folder, ".restore-x/submissions/essay.txt", "New.");
		expect(() => swapEntries(store.folder, { staging: ".restore-x", previous: ".before-restore-x", out: ["private.db", "submissions"], in: ["submissions", "not-there"] })).toThrow(/ENOENT/);
		expect(readFileSync(path.join(store.folder, "submissions/essay.txt"), "utf8")).toBe("My essay.");
		expect(students(store.folder)).toEqual(["Made Up"]);
		expect(readdirSync(store.folder).filter((n) => n.startsWith(".before") || n.endsWith(".json"))).toEqual([]);
	});

	it.each([0, 1, 2, 3])("puts everything back on the next open after a crash, %i moves in", async (moves) => {
		const store = await filled();
		store.close();
		const at = (/** @type {string[]} */ ...parts) => path.join(store.folder, ...parts);
		put(store.folder, ".restore-x/submissions/essay.txt", "New.");
		mkdirSync(at(".before-restore-x"));
		writeFileSync(at(".restore-journal.json"), JSON.stringify({ staging: ".restore-x", previous: ".before-restore-x", out: ["private.db", "submissions"], in: ["submissions"] }));
		const steps = [
			() => renameSync(at("private.db"), at(".before-restore-x", "private.db")),
			() => renameSync(at("submissions"), at(".before-restore-x", "submissions")),
			() => renameSync(at(".restore-x", "submissions"), at("submissions")),
		];
		for (const step of steps.slice(0, moves)) step();
		expect(() => openPrivateStore({ folder: store.folder, readOnly: true })).toThrow(/interrupted/);
		expect(students(store.folder)).toEqual(["Made Up"]);
		expect(readFileSync(at("submissions/essay.txt"), "utf8")).toBe("My essay.");
	});

	it("refuses while a store is open, and leaves its data alone", async () => {
		const store = await filled();
		const { file } = await back(store);
		await expect(restore(file, store.folder)).rejects.toThrow(/is open. Close the dashboard/);
		using reader = openPrivateStore({ folder: store.folder, readOnly: true });
		store.close();
		await expect(restore(file, store.folder)).rejects.toThrow(/is open/);
		reader.close();
		await expect(restore(file, store.folder)).resolves.toBeTruthy();
	});

	it("leaves backups where they are, whatever their folder is called", async () => {
		const store = await filled();
		const to = path.join(store.folder, "my-backups");
		const { file } = await back(store, { to });
		const copy = path.join(await tempDir(), "copy.ckbackup");
		writeFileSync(copy, readFileSync(file));
		store.close();
		await restore(file, store.folder, { now: day(10) });
		expect(existsSync(file)).toBe(true);
		await restore(copy, store.folder, { now: day(10), backupFolder: to });
		expect(existsSync(file)).toBe(true);
	});

	it("refuses a backup kept inside a folder it would replace", async () => {
		const store = await filled();
		const { file } = await back(store);
		const inside = path.join(store.folder, "submissions", "copy.ckbackup");
		writeFileSync(inside, readFileSync(file));
		store.close();
		await expect(restore(inside, store.folder)).rejects.toThrow(/Copy the backup somewhere else/);
		expect(students(store.folder)).toEqual(["Made Up"]);
	});
});

describe("a missing or damaged database", () => {
	it("is not replaced by an empty one", async () => {
		const store = await filled();
		store.close();
		truncateSync(store.file, 0);
		expect(() => openPrivateStore({ folder: store.folder })).toThrow(/is empty, so its student data is gone/);
		rmSync(store.file);
		expect(() => openPrivateStore({ folder: store.folder })).toThrow(/has files in it but no private.db/);
		using fresh = openPrivateStore({ folder: store.folder, create: true });
		expect(fresh.get("SELECT COUNT(*) AS n FROM student")).toEqual({ n: 0 });
	});

	it("starts normally in a folder with nothing but system files and empty folders", async () => {
		const folder = await tempDir();
		writeFileSync(path.join(folder, ".DS_Store"), "");
		mkdirSync(path.join(folder, "backups"));
		expect((await tempStore({ folder })).applied).toHaveLength(1);
	});

	it("says so in plain words when private.db is not a database", async () => {
		const folder = await tempDir();
		writeFileSync(path.join(folder, "private.db"), "garbage ".repeat(900));
		expect(() => openPrivateStore({ folder })).toThrow(/is damaged and cannot be opened. Restore a backup/);
	});

	it("is still backed up, marked as damaged, and its student files restore", async () => {
		const workspace = await sample();
		const store = await damage(await filled());
		const { file, header } = await back(store, { workspace });
		expect(header.damaged).toBe(true);
		expect(header.check?.errors).toBeGreaterThan(0);
		expect((await inspectBackup(file, { passphrase: PASSPHRASE })).header.damaged).toBe(true);
		const folder = path.join(await tempDir(), "new");
		await expect(restore(file, folder)).rejects.toThrow(/already damaged when the backup was made/);
		await restore(file, folder, { filesOnly: true });
		expect(readdirSync(folder)).toEqual(expect.arrayContaining(["submissions", DAMAGED_DB]));
	});
});

describe("restoring only student files", () => {
	it("leaves the current database alone", async () => {
		const store = await filled();
		const { file } = await back(store);
		store.run("UPDATE student SET name = 'Renamed'");
		put(store.folder, "submissions/essay.txt", "Changed.");
		store.close();
		await restore(file, store.folder, { filesOnly: true });
		expect(students(store.folder)).toEqual(["Renamed"]);
		expect(readFileSync(path.join(store.folder, "submissions/essay.txt"), "utf8")).toBe("My essay.");
	});
});

describe("what a backup carries", () => {
	it("includes dotfiles, and lists what it skips", async () => {
		const store = await filled("submissions/.github/ci.yml");
		put(store.folder, "submissions/.env");
		put(store.folder, "submissions/.DS_Store");
		if (posix) symlinkSync("/nowhere", path.join(store.folder, "submissions", "link"));
		const { file, header, skipped } = await back(store);
		expect(header.files).toBe(2);
		expect(skipped).toEqual(posix ? [path.join("submissions", "link")] : []);
		store.close();
		await restore(file, store.folder);
		expect(readdirSync(path.join(store.folder, "submissions")).sort()).toEqual([".env", ".github"]);
	});

	it.skipIf(!posix)("restores a file with a backslash in its name", async () => {
		const store = await filled("submissions/a\\b.txt");
		const { file } = await back(store);
		const folder = path.join(await tempDir(), "new");
		await restore(file, folder);
		expect(readdirSync(path.join(folder, "submissions"))).toEqual(["a\\b.txt"]);
	});

	it("swaps characters Windows forbids", () => {
		expect(localName('a\\b:"c"?.txt', "win32")).toBe("a_b__c__.txt");
		expect(localName("ends with dot.", "win32")).toBe("ends with dot_");
		expect(localName("a\\b", "linux")).toBe("a\\b");
	});

	it("can be restored when a file grew during the backup", async () => {
		const store = await filled();
		const log = path.join(store.folder, "log.txt");
		writeFileSync(log, "x".repeat(5_000_000));
		const timer = setInterval(() => appendFileSync(log, "y".repeat(1000)), 1);
		const { file } = await back(store).finally(() => clearInterval(timer));
		store.close();
		await expect(restore(file, store.folder)).resolves.toBeTruthy();
	});
});

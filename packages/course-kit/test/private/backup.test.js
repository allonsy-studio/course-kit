/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BACKUP_EXTENSION, backupFolder, createBackup, inspectBackup, restoreBackup } from "../../lib/private/backup.js";
import { seedSample } from "../../lib/private/seed.js";
import { openPrivateStore } from "../../lib/private/store.js";
import { COST, PASSPHRASE, sample, tempDir, tempStore } from "./helpers.js";

const now = new Date("2027-01-20T12:34:56.789Z");

/** A seeded store with one student file, backed up. */
async function backedUp() {
	const [store, workspace] = await Promise.all([tempStore(), sample()]);
	seedSample(store, workspace, { now });
	await mkdir(path.join(store.folder, "submissions", "hw-1"), { recursive: true });
	await writeFile(path.join(store.folder, "submissions", "hw-1", "essay.txt"), "My essay.");
	await writeFile(path.join(store.folder, ".DS_Store"), "skip me");
	const { file, header } = await createBackup(store, { passphrase: PASSPHRASE, workspace, now, cost: COST });
	return { store, workspace, file, header };
}

describe("createBackup", () => {
	it("writes an encrypted file with a readable, authenticated header", async () => {
		const { store, file, header } = await backedUp();
		expect(path.relative(store.folder, file)).toBe(path.join("backups", `course-kit-backup-2027-01-20T12-34-56Z${BACKUP_EXTENSION}`));
		expect(header).toMatchObject({ format: 1, workspaceId: "instructor-sample-7hq2xd", versions: { core: 1 }, files: 1, check: { errors: 0, warnings: 0 } });
		expect(header.counts).toMatchObject({ student: 24, attendance: 192 });
		const bytes = await readFile(file);
		expect(bytes.subarray(0, 8).toString()).toBe("CKBACKUP");
		for (const plain of ["My essay.", "example.edu", "CREATE TABLE"]) expect(bytes.includes(plain)).toBe(false);
	});

	it("refuses a short passphrase", async () => {
		const store = await tempStore();
		await expect(createBackup(store, { passphrase: "short", cost: COST })).rejects.toThrow(/at least 12 characters/);
	});

	it("leaves no snapshot or partial file behind", async () => {
		const { store } = await backedUp();
		expect((await readdir(store.folder)).filter((n) => n.includes("snapshot") || n.endsWith(".tmp"))).toEqual([]);
		expect((await readdir(path.join(store.folder, "backups"))).filter((n) => n.endsWith(".tmp"))).toEqual([]);
	});

	it("writes to another folder when asked", async () => {
		const store = await tempStore();
		const to = await tempDir();
		const { file } = await createBackup(store, { passphrase: PASSPHRASE, to, cost: COST });
		expect(path.dirname(file)).toBe(to);
	});
});

describe("inspectBackup", () => {
	it("reports what a backup holds beside the current data", async () => {
		const { store, file } = await backedUp();
		store.run("DELETE FROM note");
		const { header, tables } = await inspectBackup(file, { passphrase: PASSPHRASE, compareWith: store });
		expect(header.createdAt).toBe(now.toISOString());
		expect(tables.note).toEqual({ backup: 3, current: 0 });
		expect(tables.student).toEqual({ backup: 24, current: 24 });
	});

	it("fails at once on a wrong passphrase", async () => {
		const { file } = await backedUp();
		await expect(inspectBackup(file, { passphrase: "not the passphrase" })).rejects.toThrow("That passphrase does not open this backup.");
	});

	it("rejects a file that was changed", async () => {
		const { file } = await backedUp();
		const bytes = await readFile(file);
		bytes[bytes.length - 40] ^= 0xff;
		await writeFile(file, bytes);
		await expect(inspectBackup(file, { passphrase: PASSPHRASE })).rejects.toThrow(/changed or damaged/);
	});

	it("rejects a header that was changed", async () => {
		const { file } = await backedUp();
		const bytes = await readFile(file);
		await writeFile(file, Buffer.from(bytes.toString("latin1").replace('"files":1', '"files":9'), "latin1"));
		await expect(inspectBackup(file, { passphrase: PASSPHRASE })).rejects.toThrow(/changed or damaged/);
	});

	it("says when a file is not a backup", async () => {
		const file = path.join(await tempDir(), "notes.ckbackup");
		await writeFile(file, "just some text that is long enough");
		await expect(inspectBackup(file, { passphrase: PASSPHRASE })).rejects.toThrow(/is not a course-kit backup/);
	});

	it("refuses a backup made by a newer course-kit", async () => {
		const store = await tempStore();
		store.run("INSERT INTO schema_migration VALUES ('core', 2, 'future', 'x', 'now')");
		const { file } = await createBackup(store, { passphrase: PASSPHRASE, cost: COST });
		await expect(inspectBackup(file, { passphrase: PASSPHRASE })).rejects.toThrow(/made by a newer course-kit/);
	});
});

describe("restoreBackup", () => {
	it("puts the data and student files back, keeping what it replaced", async () => {
		const { store, file } = await backedUp();
		store.run("DELETE FROM student");
		await writeFile(path.join(store.folder, "submissions", "hw-1", "essay.txt"), "Overwritten.");
		store.close();

		const { header, previous } = await restoreBackup(file, { passphrase: PASSPHRASE, folder: store.folder, now });
		expect(header.counts.student).toBe(24);
		expect(await readFile(path.join(store.folder, "submissions", "hw-1", "essay.txt"), "utf8")).toBe("My essay.");
		expect(await readFile(path.join(previous, "submissions", "hw-1", "essay.txt"), "utf8")).toBe("Overwritten.");
		expect(existsSync(path.join(previous, "private.db"))).toBe(true);
		expect(existsSync(file)).toBe(true);

		using restored = openPrivateStore({ folder: store.folder });
		expect(restored.get("SELECT COUNT(*) AS n FROM student")).toEqual({ n: 24 });
		expect(restored.applied).toEqual([]);
	});

	it("changes nothing when the passphrase is wrong", async () => {
		const { store, file } = await backedUp();
		store.run("DELETE FROM note");
		store.close();
		await expect(restoreBackup(file, { passphrase: "not the passphrase", folder: store.folder })).rejects.toThrow();
		using same = openPrivateStore({ folder: store.folder });
		expect(same.get("SELECT COUNT(*) AS n FROM note")).toEqual({ n: 0 });
		expect((await readdir(store.folder)).filter((n) => n.startsWith(".restore"))).toEqual([]);
	});
});

describe("backupFolder", () => {
	it("defaults to backups/ in the private data folder, or uses backupFolder", async () => {
		const workspace = await sample();
		expect(backupFolder(workspace)).toBe(path.join(os.homedir(), "instructor-private", "backups"));
		workspace.machine.backupFolder = "~/Sync/course-kit";
		expect(backupFolder(workspace)).toBe(path.join(os.homedir(), "Sync", "course-kit"));
	});
});

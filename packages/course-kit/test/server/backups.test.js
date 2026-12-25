/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { openPrivateStore } from "../../lib/private/store.js";
import { dashboard, PASSPHRASE } from "./helpers.js";

/** @param {string} folder @param {string} name */
function addStudent(folder, name) {
	const store = openPrivateStore({ folder });
	store.run("INSERT INTO student (id, name) VALUES (?, ?)", name.toLowerCase(), name);
	store.close();
}
/** @param {string} folder */
function students(folder) {
	const store = openPrivateStore({ folder });
	const names = store.all("SELECT name FROM student ORDER BY name").map((s) => s.name);
	store.close();
	return names;
}
const inFolder = (/** @type {string} */ id) => `/backups/${encodeURIComponent(id)}/restore`;

describe("backups", () => {
	it("backs up, lists it and restores it beside the current data", async () => {
		const { api, privateData } = await dashboard();
		addStudent(privateData, "Ana");
		await writeFile(path.join(privateData, "essay.txt"), "hello");
		const { status, json } = await api("POST", "/backups", { passphrase: PASSPHRASE });
		expect(status).toBe(200);
		expect(json).toMatchObject({ backup: { id: expect.stringMatching(/\.ckbackup$/), bytes: expect.any(Number) }, check: { errors: 0 }, skipped: [] });
		const { backups } = (await api("GET", "/settings")).json;
		expect(backups).toEqual({ location: path.join(privateData, "backups"), recent: [json.backup] });

		addStudent(privateData, "Ben");
		const first = (await api("POST", inFolder(json.backup.id), { passphrase: PASSPHRASE })).json;
		const day = new Date(json.backup.takenAt).toLocaleDateString("sv");
		expect(first).toEqual({ folder: `${privateData}-restored-${day}`, filesOnly: false, pluginsOff: [] });
		expect(students(first.folder)).toEqual(["Ana"]);
		expect(await readFile(path.join(first.folder, "essay.txt"), "utf8")).toBe("hello");
		expect((await readdir(first.folder)).filter((n) => n.startsWith(".before-restore"))).toEqual([]);
		expect(students(privateData)).toEqual(["Ana", "Ben"]);
		const second = (await api("POST", inFolder(json.backup.id), { passphrase: PASSPHRASE })).json;
		expect(second.folder).toBe(`${first.folder}-2`);
	});

	it("explains a weak or wrong passphrase, and leaves nothing behind", async () => {
		const { api, home, privateData } = await dashboard();
		expect((await api("POST", "/backups", { passphrase: "short" })).json.fields.passphrase).toContain("at least 12 characters");
		expect(existsSync(privateData)).toBe(false);
		const { backup } = (await api("POST", "/backups", { passphrase: PASSPHRASE })).json;
		const { status, json } = await api("POST", inFolder(backup.id), { passphrase: "not the right words" });
		expect(status).toBe(422);
		expect(json.fields).toEqual({ passphrase: "That passphrase does not open this backup." });
		expect(await readdir(home)).toEqual(["private"]);
	});

	it("suggests a passphrase it accepts", async () => {
		const { api } = await dashboard();
		const { passphrase } = (await api("POST", "/backups/passphrase")).json;
		expect((await api("POST", "/backups", { passphrase })).status).toBe(200);
	});

	it("restores only files from the backup folder", async () => {
		const { api, privateData } = await dashboard();
		await mkdir(privateData);
		await writeFile(path.join(privateData, "x.ckbackup"), "x");
		for (const id of ["../x.ckbackup", "x.ckbackup", "private.db"]) expect((await api("POST", inFolder(id), { passphrase: PASSPHRASE })).status, id).toBe(404);
	});

	it("lists a damaged file with the reason, instead of leaving it out", async () => {
		const { api, privateData } = await dashboard();
		await mkdir(path.join(privateData, "backups"), { recursive: true });
		await writeFile(path.join(privateData, "backups", "torn.ckbackup"), "CKBACKUP");
		const [entry] = (await api("GET", "/settings")).json.backups.recent;
		expect(entry).toMatchObject({ id: "torn.ckbackup", problem: expect.stringContaining("torn.ckbackup") });
	});

	it("refuses to back up a folder whose database was lost, in the kit's own words", async () => {
		const { api, privateData } = await dashboard();
		await mkdir(privateData);
		await writeFile(path.join(privateData, "essay.txt"), "hello");
		const { status, json } = await api("POST", "/backups", { passphrase: PASSPHRASE });
		expect(status).toBe(409);
		expect(json.error).toContain("no private.db");
	});
});

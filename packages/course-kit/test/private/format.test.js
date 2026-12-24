/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createBackup, inspectBackup, restoreBackup } from "../../lib/private/backup.js";
import { openPrivateStore } from "../../lib/private/store.js";
import { COST, PASSPHRASE, tempDir } from "./helpers.js";

/** @type {string} */
let dir;
/** @type {Buffer} */
let bytes;
/** Where the encrypted body starts. */
let body = 0;
beforeAll(async () => {
	dir = mkdtempSync(path.join(os.tmpdir(), "course-kit-format-"));
	using store = openPrivateStore({ folder: path.join(dir, "private") });
	store.run("INSERT INTO student (id, name) VALUES ('s', 'Made Up')");
	const { file } = await createBackup(store, { passphrase: PASSPHRASE, cost: COST });
	bytes = readFileSync(file);
	body = 13 + bytes.readUInt32BE(9) + 32;
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** What opening these bytes says. @param {Buffer} content */
async function open(content) {
	const file = path.join(dir, "test.ckbackup");
	writeFileSync(file, content);
	return inspectBackup(file, { passphrase: PASSPHRASE }).then(
		() => "opened",
		(error) => error.message,
	);
}

/** The backup with its header edited and the checksum made to match, as someone tampering would. @param {(header: any) => void} edit @param {number} [format] */
function crafted(edit, format = 1) {
	const header = JSON.parse(bytes.subarray(13, body - 32).toString());
	edit(header);
	const json = Buffer.from(JSON.stringify(header));
	const fixed = Buffer.from(bytes.subarray(0, 13));
	fixed.writeUInt8(format, 8);
	fixed.writeUInt32BE(json.length, 9);
	const prefix = Buffer.concat([fixed, json]);
	return Buffer.concat([prefix, createHash("sha256").update(prefix).digest(), bytes.subarray(body)]);
}

describe("a damaged backup", () => {
	it("is reported as damaged, never as a wrong passphrase, wherever one bit flips before the body", async () => {
		const messages = new Set();
		for (let i = 0; i < body; i++) {
			const copy = Buffer.from(bytes);
			copy[i] ^= 1;
			messages.add((await open(copy)).replace("test.ckbackup ", ""));
		}
		expect([...messages]).toEqual(["is not a course-kit backup, or its start is damaged.", "has been changed or damaged since it was made. Try another copy or an older backup."]);
	});

	it("is reported as damaged when the body, the tag or the length changes", async () => {
		const flipped = [body, body + 3, body + 14, body + 5000, bytes.length - 1].map((i) => {
			const copy = Buffer.from(bytes);
			copy[i] ^= 0x40;
			return copy;
		});
		const cut = [13, 100, body, body + 15, body + 16, body + 17, bytes.length - 1].map((n) => bytes.subarray(0, n));
		for (const content of [...flipped, ...cut, Buffer.concat([bytes, Buffer.from("zz")])]) expect(await open(content)).toMatch(/changed or damaged/);
	});

	it("is never written to disk", async () => {
		const copy = Buffer.from(bytes);
		copy[bytes.length - 1] ^= 1;
		const file = path.join(await tempDir(), "bad.ckbackup");
		writeFileSync(file, copy);
		const folder = path.join(await tempDir(), "new");
		await expect(restoreBackup(file, { passphrase: PASSPHRASE, folder })).rejects.toThrow(/changed or damaged/);
		expect(readdirSync(folder).filter((n) => !n.startsWith(".lock"))).toEqual([]);
	});
});

describe("a crafted backup", () => {
	it.each([
		["a huge cost", { N: 2 ** 21 }],
		["repeated work", { p: 16 }],
		["a cost that is not a power of two", { N: 3 }],
		["a cost that is not a number", { N: "x" }],
		["a short salt", { salt: "AAAA" }],
	])("cannot ask for %s", async (_, kdf) => {
		const start = performance.now();
		expect(await open(crafted((h) => Object.assign(h.kdf, kdf)))).toMatch(/settings this course-kit does not accept/);
		expect(performance.now() - start).toBeLessThan(1000);
	});

	it("does not open with an edited header, even when its checksum matches", async () => {
		expect(await open(crafted((h) => (h.files = 9)))).toMatch(/changed or damaged/);
	});

	it("asks for an update when the format is newer", async () => {
		expect(await open(crafted(() => {}, 2))).toMatch(/format 2. Update course-kit/);
	});
});

it("inspecting leaves no readable copy in the temporary folder", async () => {
	const temp = await tempDir();
	vi.stubEnv("TMPDIR", temp);
	expect(await open(bytes)).toBe("opened");
	expect(readdirSync(temp)).toEqual([]);
	vi.unstubAllEnvs();
});

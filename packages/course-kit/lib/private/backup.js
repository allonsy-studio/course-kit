/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { once } from "node:events";
import { createReadStream, createWriteStream } from "node:fs";
import { appendFile, chmod, mkdir, mkdtemp, open, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { backup as snapshot, DatabaseSync } from "node:sqlite";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { checkPrivateStore } from "./check.js";
import { coreMigrations } from "./migrations.js";
import { DB_FILE, expandHome, privateFolder } from "./store.js";

/** @typedef {import("../workspace/types.js").Workspace} Workspace */
/** @typedef {import("./store.js").PrivatePlugin} PrivatePlugin */
/** @typedef {import("./store.js").PrivateStore} PrivateStore */

const derive = /** @type {(password: string, salt: Buffer, length: number, options: import("node:crypto").ScryptOptions) => Promise<Buffer>} */ (promisify(scrypt));

/** First bytes of every backup file. */
const MAGIC = Buffer.from("CKBACKUP");
const FORMAT = 1;
const TAG_LENGTH = 16;
const CHECK_TEXT = "course-kit backup check";
/** Shortest passphrase accepted. The file may sit in a synced folder, so it has to resist guessing. */
export const MIN_PASSPHRASE = 12;
/** File extension of a backup. */
export const BACKUP_EXTENSION = ".ckbackup";
/** Folder inside the private data folder that holds backups when `backupFolder` is empty. */
export const BACKUP_FOLDER = "backups";

/**
 * Where a workspace's backups go: `backupFolder` from settings.local.json, or `backups/` in the
 * private data folder when it is empty.
 * @param {Workspace} workspace
 * @returns {string} absolute path
 */
export function backupFolder(workspace) {
	const value = /** @type {string | undefined} */ (workspace.machine.backupFolder);
	return value ? path.resolve(workspace.root, expandHome(value)) : path.join(privateFolder(workspace), BACKUP_FOLDER);
}

/** scrypt cost: about a third of a second and 128 MiB on a laptop, to slow passphrase guessing. */
const DEFAULT_COST = 2 ** 17;

/**
 * @typedef {object} BackupHeader stored in clear before the encrypted body, and authenticated with it
 * @property {1} format
 * @property {string} createdAt ISO 8601
 * @property {string} [workspaceId]
 * @property {Record<string, number>} versions latest migration per owner
 * @property {Record<string, number>} counts rows per table
 * @property {number} files student files included
 * @property {{ errors: number, warnings: number }} [check] from checkPrivateStore, when a workspace was given
 * @property {{ name: "scrypt", N: number, r: number, p: number, salt: string }} kdf
 * @property {{ name: "aes-256-gcm", iv: string }} cipher
 * @property {string} keyCheck lets a wrong passphrase fail at once, before decrypting
 */

/**
 * @param {string} passphrase
 * @param {BackupHeader["kdf"]} kdf
 * @returns {Promise<{ key: Buffer, keyCheck: Buffer }>}
 */
async function keys(passphrase, { N, r, p, salt }) {
	const bytes = await derive(passphrase.normalize("NFC"), Buffer.from(salt, "base64"), 64, { N, r, p, maxmem: 256 * N * r });
	return { key: bytes.subarray(0, 32), keyCheck: createHmac("sha256", bytes.subarray(32)).update(CHECK_TEXT).digest() };
}

/**
 * The bytes before the encrypted body: magic, format, header length, header JSON.
 * @param {BackupHeader} header
 */
function prefixOf(header) {
	const json = Buffer.from(JSON.stringify(header));
	const fixed = Buffer.alloc(MAGIC.length + 5);
	MAGIC.copy(fixed);
	fixed.writeUInt8(FORMAT, MAGIC.length);
	fixed.writeUInt32BE(json.length, MAGIC.length + 1);
	return Buffer.concat([fixed, json]);
}

/**
 * Files in the private data folder that a backup carries, relative to it. Leaves out the live
 * database (a snapshot goes in instead), dot entries (temporary and restore folders) and backups.
 * @param {string} folder
 * @param {string} backups absolute backup folder, skipped if inside `folder`
 */
async function studentFiles(folder, backups) {
	const entries = await readdir(folder, { recursive: true, withFileTypes: true });
	const live = new Set([DB_FILE, `${DB_FILE}-wal`, `${DB_FILE}-shm`]);
	return entries
		.filter((e) => e.isFile())
		.map((e) => path.relative(folder, path.join(e.parentPath, e.name)))
		.filter((rel) => !live.has(rel) && !rel.split(path.sep).some((part) => part.startsWith(".")) && !path.join(folder, rel).startsWith(backups + path.sep))
		.sort();
}

/**
 * One entry of the archive inside the encrypted body: name length, name, size, then the bytes.
 * @param {string} name with forward slashes
 * @param {number} size
 */
function entryHead(name, size) {
	const bytes = Buffer.from(name);
	const head = Buffer.alloc(4 + bytes.length + 8);
	head.writeUInt32BE(bytes.length, 0);
	bytes.copy(head, 4);
	head.writeBigUInt64BE(BigInt(size), 4 + bytes.length);
	return head;
}

/**
 * @param {DatabaseSync | PrivateStore} db
 * @returns {Record<string, number>}
 */
function tableCounts(db) {
	const tables = /** @type {{ name: string }[]} */ (db.prepare("SELECT name FROM main.sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> 'schema_migration' ORDER BY name").all());
	return Object.fromEntries(tables.map(({ name }) => [name, Number(/** @type {{ n: number }} */ (db.prepare(`SELECT COUNT(*) AS n FROM main."${name}"`).get()).n)]));
}

/** @param {string} passphrase */
function assertPassphrase(passphrase) {
	if (typeof passphrase !== "string" || [...passphrase].length < MIN_PASSPHRASE) throw new Error(`A backup passphrase needs at least ${MIN_PASSPHRASE} characters.`);
}

/**
 * @typedef {object} BackupOptions
 * @property {string} passphrase at least {@link MIN_PASSPHRASE} characters; there is no way back in without it
 * @property {string} [to] folder for the backup; defaults to `backups/` in the private data folder
 * @property {Workspace} [workspace] adds the workspace ID and a check summary to the header
 * @property {Date} [now]
 * @property {number} [cost] scrypt N; lower it only in tests
 */

/**
 * Writes an encrypted backup of private.db and every student file in the private data folder.
 * The database is copied with SQLite's online backup, so the dashboard can keep working. A failed
 * check never blocks a backup: a backup of imperfect data beats none. The header records the
 * result instead.
 * @param {PrivateStore} store
 * @param {BackupOptions} options
 * @returns {Promise<{ file: string, header: BackupHeader }>}
 */
export async function createBackup(store, { passphrase, to, workspace, now = new Date(), cost = DEFAULT_COST }) {
	assertPassphrase(passphrase);
	const dest = path.resolve(to ?? path.join(store.folder, BACKUP_FOLDER));
	await mkdir(dest, { recursive: true, mode: 0o700 });
	const stamp = now.toISOString().replace(/\.\d+Z$/, "Z").replaceAll(":", "-");
	const file = path.join(dest, `course-kit-backup-${stamp}${BACKUP_EXTENSION}`);
	const temp = path.join(store.folder, `.snapshot-${randomBytes(4).toString("hex")}.db`);
	const partial = `${file}.${randomBytes(4).toString("hex")}.tmp`;
	try {
		await snapshot(store.db, temp);
		await chmod(temp, 0o600);
		const files = await studentFiles(store.folder, dest);
		const result = workspace ? checkPrivateStore(store, workspace) : undefined;
		const kdf = /** @type {const} */ ({ name: "scrypt", N: cost, r: 8, p: 1, salt: randomBytes(16).toString("base64") });
		const iv = randomBytes(12);
		const { key, keyCheck } = await keys(passphrase, kdf);
		/** @type {BackupHeader} */
		const header = {
			format: FORMAT,
			createdAt: now.toISOString(),
			...(workspace && { workspaceId: workspace.config.id }),
			versions: store.versions,
			counts: tableCounts(store),
			files: files.length,
			...(result && { check: { errors: result.issues.filter((i) => i.severity === "error").length, warnings: result.issues.filter((i) => i.severity === "warning").length } }),
			kdf,
			cipher: { name: "aes-256-gcm", iv: iv.toString("base64") },
			keyCheck: keyCheck.toString("base64"),
		};
		const prefix = prefixOf(header);
		const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: TAG_LENGTH }).setAAD(prefix);

		const entries = [{ name: DB_FILE, full: temp }, ...files.map((rel) => ({ name: `files/${rel.split(path.sep).join("/")}`, full: path.join(store.folder, rel) }))];
		async function* body() {
			for (const { name, full } of entries) {
				yield entryHead(name, (await stat(full)).size);
				yield* createReadStream(full);
			}
			yield Buffer.alloc(4); // a zero-length name ends the archive
		}
		await writeFile(partial, prefix, { flag: "wx", mode: 0o600 });
		await pipeline(body, cipher, createWriteStream(partial, { flags: "a" }));
		await appendFile(partial, cipher.getAuthTag());
		const handle = await open(partial, "r+");
		await handle.sync().finally(() => handle.close());
		await rename(partial, file);
		return { file, header };
	} finally {
		await Promise.all([rm(temp, { force: true }), rm(partial, { force: true })]);
	}
}

/**
 * Reads a backup's header and checks the passphrase, without decrypting the body.
 * @param {string} file
 * @param {string} passphrase
 * @returns {Promise<{ header: BackupHeader, prefix: Buffer, key: Buffer, size: number }>}
 * @throws {Error} when the file is not a backup or the passphrase is wrong
 */
async function unlock(file, passphrase) {
	const handle = await open(file, "r");
	try {
		const { size } = await handle.stat();
		const fixed = Buffer.alloc(MAGIC.length + 5);
		await handle.read(fixed, 0, fixed.length, 0);
		if (!fixed.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error(`${path.basename(file)} is not a course-kit backup.`);
		const format = fixed.readUInt8(MAGIC.length);
		if (format !== FORMAT) throw new Error(`${path.basename(file)} uses backup format ${format}; update course-kit to restore it.`);
		const length = fixed.readUInt32BE(MAGIC.length + 1);
		if (fixed.length + length + TAG_LENGTH > size) throw new Error(`${path.basename(file)} is cut short.`);
		const json = Buffer.alloc(length);
		await handle.read(json, 0, length, fixed.length);
		const header = /** @type {BackupHeader} */ (JSON.parse(json.toString("utf8")));
		const { key, keyCheck } = await keys(passphrase, header.kdf);
		const expected = Buffer.from(header.keyCheck, "base64");
		if (expected.length !== keyCheck.length || !timingSafeEqual(expected, keyCheck)) throw new Error("That passphrase does not open this backup.");
		return { header, prefix: Buffer.concat([fixed, json]), key, size };
	} finally {
		await handle.close();
	}
}

/**
 * Splits the decrypted archive into files under `into`. Rejects names that would land outside it.
 * @param {AsyncIterable<Buffer>} source
 * @param {string} into
 */
async function unpack(source, into) {
	/** @type {Buffer<ArrayBufferLike>} */
	let buffer = Buffer.alloc(0);
	/** @type {import("node:fs").WriteStream | undefined} */
	let out;
	let remaining = 0n;
	let ended = false;
	const take = async () => {
		for (;;) {
			if (out) {
				if (buffer.length === 0) return;
				const n = Number(remaining < BigInt(buffer.length) ? remaining : BigInt(buffer.length));
				if (!out.write(buffer.subarray(0, n))) await once(out, "drain");
				buffer = buffer.subarray(n);
				remaining -= BigInt(n);
				if (remaining === 0n) {
					out.end();
					await once(out, "close");
					out = undefined;
				}
				continue;
			}
			if (ended) {
				if (buffer.length) throw new Error("The backup has data after its end marker.");
				return;
			}
			if (buffer.length < 4) return;
			const nameLength = buffer.readUInt32BE(0);
			if (nameLength === 0) {
				ended = true;
				buffer = buffer.subarray(4);
				continue;
			}
			if (buffer.length < 4 + nameLength + 8) return;
			const name = buffer.subarray(4, 4 + nameLength).toString("utf8");
			remaining = buffer.readBigUInt64BE(4 + nameLength);
			buffer = buffer.subarray(4 + nameLength + 8);
			const target = path.resolve(into, ...name.split("/"));
			const rel = path.relative(into, target);
			if (!rel || rel.startsWith("..") || path.isAbsolute(rel) || name.includes("\\")) throw new Error(`The backup holds an unsafe path: ${name}`);
			await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
			out = createWriteStream(target, { flags: "wx", mode: 0o600 });
			if (remaining === 0n) {
				out.end();
				await once(out, "close");
				out = undefined;
			}
		}
	};
	for await (const chunk of source) {
		buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk;
		await take();
	}
	if (out || !ended) throw new Error("The backup ends in the middle of a file.");
}

/**
 * Decrypts a backup into an empty folder: private.db at its top and student files under `files/`.
 * Nothing is trusted until the whole body authenticates, so callers must only use `into` after
 * this resolves.
 * @param {string} file
 * @param {string} passphrase
 * @param {string} into
 * @param {PrivatePlugin[]} [plugins] enabled plugins, whose migrations this kit knows
 * @returns {Promise<BackupHeader>}
 */
async function extract(file, passphrase, into, plugins = []) {
	const { header, prefix, key, size } = await unlock(file, passphrase);
	const handle = await open(file, "r");
	const tag = Buffer.alloc(TAG_LENGTH);
	try {
		await handle.read(tag, 0, TAG_LENGTH, size - TAG_LENGTH);
	} finally {
		await handle.close();
	}
	const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(header.cipher.iv, "base64"), { authTagLength: TAG_LENGTH }).setAAD(prefix).setAuthTag(tag);
	try {
		await pipeline(createReadStream(file, { start: prefix.length, end: size - TAG_LENGTH - 1 }), decipher, (source) => unpack(source, into));
	} catch (error) {
		const message = /** @type {Error} */ (error).message;
		if (/authenticate/.test(message)) throw new Error(`${path.basename(file)} has been changed or damaged since it was made.`, { cause: error });
		throw error;
	}

	const db = new DatabaseSync(path.join(into, DB_FILE), { readOnly: true });
	try {
		const result = /** @type {{ integrity_check: string }} */ (db.prepare("PRAGMA integrity_check").get());
		if (result.integrity_check !== "ok") throw new Error(`The database in ${path.basename(file)} is damaged: ${result.integrity_check}`);
	} finally {
		db.close();
	}
	const known = new Map([[coreMigrations().owner, coreMigrations().migrations.length], ...plugins.map((p) => /** @type {[string, number]} */ ([p.owner, p.migrations?.length ?? 0]))]);
	for (const [owner, version] of Object.entries(header.versions)) {
		if (version > (known.get(owner) ?? 0)) throw new Error(`${path.basename(file)} was made by a newer course-kit (${owner} migration ${version}). Update course-kit before restoring it.`);
	}
	return header;
}

/**
 * @typedef {object} BackupSummary what a backup holds, for "restore with compare"
 * @property {BackupHeader} header
 * @property {Record<string, { backup: number, current?: number }>} tables
 */

/**
 * Decrypts a backup to a temporary folder, verifies it and reports what it holds, then removes
 * the plaintext. Pass the open store to compare row counts with the current data.
 * @param {string} file
 * @param {{ passphrase: string, compareWith?: PrivateStore, plugins?: PrivatePlugin[] }} options
 * @returns {Promise<BackupSummary>}
 */
export async function inspectBackup(file, { passphrase, compareWith, plugins = compareWith?.plugins }) {
	const dir = await mkdtemp(path.join(os.tmpdir(), "course-kit-inspect-"));
	try {
		const header = await extract(file, passphrase, dir, plugins);
		const current = compareWith ? tableCounts(compareWith) : {};
		/** @type {BackupSummary["tables"]} */
		const tables = {};
		for (const [name, n] of Object.entries(header.counts)) tables[name] = compareWith ? { backup: n, current: current[name] ?? 0 } : { backup: n };
		return { header, tables };
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}

/**
 * Replaces the private data folder's contents with a backup. Close the store first. What was
 * there moves to a `.before-restore-<time>` folder beside the data, so a restore can be undone.
 * Backups in the folder stay where they are.
 * @param {string} file
 * @param {{ passphrase: string, folder: string, plugins?: PrivatePlugin[], now?: Date }} options
 * @returns {Promise<{ header: BackupHeader, previous: string }>} `previous` holds the replaced data
 */
export async function restoreBackup(file, { passphrase, folder, plugins, now = new Date() }) {
	await mkdir(folder, { recursive: true, mode: 0o700 });
	const staging = await mkdtemp(path.join(folder, ".restore-"));
	try {
		const header = await extract(file, passphrase, staging, plugins);
		const previous = path.join(folder, `.before-restore-${now.toISOString().replace(/\.\d+Z$/, "Z").replaceAll(":", "-")}`);
		await mkdir(previous, { mode: 0o700 });
		const keep = new Set([BACKUP_FOLDER]);
		for (const name of await readdir(folder)) {
			if (name.startsWith(".") || keep.has(name)) continue;
			await rename(path.join(folder, name), path.join(previous, name));
		}
		await rename(path.join(staging, DB_FILE), path.join(folder, DB_FILE));
		for (const name of await readdir(path.join(staging, "files")).catch(() => [])) await rename(path.join(staging, "files", name), path.join(folder, name));
		return { header, previous };
	} finally {
		await rm(staging, { recursive: true, force: true });
	}
}

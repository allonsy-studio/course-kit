/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, realpathSync } from "node:fs";
import { appendFile, copyFile, mkdir, mkdtemp, open, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { backup as snapshot, DatabaseSync } from "node:sqlite";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { checkPrivateStore } from "./check.js";
import { BACKUP_FOLDER, claimFolder, DB_FILE, DB_FILES, isKitEntry, isSystemFile, makePrivate, REPLACED_PREFIX, SNAPSHOT_PREFIX, STAGING_PREFIX, swapEntries, swapInterrupted, undoSwap } from "./folder.js";
import { coreMigrations, schemaVersions } from "./migrations.js";
import { MIN_PASSPHRASE, passphraseProblem } from "./passphrase.js";
import { expandHome, privateFolder } from "./store.js";

/** @typedef {import("../workspace/types.js").Workspace} Workspace */
/** @typedef {import("./store.js").PrivatePlugin} PrivatePlugin */
/** @typedef {import("./store.js").PrivateStore} PrivateStore */

const derive = /** @type {(password: string, salt: Buffer, length: number, options: import("node:crypto").ScryptOptions) => Promise<Buffer>} */ (promisify(scrypt));

/** First bytes of every backup file. */
const MAGIC = Buffer.from("CKBACKUP");
const FORMAT = 1;
const TAG_LENGTH = 16;
/** Magic, format and header length. */
const FIXED_LENGTH = MAGIC.length + 5;
/** SHA-256 of everything before it. Tells damage apart from a wrong passphrase. */
const CHECKSUM_LENGTH = 32;
/** Limits on what a file can ask for, so a damaged or crafted one cannot use up the computer. */
const MAX_HEADER = 2 ** 20;
const MAX_NAME = 2 ** 14;
/** The highest scrypt N accepted: 256 MiB, one step above the default. */
const MAX_COST = 2 ** 18;
const CHECK_TEXT = "course-kit backup check";
export { MIN_PASSPHRASE };
/** File extension of a backup. */
export const BACKUP_EXTENSION = ".ckbackup";
export { BACKUP_FOLDER };
/** Where a files-only restore puts a database that was damaged when it was backed up. */
export const DAMAGED_DB = "private-damaged.db";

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
 * @property {true} [damaged] the database was damaged when this was made; the student files are fine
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

/** @param {Buffer} bytes */
const sha256 = (bytes) => createHash("sha256").update(bytes).digest();

/**
 * The bytes before the encrypted body: magic, format, header length, header JSON, checksum.
 * Later formats keep this layout, so any version can tell a damaged file from a newer one.
 * @param {BackupHeader} header
 */
function prefixOf(header) {
	const json = Buffer.from(JSON.stringify(header));
	const fixed = Buffer.alloc(FIXED_LENGTH);
	MAGIC.copy(fixed);
	fixed.writeUInt8(FORMAT, MAGIC.length);
	fixed.writeUInt32BE(json.length, MAGIC.length + 1);
	const bytes = Buffer.concat([fixed, json]);
	return Buffer.concat([bytes, sha256(bytes)]);
}

/**
 * Whether a header asks for the ciphers and costs this version uses.
 * @param {BackupHeader} header
 */
function isUsable({ kdf, cipher, keyCheck, versions, counts }) {
	const holds = (/** @type {unknown} */ text, /** @type {number} */ length) => typeof text === "string" && Buffer.from(text, "base64").length === length;
	const cost = kdf?.name === "scrypt" && Number.isInteger(kdf.N) && kdf.N > 1 && kdf.N <= MAX_COST && Number.isInteger(Math.log2(kdf.N)) && kdf.r === 8 && kdf.p === 1;
	return cost && holds(kdf.salt, 16) && cipher?.name === "aes-256-gcm" && holds(cipher.iv, 12) && holds(keyCheck, 32) && [versions, counts].every((v) => v !== null && typeof v === "object");
}

/**
 * What a backup carries from the private data folder, relative to it. Leaves out the live
 * database (a snapshot goes in instead), the kit's own temporary entries, system files such as
 * .DS_Store, and backups.
 * @param {string} folder
 * @param {string} backups absolute backup folder, left out if inside `folder`
 * @returns {Promise<{ files: string[], skipped: string[] }>} `skipped` lists links and other entries that are not plain files
 */
async function studentFiles(folder, backups) {
	const entries = await readdir(folder, { recursive: true, withFileTypes: true });
	/** @type {string[]} */
	const files = [];
	/** @type {string[]} */
	const skipped = [];
	for (const entry of entries) {
		if (entry.isDirectory()) continue;
		const full = path.join(entry.parentPath, entry.name);
		const rel = path.relative(folder, full);
		const [top] = rel.split(path.sep);
		if (DB_FILES.includes(rel) || isKitEntry(top) || top === BACKUP_FOLDER || isSystemFile(entry.name)) continue;
		if (full.startsWith(backups + path.sep) || entry.name.endsWith(BACKUP_EXTENSION)) continue;
		(entry.isFile() ? files : skipped).push(rel);
	}
	return { files: files.sort(), skipped: skipped.sort() };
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

/**
 * Reads a closed database file in full to see whether it is sound.
 * @param {string} file
 * @returns {{ problem?: string, counts: Record<string, number>, versions: Record<string, number> }}
 */
function examine(file) {
	/** @type {DatabaseSync | undefined} */
	let db;
	try {
		db = new DatabaseSync(file, { readOnly: true });
		const { integrity_check: result } = /** @type {{ integrity_check: string }} */ (db.prepare("PRAGMA integrity_check").get());
		if (result !== "ok") return { problem: result, counts: {}, versions: {} };
		return { counts: tableCounts(db), versions: schemaVersions(db) };
	} catch (error) {
		return { problem: /** @type {Error} */ (error).message, counts: {}, versions: {} };
	} finally {
		db?.close();
	}
}

/**
 * Copies the live database to `temp`. SQLite refuses to copy some damaged databases; those are
 * copied byte for byte, with any writes still in the -wal file, so nothing recoverable is lost.
 * @param {PrivateStore} store
 * @param {string} temp
 * @returns {Promise<{ name: string, full: string }[]>} archive entries
 */
async function copyDatabase(store, temp) {
	const main = { name: DB_FILE, full: temp };
	await writeFile(temp, "", { flag: "wx", mode: 0o600 });
	try {
		await snapshot(store.db, temp);
		return [main];
	} catch (error) {
		if (!/malformed|not a database|disk image/.test(/** @type {Error} */ (error).message)) throw error;
	}
	await copyFile(store.file, temp);
	if (!existsSync(`${store.file}-wal`)) return [main];
	await copyFile(`${store.file}-wal`, `${temp}-wal`);
	return [main, { name: `${DB_FILE}-wal`, full: `${temp}-wal` }];
}

/**
 * Streams one file, exactly `size` bytes, so a file that grows meanwhile still fits its entry.
 * @param {string} name in the archive
 * @param {string} full
 */
async function* readEntry(name, full) {
	const handle = await open(full, "r");
	try {
		const { size } = await handle.stat();
		yield entryHead(name, size);
		let read = 0;
		if (size > 0) {
			for await (const chunk of handle.createReadStream({ start: 0, end: size - 1, autoClose: false })) {
				read += chunk.length;
				yield chunk;
			}
		}
		if (read < size) throw new Error(`${path.basename(full)} changed while the backup was running. Back up again.`);
	} finally {
		await handle.close();
	}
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
 * Writes an encrypted backup of private.db and every student file in the private data folder,
 * then reads it back before reporting success. The database is copied with SQLite's online
 * backup, so the dashboard can keep working. Neither a failed check nor a damaged database
 * blocks a backup: `header.check` and `header.damaged` record them instead, and callers should
 * show both.
 * @param {PrivateStore} store
 * @param {BackupOptions} options
 * @returns {Promise<{ file: string, header: BackupHeader, skipped: string[] }>} `skipped` lists entries that are not plain files, such as links
 */
export async function createBackup(store, { passphrase, to, workspace, now = new Date(), cost = DEFAULT_COST }) {
	const weak = passphraseProblem(passphrase);
	if (weak) throw new Error(weak);
	const dest = path.resolve(to ?? path.join(store.folder, BACKUP_FOLDER));
	await mkdir(dest, { recursive: true, mode: 0o700 });
	const stamp = now.toISOString().replace(/\.\d+Z$/, "Z").replaceAll(":", "-");
	const base = path.join(dest, `course-kit-backup-${stamp}`);
	const temp = path.join(store.folder, `${SNAPSHOT_PREFIX}${randomBytes(4).toString("hex")}.db`);
	const partial = `${base}.${randomBytes(4).toString("hex")}.tmp`;
	try {
		const database = await copyDatabase(store, temp);
		const { files, skipped } = await studentFiles(store.folder, dest);
		// Opening a copy can fold its -wal file in, so a copy that has one is only sent, not opened.
		const { problem, counts, versions } = database.length > 1 ? { problem: "damaged", counts: {}, versions: {} } : examine(temp);
		const kdf = /** @type {const} */ ({ name: "scrypt", N: cost, r: 8, p: 1, salt: randomBytes(16).toString("base64") });
		const iv = randomBytes(12);
		const { key, keyCheck } = await keys(passphrase, kdf);
		/** @type {BackupHeader} */
		const header = {
			format: FORMAT,
			createdAt: now.toISOString(),
			...(workspace && { workspaceId: workspace.config.id }),
			versions,
			counts,
			files: files.length,
			...(problem !== undefined && { damaged: /** @type {const} */ (true) }),
			...(workspace && { check: checkSummary(store, workspace) }),
			kdf,
			cipher: { name: "aes-256-gcm", iv: iv.toString("base64") },
			keyCheck: keyCheck.toString("base64"),
		};
		const prefix = prefixOf(header);
		const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: TAG_LENGTH }).setAAD(prefix);

		const entries = [...database, ...files.map((rel) => ({ name: `files/${rel.split(path.sep).join("/")}`, full: path.join(store.folder, rel) }))];
		async function* body() {
			for (const { name, full } of entries) yield* readEntry(name, full);
			yield Buffer.alloc(4); // a zero-length name ends the archive
		}
		await writeFile(partial, prefix, { flag: "wx", mode: 0o600 });
		await pipeline(body, cipher, createWriteStream(partial, { flags: "a" }));
		await appendFile(partial, cipher.getAuthTag());
		const handle = await open(partial, "r+");
		const { size } = await handle
			.sync()
			.then(() => handle.stat())
			.finally(() => handle.close());

		let found = 0;
		await decrypt(partial, { header, prefix, key, size }, (source) =>
			unpack(source, async () => {
				found++;
				return undefined;
			}),
		);
		if (found !== entries.length) throw new Error("The backup could not be read back. Back up again.");
		return { file: await publish(partial, base), header, skipped };
	} finally {
		await Promise.all([temp, `${temp}-wal`, `${temp}-shm`, `${temp}-journal`, partial].map((f) => rm(f, { force: true })));
	}
}

/**
 * Gives a finished backup its name, without replacing one made in the same second.
 * @param {string} partial
 * @param {string} base path without the extension
 * @returns {Promise<string>}
 */
async function publish(partial, base) {
	for (let n = 1; ; n++) {
		const file = `${base}${n === 1 ? "" : `-${n}`}${BACKUP_EXTENSION}`;
		try {
			await writeFile(file, "", { flag: "wx", mode: 0o600 });
		} catch (error) {
			if (/** @type {NodeJS.ErrnoException} */ (error).code === "EEXIST") continue;
			throw error;
		}
		try {
			await rename(partial, file);
			return file;
		} catch (error) {
			await rm(file, { force: true });
			throw error;
		}
	}
}

/**
 * How many problems the check finds. One that cannot finish, as with a damaged database, counts as an error.
 * @param {PrivateStore} store
 * @param {Workspace} workspace
 */
function checkSummary(store, workspace) {
	try {
		const { issues } = checkPrivateStore(store, workspace);
		return { errors: issues.filter((i) => i.severity === "error").length, warnings: issues.filter((i) => i.severity === "warning").length };
	} catch {
		return { errors: 1, warnings: 0 };
	}
}

/** @param {string} file @param {unknown} [cause] */
const damagedError = (file, cause) => new Error(`${path.basename(file)} has been changed or damaged since it was made. Try another copy or an older backup.`, { cause });

/** The passphrase does not open this backup. */
export class WrongPassphraseError extends Error {
	constructor() {
		super("That passphrase does not open this backup.");
		this.name = "WrongPassphraseError";
	}
}

/**
 * Reads the part of a backup that is not encrypted.
 * @param {string} file
 * @returns {Promise<{ header: BackupHeader, prefix: Buffer, size: number }>}
 * @throws {Error} when the file is not a backup or is damaged
 */
async function readPrefix(file) {
	const handle = await open(file, "r");
	/** @type {Buffer} */
	let prefix;
	/** @type {number} */
	let size;
	try {
		({ size } = await handle.stat());
		const fixed = Buffer.alloc(FIXED_LENGTH);
		await handle.read(fixed, 0, FIXED_LENGTH, 0);
		if (!fixed.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error(`${path.basename(file)} is not a course-kit backup, or its start is damaged.`);
		const length = fixed.readUInt32BE(MAGIC.length + 1);
		if (length > MAX_HEADER || FIXED_LENGTH + length + CHECKSUM_LENGTH + TAG_LENGTH >= size) throw damagedError(file);
		prefix = Buffer.alloc(FIXED_LENGTH + length + CHECKSUM_LENGTH);
		await handle.read(prefix, 0, prefix.length, 0);
	} finally {
		await handle.close();
	}
	const checked = prefix.subarray(0, -CHECKSUM_LENGTH);
	if (!sha256(checked).equals(prefix.subarray(-CHECKSUM_LENGTH))) throw damagedError(file);
	const format = prefix.readUInt8(MAGIC.length);
	if (format !== FORMAT) throw new Error(`${path.basename(file)} uses backup format ${format}. Update course-kit to restore it.`);
	const header = /** @type {BackupHeader} */ (JSON.parse(checked.subarray(FIXED_LENGTH).toString("utf8")));
	if (!isUsable(header)) throw new Error(`${path.basename(file)} has settings this course-kit does not accept. It was changed, or made by a newer version.`);
	return { header, prefix, size };
}

/**
 * What a backup says about itself, for listing backups. It needs no passphrase, so it is not proof
 * against tampering; a restore checks that.
 * @param {string} file
 * @returns {Promise<BackupHeader>}
 * @throws {Error} when the file is not a backup or is damaged
 */
export const readBackupHeader = async (file) => (await readPrefix(file)).header;

/**
 * Reads a backup's header and checks the passphrase, without decrypting the body.
 * @param {string} file
 * @param {string} passphrase
 * @returns {Promise<{ header: BackupHeader, prefix: Buffer, key: Buffer, size: number }>}
 * @throws {WrongPassphraseError}
 * @throws {Error} when the file is not a backup or is damaged
 */
async function unlock(file, passphrase) {
	const { header, prefix, size } = await readPrefix(file);
	const { key, keyCheck } = await keys(passphrase, header.kdf);
	if (!timingSafeEqual(Buffer.from(header.keyCheck, "base64"), keyCheck)) throw new WrongPassphraseError();
	return { header, prefix, key, size };
}

/** @typedef {Awaited<ReturnType<typeof unlock>>} Unlocked */

/**
 * Decrypts a backup's body into `read`. What `read` receives is not trustworthy until this
 * resolves, which means the whole body authenticated.
 * @param {string} file
 * @param {Unlocked} unlocked
 * @param {(source: AsyncIterable<Buffer>) => Promise<void>} read
 */
async function decrypt(file, { header, prefix, key, size }, read) {
	const handle = await open(file, "r");
	const tag = Buffer.alloc(TAG_LENGTH);
	try {
		await handle.read(tag, 0, TAG_LENGTH, size - TAG_LENGTH);
	} finally {
		await handle.close();
	}
	const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(header.cipher.iv, "base64"), { authTagLength: TAG_LENGTH }).setAAD(prefix).setAuthTag(tag);
	try {
		await pipeline(createReadStream(file, { start: prefix.length, end: size - TAG_LENGTH - 1 }), decipher, read);
	} catch (error) {
		if (/authenticate/.test(/** @type {Error} */ (error).message)) throw damagedError(file, error);
		throw error;
	}
}

/**
 * Decrypts the whole body once and throws it away, so nothing from a damaged or crafted file is
 * parsed or written to disk.
 * @param {string} file
 * @param {Unlocked} unlocked
 */
const authenticate = (file, unlocked) =>
	decrypt(file, unlocked, async (source) => {
		for await (const chunk of source) void chunk;
	});

/**
 * Splits the decrypted archive into its entries.
 * @param {AsyncIterable<Buffer>} source
 * @param {(name: string) => Promise<import("node:fs/promises").FileHandle | undefined>} openEntry where an entry goes; undefined discards it
 */
async function unpack(source, openEntry) {
	/** @type {Buffer<ArrayBufferLike>} */
	let buffer = Buffer.alloc(0);
	/** @type {import("node:fs/promises").FileHandle | undefined} */
	let out;
	let remaining = 0n;
	let ended = false;
	const take = async () => {
		for (;;) {
			if (remaining > 0n) {
				if (buffer.length === 0) return;
				const n = Number(remaining < BigInt(buffer.length) ? remaining : BigInt(buffer.length));
				await out?.appendFile(buffer.subarray(0, n));
				buffer = buffer.subarray(n);
				remaining -= BigInt(n);
				continue;
			}
			await out?.close();
			out = undefined;
			if (ended) {
				if (buffer.length) throw new Error("The backup has data after its end marker.");
				return;
			}
			if (buffer.length < 4) return;
			const nameLength = buffer.readUInt32BE(0);
			if (nameLength > MAX_NAME) throw new Error("The backup holds a name that is too long.");
			if (nameLength === 0) {
				ended = true;
				buffer = buffer.subarray(4);
				continue;
			}
			if (buffer.length < 4 + nameLength + 8) return;
			const name = buffer.subarray(4, 4 + nameLength).toString("utf8");
			remaining = buffer.readBigUInt64BE(4 + nameLength);
			buffer = buffer.subarray(4 + nameLength + 8);
			out = await openEntry(name);
		}
	};
	try {
		for await (const chunk of source) {
			buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk;
			await take();
		}
		if (remaining > 0n || !ended) throw new Error("The backup ends in the middle of a file.");
	} finally {
		await out?.close();
	}
}

/**
 * A name this computer can store. Windows forbids some characters that Mac and Linux allow.
 * @param {string} part one folder or file name
 * @param {NodeJS.Platform} [platform]
 */
export function localName(part, platform = process.platform) {
	if (platform !== "win32") return part;
	// eslint-disable-next-line no-control-regex -- Windows forbids control characters in names
	return part.replace(/[<>:"|?*\\\u0000-\u001f]/g, "_").replace(/[. ]$/, "_");
}

/**
 * Creates the file for an archive entry under `into`. A name already taken there, as when a
 * Mac meets files that differ only in case, gets a number.
 * @param {string} into
 * @param {string} name with forward slashes
 */
async function createEntry(into, name) {
	const parts = name.split("/");
	if (parts.some((part) => !part || part === "." || part === ".." || part.includes("\0")) || isKitEntry(parts[0])) throw new Error(`The backup holds an unsafe path: ${name}`);
	const target = path.join(into, ...parts.map((part) => localName(part)));
	await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
	const { dir, name: stem, ext } = path.parse(target);
	for (let n = 1; ; n++) {
		try {
			return await open(n === 1 ? target : path.join(dir, `${stem} (${n})${ext}`), "wx", 0o600);
		} catch (error) {
			if (/** @type {NodeJS.ErrnoException} */ (error).code !== "EEXIST") throw error;
		}
	}
}

/**
 * @typedef {object} ExtractOptions
 * @property {PrivatePlugin[]} [plugins] enabled plugins, whose migrations this kit knows
 * @property {boolean} [filesOnly] leave out the database, except a damaged one, which lands in {@link DAMAGED_DB}
 */

/**
 * Decrypts a backup into an empty folder, laid out like the private data folder. Callers must
 * only use `into` after this resolves.
 * @param {string} file
 * @param {string} passphrase
 * @param {string} into
 * @param {ExtractOptions} [options]
 * @returns {Promise<{ header: BackupHeader, pluginsOff: string[] }>}
 */
async function extract(file, passphrase, into, { plugins = [], filesOnly = false } = {}) {
	const unlocked = await unlock(file, passphrase);
	const { header } = unlocked;
	const base = path.basename(file);
	if (header.damaged && !filesOnly) throw new Error(`The database in ${base} was already damaged when the backup was made. Choose an older backup, or restore only its student files.`);
	await authenticate(file, unlocked);
	await decrypt(file, unlocked, (source) =>
		unpack(source, async (name) => {
			if (name.startsWith("files/")) return createEntry(into, name.slice("files/".length));
			if (name !== DB_FILE && name !== `${DB_FILE}-wal`) throw new Error(`The backup holds an unsafe path: ${name}`);
			if (!filesOnly) return createEntry(into, name);
			return header.damaged ? createEntry(into, name.replace(DB_FILE, DAMAGED_DB)) : undefined;
		}),
	);
	if (filesOnly) return { header, pluginsOff: [] };

	const db = path.join(into, DB_FILE);
	const { problem } = examine(db);
	if (problem !== undefined) throw new Error(`The database in ${base} is damaged: ${problem}`);
	await Promise.all(["-wal", "-shm"].map((end) => rm(db + end, { force: true })));
	return { header, pluginsOff: checkVersions(base, header, plugins) };
}

/**
 * @param {string} base the backup's file name
 * @param {BackupHeader} header
 * @param {PrivatePlugin[]} plugins
 * @returns {string[]} plugins that are off here but have data in the backup; it comes back when they are turned on
 * @throws {Error} when the backup's tables are newer than this code
 */
function checkVersions(base, header, plugins) {
	const core = coreMigrations();
	const known = new Map([[core.owner, core.migrations.length], ...plugins.map((p) => /** @type {[string, number]} */ ([p.owner, p.migrations?.length ?? 0]))]);
	for (const [owner, version] of Object.entries(header.versions)) {
		const name = owner === core.owner ? "course-kit" : owner;
		if (version > (known.get(owner) ?? version)) throw new Error(`${base} was made by a newer ${name} (migration ${version}). Update ${name} before restoring it.`);
	}
	return Object.keys(header.versions).filter((owner) => !known.has(owner));
}

/**
 * @typedef {object} BackupSummary what a backup holds, for "restore with compare"
 * @property {BackupHeader} header
 * @property {Record<string, { backup: number, current?: number }>} tables empty when the backed-up database was damaged
 * @property {string[]} pluginsOff plugins that are off here but have data in the backup
 */

/**
 * Checks that a backup is intact and opens with the passphrase, and reports what it holds.
 * Writes nothing to disk. Pass the open store to compare row counts with the current data.
 * @param {string} file
 * @param {{ passphrase: string, compareWith?: PrivateStore, plugins?: PrivatePlugin[] }} options
 * @returns {Promise<BackupSummary>}
 */
export async function inspectBackup(file, { passphrase, compareWith, plugins = compareWith?.plugins ?? [] }) {
	const unlocked = await unlock(file, passphrase);
	const { header } = unlocked;
	await authenticate(file, unlocked);
	const pluginsOff = checkVersions(path.basename(file), header, plugins);
	const current = compareWith ? tableCounts(compareWith) : {};
	/** @type {BackupSummary["tables"]} */
	const tables = {};
	for (const [name, n] of Object.entries(header.counts)) tables[name] = compareWith ? { backup: n, current: current[name] ?? 0 } : { backup: n };
	return { header, tables, pluginsOff };
}

/**
 * The entry at the top of `folder` that holds `inside`, if any.
 * @param {string} folder
 * @param {string} inside
 */
function topEntry(folder, inside) {
	if (!existsSync(inside)) return undefined;
	const [top] = path.relative(realpathSync.native(folder), realpathSync.native(inside)).split(path.sep);
	return top && top !== ".." && !path.isAbsolute(top) ? top : undefined;
}

/**
 * @typedef {object} RestoreOptions
 * @property {string} passphrase
 * @property {string} folder the private data folder, or an empty folder to restore beside it
 * @property {PrivatePlugin[]} [plugins] enabled plugins
 * @property {boolean} [filesOnly] restore the student files and leave the current database alone
 * @property {string} [backupFolder] from {@link backupFolder}, so it stays where it is
 * @property {Date} [now]
 */

/**
 * Replaces the private data folder's contents with a backup. All of it changes or none does: a
 * failure puts everything back, and so does the next open after a crash. What was there moves to
 * a `.before-restore-<time>` folder beside the data, so a restore can be undone. Backups in the
 * folder stay where they are.
 * @param {string} file
 * @param {RestoreOptions} options
 * @returns {Promise<{ header: BackupHeader, previous: string, pluginsOff: string[] }>} `previous` holds the
 *   replaced data; `pluginsOff` names plugins to turn on to see all of the restored data
 * @throws {Error} while a store in the folder is open
 */
export async function restoreBackup(file, { passphrase, folder, plugins, filesOnly = false, backupFolder: backups, now = new Date() }) {
	makePrivate(folder);
	const lock = claimFolder(folder);
	/** @type {string | undefined} */
	let staging;
	try {
		undoSwap(folder);
		staging = await mkdtemp(path.join(folder, STAGING_PREFIX));
		const { header, pluginsOff } = await extract(file, passphrase, staging, { plugins, filesOnly });
		const incoming = await readdir(staging);
		const source = topEntry(folder, file);
		if (source && incoming.includes(source)) throw new Error(`${path.basename(file)} is inside ${source}, which it would replace. Copy the backup somewhere else and restore that copy.`);
		const configured = backups && topEntry(folder, backups);
		const keep = new Set([BACKUP_FOLDER, source, ...(configured && !incoming.includes(configured) ? [configured] : []), ...(filesOnly ? DB_FILES : [])]);
		const out = (await readdir(folder)).filter((name) => !isKitEntry(name) && !keep.has(name));

		const stamp = `${REPLACED_PREFIX}${now.toISOString().replace(/\.\d+Z$/, "Z").replaceAll(":", "-")}`;
		let previous = stamp;
		for (let n = 2; existsSync(path.join(folder, previous)); n++) previous = `${stamp}-${n}`;
		swapEntries(folder, { staging: path.basename(staging), previous, out, in: incoming });
		return { header, previous: path.join(folder, previous), pluginsOff };
	} finally {
		// If undoing failed too, the next open needs the staged files to finish it.
		if (staging && !swapInterrupted(folder)) await rm(staging, { recursive: true, force: true });
		lock.release();
	}
}

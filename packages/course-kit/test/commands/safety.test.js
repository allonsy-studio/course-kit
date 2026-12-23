/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { initRepo } from "../../lib/commands/git.js";
import { checkPrivacy, findPrivateFiles, parseRemote, privateName, syncService } from "../../lib/commands/safety.js";
import { fakeFetch, gitOut, tempDir } from "./helpers.js";

describe("privateName", () => {
	it.each([
		["grades.db", "a database file"],
		["data/private.sqlite3", "a database file"],
		["private.db-wal", "a database file"],
		[".env", "a key file"],
		["config/.env.local", "a key file"],
		["settings.local.json", "this computer's private settings"],
		["2027-spring.ckbackup", "a backup or grading bundle"],
		["instructor-cnroberts-private/roster.csv", "inside a private data folder"],
		["private/notes.md", "inside a private data folder"],
	])("flags %s", (file, reason) => {
		expect(privateName(file)).toBe(reason);
	});

	it.each(["course.json", ".env.example", "lessons/private-browsing.md", "content/database-design.md", "privacy.md"])("allows %s", (file) => {
		expect(privateName(file)).toBeUndefined();
	});
});

describe("findPrivateFiles", () => {
	it("finds databases by content and name, and files only in history", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "course.json"), "{}");
		await writeFile(path.join(dir, ".env"), "TOKEN=1");
		await initRepo(dir, "first");
		await rm(path.join(dir, ".env"));
		gitOut(dir, "commit", "--quiet", "--all", "--message", "drop key");
		await mkdir(path.join(dir, "data"));
		await writeFile(path.join(dir, "data", "export.bin"), Buffer.concat([Buffer.from("SQLite format 3\0", "latin1"), Buffer.alloc(100)]));
		await writeFile(path.join(dir, "grades.sqlite"), "");
		expect(await findPrivateFiles(dir)).toEqual([
			{ file: ".env", reason: "a key file", history: true },
			{ file: "data/export.bin", reason: "a database file" },
			{ file: "grades.sqlite", reason: "a database file" },
		]);
	});

	it("skips what .gitignore keeps out, since a push never sends it", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, ".gitignore"), "*.db\n");
		await writeFile(path.join(dir, "local.db"), "");
		await initRepo(dir, "first");
		expect(await findPrivateFiles(dir)).toEqual([]);
	});

	it("works before the first commit", async () => {
		const dir = await tempDir();
		gitOut(dir, "init", "--quiet");
		await writeFile(path.join(dir, "settings.local.json"), "{}");
		expect(await findPrivateFiles(dir)).toEqual([{ file: "settings.local.json", reason: "this computer's private settings" }]);
	});
});

describe("parseRemote", () => {
	it.each([
		["git@github.com:allonsy-studio/instructor-cs-210.git", { kind: "github", host: "github.com", owner: "allonsy-studio", repo: "instructor-cs-210" }],
		["https://github.com/allonsy-studio/instructor-cs-210", { kind: "github", host: "github.com", owner: "allonsy-studio", repo: "instructor-cs-210" }],
		["ssh://git@github.com/a/b.git", { kind: "github", host: "github.com", owner: "a", repo: "b" }],
		["https://GitHub.com/a/b.git/", { kind: "github", host: "github.com", owner: "a", repo: "b" }],
		["https://gitlab.example.edu/cs/210.git", { kind: "other", host: "gitlab.example.edu" }],
		["git@gitlab.com:group/sub/repo.git", { kind: "other", host: "gitlab.com" }],
		["/srv/git/course.git", { kind: "local" }],
		["file:///srv/git/course.git", { kind: "local" }],
		["../course.git", { kind: "local" }],
	])("reads %s", (remote, expected) => {
		expect(parseRemote(remote)).toEqual(expected);
	});
});

describe("checkPrivacy", () => {
	it("refuses a public GitHub repo", async () => {
		const fetch = fakeFetch(200, { private: false });
		expect(await checkPrivacy("git@github.com:a/b.git", { fetch, env: {} })).toEqual({ status: "public", message: "a/b is public" });
		expect(fetch.calls[0].url).toBe("https://api.github.com/repos/a/b");
	});

	it("confirms a private repo with a token, and sends the token", async () => {
		const fetch = fakeFetch(200, { private: true });
		expect(await checkPrivacy("https://github.com/a/b", { fetch, env: { GH_TOKEN: "t0k" } })).toMatchObject({ status: "private" });
		expect(new Headers(fetch.calls[0].init?.headers).get("authorization")).toBe("Bearer t0k");
	});

	it("treats a 404 as not public, since signed out a private repo looks missing", async () => {
		expect(await checkPrivacy("git@github.com:a/b.git", { fetch: fakeFetch(404), env: {} })).toEqual({ status: "private", message: "a/b is not public" });
	});

	it("reports rate limits and network failures as errors", async () => {
		expect(await checkPrivacy("git@github.com:a/b.git", { fetch: fakeFetch(403), env: {} })).toMatchObject({ status: "error" });
		const offline = /** @type {typeof fetch} */ (async () => Promise.reject(new TypeError("fetch failed")));
		expect(await checkPrivacy("git@github.com:a/b.git", { fetch: offline, env: {} })).toEqual({ status: "error", message: "couldn't reach GitHub to check a/b: fetch failed" });
	});

	it("can't check other hosts, and needs no check for a local folder", async () => {
		const fetch = fakeFetch(500);
		expect(await checkPrivacy("https://gitlab.example.edu/cs/210.git", { fetch })).toMatchObject({ status: "unverified" });
		expect(await checkPrivacy("/srv/git/course.git", { fetch })).toMatchObject({ status: "local" });
		expect(fetch.calls).toEqual([]);
	});
});

describe("syncService", () => {
	it.each([
		["/Users/ana/Dropbox/teaching", "Dropbox"],
		["/Users/ana/Dropbox (Personal)/teaching", "Dropbox"],
		["/Users/ana/Library/CloudStorage/OneDrive-Personal/courses", "OneDrive"],
		["C:\\Users\\ana\\OneDrive - Example College\\courses", "OneDrive"],
		["/Users/ana/Library/CloudStorage/GoogleDrive-ana@example.com/My Drive/courses", "Google Drive"],
		["/Users/ana/Library/Mobile Documents/com~apple~CloudDocs/courses", "iCloud Drive"],
	])("finds %s", (dir, name) => {
		expect(syncService(dir)).toBe(name);
	});

	it("leaves ordinary folders alone", () => {
		expect(syncService("/Users/ana/teaching/box-of-slides")).toBeUndefined();
	});
});

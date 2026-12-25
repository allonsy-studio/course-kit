/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { expect, test } from "vitest";

import { CLIENT_COPY, COPY_DEFAULTS, copyJson } from "../lib/copy.js";
import { copyDoc } from "../scripts/copy-docs.js";

const root = path.resolve(import.meta.dirname, "..");

/** Every source file that can emit wording: components, layouts, glue, build code and client scripts. */
const sources = [];
for (const dir of ["components", "layouts", "glue", "lib", "assets/scripts"]) {
	const walk = (folder) => {
		for (const entry of fs.readdirSync(path.join(root, folder), { withFileTypes: true })) {
			const relative = path.join(folder, entry.name);
			if (entry.isDirectory()) walk(relative);
			else if (/\.(webc|js)$/.test(entry.name) && relative !== path.join("lib", "copy.js")) sources.push({ file: relative, text: fs.readFileSync(path.join(root, relative), "utf8") });
		}
	};
	walk(dir);
}
// Core uses the `term` and `lessons` wording: every module of its `data` export but the one that defines it.
const coreData = path.dirname(createRequire(import.meta.url).resolve("@allons-y/course-kit/data"));
for (const name of fs.readdirSync(coreData)) if (name !== "words.js") sources.push({ file: `core/${name}`, text: fs.readFileSync(path.join(coreData, name), "utf8") });

/** Keys built from a prefix at run time (`schedule.dueKind` + a kind), so no source names them whole. */
const DYNAMIC_PREFIXES = { schedule: ["dueKind"] };

/** Keys the courses use and the kit's own components do not. None now: the footer's "Open source" link is the kit's, shown when `institution.sourceUrl` is set. */
const COURSE_ONLY = new Set([]);

/** A key's name without its plural variant: `dueInDays_one` is used as `dueInDays`. */
const base = (key) => key.replace(/_(one|other|zero|two|few|many)$/, "");

/** The `ns.key` pairs a file names: `t("ns", "key")`, `copy.ns.key`, and `copy.key` where `copy` was set to one namespace. */
const used = (text) => {
	const found = [];
	for (const match of text.matchAll(/\bt\(\s*"(\w+)"\s*,\s*"(\w+)"/g)) found.push([match[1], match[2]]);
	for (const match of text.matchAll(/\bcopy\.(\w+)\.(\w+)/g)) found.push([match[1], match[2]]);
	for (const match of text.matchAll(/\b(\w+)\s*=\s*(?:\$data\.)?copy\.(\w+)\s*[;,\n)]/g)) {
		for (const use of text.matchAll(new RegExp(`(?<![\\w.\\-/])${match[1]}\\.(\\w+)`, "g"))) found.push([match[2], use[1]]);
	}
	return found;
};

test("every copy key a component, layout or script names exists in the defaults", () => {
	const missing = [];
	for (const { file, text } of sources) {
		for (const [ns, key] of used(text)) {
			if (!(ns in COPY_DEFAULTS)) continue; // a local named `copy`, not the copy layer
			const table = COPY_DEFAULTS[ns];
			const prefixed = (DYNAMIC_PREFIXES[ns] ?? []).includes(key);
			if (!prefixed && !(key in table) && !(`${key}_one` in table) && !(`${key}_other` in table)) missing.push(`${file}: ${ns}.${key}`);
		}
	}
	expect(missing).toStrictEqual([]);
});

test("no copy key is an orphan: each key's name appears in a component, layout, script or build module", () => {
	const orphans = [];
	for (const [ns, table] of Object.entries(COPY_DEFAULTS)) {
		for (const key of Object.keys(table)) {
			if (ns === "code" && key === "languages") continue;
			if (COURSE_ONLY.has(`${ns}.${key}`) || (DYNAMIC_PREFIXES[ns] ?? []).some((prefix) => key.startsWith(prefix))) continue;
			const name = base(key);
			const pattern = new RegExp(`[."'\`]${name}(?![\\w])`);
			if (!sources.some(({ text }) => pattern.test(text))) orphans.push(`${ns}.${key}`);
		}
	}
	expect(orphans).toStrictEqual([]);
});

test("every default is a string, and each _one variant has an _other", () => {
	for (const [ns, table] of Object.entries(COPY_DEFAULTS)) {
		for (const [key, value] of Object.entries(table)) {
			if (ns === "code" && key === "languages") continue;
			expect(typeof value, `${ns}.${key}`).toBe("string");
			if (key.endsWith("_one")) expect(`${base(key)}_other` in table, `${ns}.${key} has no _other`).toBeTruthy();
		}
	}
});

test("docs/copy.md lists every key and is current (run `yarn docs`)", () => {
	expect(fs.readFileSync(path.join(root, "docs", "copy.md"), "utf8")).toBe(copyDoc());
});

/** The namespaces the client scripts read: `t("ns", …)`, `ckCopy.t("ns", …)` and `COPY.ns`, in assets/scripts and in each component's `<script>` tags. */
const clientNamespaces = () => {
	const found = new Set();
	for (const { file, text } of sources) {
		const code = file.startsWith(path.join("assets", "scripts")) ? text : [...text.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]).join("\n");
		for (const match of code.matchAll(/\bt\(\s*"(\w+)"\s*,/g)) found.add(match[1]);
		for (const match of code.matchAll(/ckCopy\.t\(\s*"(\w+)"/g)) found.add(match[1]);
		for (const match of code.matchAll(/\bCOPY\.(\w+)/g)) found.add(match[1]);
	}
	return found;
};

test("CLIENT_COPY lists every namespace a client script reads, and no other", () => {
	const read = clientNamespaces();
	expect([...read].filter((ns) => !CLIENT_COPY.includes(ns) && ns in COPY_DEFAULTS), "read by a script but not in CLIENT_COPY").toStrictEqual([]);
	expect(CLIENT_COPY.filter((ns) => !read.has(ns)), "in CLIENT_COPY but read by no script").toStrictEqual([]);
	expect(CLIENT_COPY.filter((ns) => !(ns in COPY_DEFAULTS)), "not a namespace").toStrictEqual([]);
});

test("#copy-data carries the client namespaces, a course's own, and the page's worksheet copy", () => {
	const data = { copy: { ...COPY_DEFAULTS, demo: { run: "Run" } } };
	const carried = Object.keys(JSON.parse(copyJson(data)));
	expect(!carried.includes("syllabus") && !carried.includes("lessonDetail"), "build-only namespaces stay out").toBeTruthy();
	expect(carried.includes("home") && carried.includes("worksheet")).toBeTruthy();
	expect(Object.keys(JSON.parse(copyJson(data, ["demo"]))).includes("demo")).toBeTruthy();
});

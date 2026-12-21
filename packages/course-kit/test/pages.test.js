/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, expect, test } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const site = path.join(root, "website", "_site");
const prefix = "/course-kit/";

beforeAll(() => {
	const built = spawnSync(process.execPath, [path.join(root, "scripts", "site.js"), "build"], { cwd: root, env: { ...process.env, PATH_PREFIX: prefix }, encoding: "utf8" });
	expect(built.status, built.stderr || built.stdout).toBe(0);
});

/** @param {string} file @returns {string[]} the root-relative links and sources a page holds, outside code */
const links = (file) => {
	const html = fs.readFileSync(file, "utf8").replace(/<(script|style|pre|code)[\s\S]*?<\/\1>/g, "");
	return [...html.matchAll(/\s(?:href|src)="(\/[^"/][^"]*|\/)"/g)].map((match) => match[1]);
};

test("Pages gets the landing site at the root and the preview under components/", () => {
	expect(fs.existsSync(path.join(site, "index.html")), "the landing page").toBeTruthy();
	expect(fs.existsSync(path.join(site, "components", "index.html")), "the preview's index").toBeTruthy();
	expect(fs.existsSync(path.join(site, "components", "components", "ui", "callout", "index.html")), "a component page").toBeTruthy();
});

test("the landing page links under the prefix, and to the preview", () => {
	const found = links(path.join(site, "index.html"));
	expect(found.length >= 3, `found ${found.length} links`).toBeTruthy();
	for (const url of found) expect(url.startsWith(prefix), `landing links to ${url}`).toBeTruthy();
	expect(found.includes(`${prefix}components/`), "the landing page links to the preview").toBeTruthy();
});

test("the preview's links stay under components/, with the prefix", () => {
	for (const page of ["index.html", "theme/index.html", "components/ui/callout/index.html", "frames/ui/callout/default/index.html"]) {
		for (const url of links(path.join(site, "components", page))) expect(url.startsWith(`${prefix}components/`), `${page} links to ${url}`).toBeTruthy();
	}
});

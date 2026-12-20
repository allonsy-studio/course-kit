/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import Eleventy from "@11ty/eleventy";

import { checkOptions } from "../lib/check.js";
import { courseDirs, forEleventy, resolveRoot } from "../lib/root.js";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const starter = path.join(packageRoot, "examples", "starter");

test("courseKit needs the course root, as an absolute folder", () => {
	assert.throws(() => resolveRoot(undefined), /pass your course folder as `root`/);
	assert.throws(() => resolveRoot("examples/starter"), /a relative path/);
	assert.throws(() => resolveRoot(42), /must be a folder path or a file: URL/);
	assert.throws(() => resolveRoot(path.join(starter, "missing")), /does not exist/);
	assert.throws(() => resolveRoot(path.join(starter, "eleventy.config.js")), /which is a file/);
	assert.equal(resolveRoot(starter), starter);
	assert.equal(resolveRoot(pathToFileURL(starter)), starter);
	assert.equal(resolveRoot(pathToFileURL(starter).href), starter);
	assert.doesNotThrow(() => checkOptions({ root: starter }));
});

test("every folder resolves from the root, never the working directory", () => {
	const dirs = courseDirs({ root: starter });
	assert.deepEqual(dirs, {
		root: starter,
		input: path.join(starter, "content"),
		output: path.join(starter, "public"),
		data: path.join(starter, "_data"),
		includes: path.join(starter, "_includes"),
		env: path.join(starter, ".env"),
		pkg: path.join(starter, "package.json"),
	});
	const nested = courseDirs({ root: packageRoot, inputDir: "preview/content", dataDir: "preview/_data" });
	assert.equal(nested.includes, path.join(packageRoot, "preview", "_includes"));
	assert.equal(nested.data, path.join(packageRoot, "preview", "_data"));
	assert.equal(forEleventy(path.join(starter, "content"), packageRoot), "examples/starter/content");
	assert.equal(forEleventy(starter, starter), ".");
});

test("a course builds from any working directory, with its own data and .env", async (t) => {
	// A copy of the starter with a `.env`, built from the package root instead of the course folder.
	const course = fs.mkdtempSync(path.join(packageRoot, "test", ".course-root-"));
	t.after(() => fs.rmSync(course, { recursive: true, force: true }));
	fs.cpSync(starter, course, { recursive: true, filter: (source) => !/[\\/](public|node_modules)$/.test(source) });
	fs.writeFileSync(path.join(course, ".env"), "AUDIENCE=student\n");
	const configPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "course-kit-root-")), "eleventy.config.mjs");
	fs.writeFileSync(
		configPath,
		`import courseKit from ${JSON.stringify(pathToFileURL(path.join(packageRoot, "index.js")).href)};
export default function (config) {
	courseKit(config, { root: ${JSON.stringify(course)}, institution: { name: "Example College", timezone: "America/New_York" } });
}
`,
	);
	const cwd = process.cwd();
	const audience = process.env.AUDIENCE;
	delete process.env.AUDIENCE;
	process.chdir(packageRoot);
	try {
		const eleventy = new Eleventy(undefined, undefined, { configPath, quietMode: true });
		const pages = Object.fromEntries((await eleventy.toJSON()).map((page) => [page.url, page.content]));
		assert.ok("/" in pages && "/schedule/" in pages, `the course's pages were not built; got ${Object.keys(pages).join(", ")}`);
		const { code } = JSON.parse(fs.readFileSync(path.join(starter, "_data", "course.json"), "utf8"));
		assert.ok(pages["/"].includes(code), "the home page does not show the course's own data");
		// `.env` in the course folder made this a student build: the lesson plans stay out.
		assert.equal(process.env.AUDIENCE, "student");
		assert.ok(!("/lessons/" in pages), "the course's .env was not read");
	} finally {
		process.chdir(cwd);
		if (audience === undefined) delete process.env.AUDIENCE;
		else process.env.AUDIENCE = audience;
	}
});

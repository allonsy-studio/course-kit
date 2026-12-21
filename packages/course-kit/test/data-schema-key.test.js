/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { expect, test } from "vitest";

import Eleventy from "@11ty/eleventy";

import { withoutSchema } from "../lib/data/read.js";

const starter = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "examples", "starter");

test("withoutSchema drops only a top-level $schema key", () => {
	expect(withoutSchema({ $schema: "x", A: { min: 90 } })).toStrictEqual({ A: { min: 90 } });
	expect(withoutSchema({ A: { $schema: "kept" } })).toStrictEqual({ A: { $schema: "kept" } });
	expect(withoutSchema([1])).toStrictEqual([1]);
	expect(withoutSchema("text")).toBe("text");
});

test("a template that loops over a data object never sees $schema", async () => {
	const cwd = process.cwd();
	process.chdir(starter);
	try {
		// An Eleventy config of its own: the starter's, plus a page that loops over each data object.
		const configPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "course-kit-loop-")), "eleventy.config.mjs");
		const loops = ["scale:{% for letter, band in scale %}{{ letter }};{% endfor %}", "policies:{% for key, policy in policies %}{{ key }};{% endfor %}", "instructor:{% for key, value in instructor %}{{ key }};{% endfor %}", "course:{% for key, value in course %}{{ key }};{% endfor %}", "grading:{% for key, value in grading %}{{ key }};{% endfor %}"];
		fs.writeFileSync(configPath, `import courseKit from ${JSON.stringify(pathToFileURL(path.join(starter, "..", "..", "index.js")).href)};
export default function (config) {
	courseKit(config, { root: ${JSON.stringify(starter)}, institution: { name: "Example College", timezone: "America/New_York" } });
	config.addTemplate("loop-check.njk", ${JSON.stringify(loops.join("\n"))}, { permalink: "/loop-check/" });
}
`);
		const eleventy = new Eleventy("content", "public", { configPath, quietMode: true });
		const pages = await eleventy.toJSON();
		const html = pages.find((page) => page.url === "/loop-check/").content;
		expect(html).toMatch(/scale:A;B;C;D;F;/);
		expect(html).not.toMatch(/\$schema/);
		expect(html).toMatch(/instructor:name;/);
	} finally {
		process.chdir(cwd);
	}
});

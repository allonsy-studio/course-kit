/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "vitest";

import { packageRoot } from "../lib/paths.js";

test("the cssnano preset is installed, so minifying CSS prints no warning", () => {
	const module = pathToFileURL(path.join(packageRoot, "lib", "postcss.js")).href;
	const script = `import { processCSS } from ${JSON.stringify(module)};
await processCSS("a { color: red; }", { file: "x.css", from: "x.css" });`;
	const run = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", env: { ...process.env, ELEVENTY_ENV: "production" }, cwd: packageRoot });
	expect(run.status, run.stderr).toBe(0);
	expect(run.stderr).not.toMatch(/CSSNANO_INSTALLED_PRESET|installed package/);
});

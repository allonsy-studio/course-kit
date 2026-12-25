/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

import { packageRoot } from "../lib/paths.js";
import { componentCss, ruleDecls } from "./css-rules.js";

const FILE = ["components", "site", "slide-timetable.webc"];

test("a deck link and a speaker-notes link in the slide timetable are 44px targets", () => {
	expect(ruleDecls(componentCss(...FILE), ":host :is(.deck-title, .notes) a")).toMatchObject({ display: "inline-flex", "min-block-size": "var(--target-min)" });
});

test("both kinds of link sit in a paragraph the rule names", () => {
	const source = fs.readFileSync(path.join(packageRoot, ...FILE), "utf8");
	expect(source).toMatch(/<p class="deck-title"[^>]*>\s*<arrow-link/);
	expect(source).toMatch(/<p class="notes"[^>]*>\s*<a /);
});

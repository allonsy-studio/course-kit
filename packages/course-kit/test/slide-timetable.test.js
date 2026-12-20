/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

import { packageRoot } from "../lib/paths.js";

const source = fs.readFileSync(path.join(packageRoot, "components", "site", "slide-timetable.webc"), "utf8").replace(/\s+/g, " ");

test("a deck link and a speaker-notes link in the slide timetable are 44px targets", () => {
	expect(source).toMatch(/:host :is\(\.deck-title, \.notes\) a \{ display: inline-flex; align-items: center; gap: 0\.25em; min-block-size: var\(--target-min\); \}/);
});

test("both kinds of link sit in a paragraph the rule names", () => {
	expect(source).toMatch(/<p class="deck-title"[^>]*><arrow-link/);
	expect(source).toMatch(/<p class="notes"[^>]*><a /);
});

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

import { resolveCopy } from "../lib/copy.js";
import { packageRoot } from "../lib/paths.js";

const read = (...parts) => fs.readFileSync(path.join(packageRoot, ...parts), "utf8");

test("no page lets a reader override the system's light or dark setting", () => {
	expect(!fs.existsSync(path.join(packageRoot, "assets", "scripts", "theme-restore.js")), "the saved-theme script is gone").toBeTruthy();
	const deck = read("layouts", "deck.webc");
	expect(deck, "the deck has no theme button and loads no saved theme").not.toMatch(/data-toggle-theme|theme-restore/);
	const script = read("assets", "scripts", "deck.js");
	expect(script, "the deck script does not set a scheme").not.toMatch(/colorScheme|dataset\.theme|THEME_KEY|data-toggle-theme/);
	expect(script, "there is no theme shortcut").not.toMatch(/case "t"/i);
	expect(read("components", "ui", "codepen-embed.webc"), "the embed reads the system only").not.toMatch(/dataset\.theme\b/);
});

test("the deck has no wording for a theme button", () => {
	expect("cycleColorTheme" in resolveCopy().deck).toBe(false);
});

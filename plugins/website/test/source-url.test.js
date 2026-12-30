/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { expect, test } from "vitest";

import { checkOptions } from "../lib/check.js";
import { resolveSite } from "../lib/data/site.js";
import { buildStarter } from "./build-options.js";

const footer = (html) => /<footer>[\s\S]*?<\/footer>/.exec(html)[0];

test("without institution.sourceUrl the footer has no source link", async () => {
	const pages = await buildStarter();
	expect(footer(pages["/"])).not.toMatch(/Open source|class="source"/);
});

test("institution.sourceUrl adds an Open source link to the footer of every page", async () => {
	const pages = await buildStarter({ institution: { name: "Example College", timezone: "America/New_York", sourceUrl: "https://github.com/example/course" } });
	for (const url of ["/", "/schedule/"]) expect(footer(pages[url]), url).toMatch(/<a href="https:\/\/github\.com\/example\/course" rel="noopener">Open source<\/a>/);
});

test("institution.sourceUrl must be a web address, and reaches the site data", () => {
	expect(() => checkOptions({ institution: { sourceUrl: "https://github.com/example/course" } })).not.toThrow();
	for (const bad of ["github.com/example", "javascript:alert(1)", "", "https://", 3]) expect(() => checkOptions({ institution: { sourceUrl: bad } }), String(bad)).toThrow(/institution\.sourceUrl/);
	expect(resolveSite({ course: { code: "A1", name: "B" }, institution: { sourceUrl: "https://example.org/x" }, env: {} }).sourceUrl).toBe("https://example.org/x");
	expect(resolveSite({ course: { code: "A1", name: "B" }, env: {} }).sourceUrl).toBe("");
});

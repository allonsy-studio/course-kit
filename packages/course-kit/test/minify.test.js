/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { expect, test } from "vitest";

import { minifyInline } from "../lib/minify.js";
import { markdown } from "../lib/markdown.js";

const run = (html, outputPath = "public/page/index.html") => minifyInline({ production: false }).call({ page: { outputPath } }, html, outputPath);

test("inline JavaScript and CSS are minified, and nothing else changes", async () => {
	const html = '<p class="a  b">text   kept</p><pre><code>  spaced   code\n  here</code></pre><script type="module">\n// comment\nconst longName = 1;\nconsole.log( longName );\n</script><style>\n/* c */\n.a { color: red; }\n</style>';
	const out = await run(html);
	expect(out).toMatch(/<p class="a {2}b">text {3}kept<\/p>/);
	expect(out).toMatch(/<pre><code> {2}spaced {3}code\n {2}here<\/code><\/pre>/);
	expect(!out.includes("comment") && !out.includes("longName"), "the script is minified and its names shortened").toBeTruthy();
	expect(out).toMatch(/<style>\.a\{color:red\}<\/style>/);
});

test("a JSON data block, a src script and a py-editor script are untouched", async () => {
	const html = '<script type="application/json" id="copy-data">{ "a" :  { "b": "x  y" } }</script><script src="/js/x.js"></script><script type="py-editor">def f():\n    return  1\n</script>';
	expect(await run(html)).toBe(html);
});

test("strings and property names a script looks up survive, and bundled scripts that wrap their code do not collide", async () => {
	const out = await run('<script type="module">(() => { const COPY = JSON.parse(document.getElementById("copy-data").textContent); const t = (ns, key) => COPY[ns]?.[key]; document.querySelector("[data-hide-past]").dataset.hidePast = t("schedule", "hidePast"); })();\n(() => { const COPY = 2; const t = COPY; })();</script>');
	for (const kept of ['"copy-data"', "textContent", '"[data-hide-past]"', "hidePast", '"schedule"']) expect(out.includes(kept), kept).toBeTruthy();
});

test("a script that does not parse fails the build and names the page", async () => {
	await expect(run("<script>const = ;</script>", "public/worksheet/index.html")).rejects.toThrow(/could not minify an inline script in public\/worksheet\/index\.html/);
});

test("the markdown converter's table and code output pass through untouched", async () => {
	const html = markdown.render("| a | b |\n|---|:-:|\n| 1 | 2 |\n", { page: { inputPath: "./content/x.md" } });
	expect(await run(html)).toBe(html);
});

test("it does nothing outside production unless asked, and skips files that are not HTML", async () => {
	const html = "<script>const   a = 1;</script>";
	expect(await minifyInline().call({ page: { outputPath: "x.html" } }, html, "x.html")).toBe(html);
	expect(await run(html, "feed.xml")).toBe(html);
});

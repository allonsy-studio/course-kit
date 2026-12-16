/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { packageRoot } from "../lib/paths.js";
import { child, containerDecls, decls, topRule } from "./css-rules.js";

/** The base stylesheet with whitespace collapsed, so a rule can be matched as one line. */
const css = fs.readFileSync(path.join(packageRoot, "assets", "styles", "base.css"), "utf8").replace(/\s+/g, " ");

test("a print-only row of separators is hidden on screen and a flex row in print", () => {
	assert.match(css, /\.separators\.print-only \{ display: none; \}/, "hidden on screen, beating `.separators { display: flex }`");
	assert.match(css, /\.separators\.print-only \{ @media print \{ display: flex; \} \}/, "flex in print, not `revert`, which would drop the row layout");
});

test("a screen-only row of separators is hidden in print", () => {
	assert.match(css, /\.separators\.screen-only \{ @media print \{ display: none; \} \}/);
});

test("every link directly in a light table's cell is a 44px target, not only a lone one", () => {
	assert.match(css, /\.table-light \{.*?:where\(td, th\) > a \{ display: inline-flex; align-items: center; min-block-size: var\(--target-min\); \}/);
	assert.doesNotMatch(css, /:where\(td, th\) > a:only-child/);
});

test("on a phone a document's page comes before its contents list, as it does in the source", () => {
	const phone = /@media screen and \(width <= 900px\) \{ grid-template-columns: minmax\(0, 1fr\); grid-template-areas: "page" "contents";/;
	assert.match(css, phone);
	assert.match(css, /\.doc-layout\[data-contents="true"\] \{.*?grid-template-areas: "contents page";/, "beside the page on a wide screen");
	const layout = fs.readFileSync(path.join(packageRoot, "layouts", "document.webc"), "utf8");
	assert.ok(layout.indexOf('class="content-column"') < layout.indexOf('class="doc-contents"'), "the page is first in the source, so a screen reader reaches its h1 before the list");
});

test("the kit's .button is the accent pill: 44px, a secondary variant, muted when disabled, a forced-colors border, motion only when allowed, a plain link in print", () => {
	const button = topRule(":is(a[href], button).button");
	assert.equal(decls(button)["min-block-size"], "var(--target-min)");
	assert.equal(decls(button).border, "var(--thin-border-width) solid var(--color-accent)");
	assert.equal(decls(button)["border-radius"], "var(--radius-pill)");
	assert.equal(decls(button)["background-color"], "var(--color-accent)");
	assert.equal(decls(button).color, "var(--color-on-accent)");
	assert.equal(decls(topRule(":where(.button)")).margin, "0", "the margin reset has no specificity, so a component can set its own");
	assert.equal(decls(child(button, "&:is(:hover, :focus-visible)"))["background-color"], "var(--color-accent-fill-hover)");
	const secondary = child(button, '&[data-variant="secondary"]');
	assert.deepEqual([decls(secondary)["border-color"], decls(secondary)["background-color"]], ["var(--color-border-strong)", "transparent"]);
	assert.equal(decls(child(secondary, "&:is(:hover, :focus-visible):not(:disabled)"))["background-color"], "var(--color-surface-accent)", "a disabled secondary button does not light up");
	assert.deepEqual(decls(child(button, "&:disabled")), { "border-color": "var(--color-border)", "background-color": "var(--color-surface)", color: "var(--color-text-muted)", cursor: "not-allowed" });
	assert.ok(decls(child(button, "@media (prefers-reduced-motion: no-preference)")).transition);
	assert.equal(decls(child(button, "@media (forced-colors: active)"))["border-color"], "ButtonText");
	const print = decls(child(child(button, "@media print"), "&:is(a)"));
	assert.deepEqual([print.display, print.background, print["text-decoration"]], ["inline", "none", "underline"]);
});

test("the .letter badge is a mono tile on the surface", () => {
	const letter = decls(topRule(".letter"));
	assert.deepEqual([letter["font-family"], letter.background, letter["text-transform"]], ["var(--mono-font)", "var(--color-surface)", "uppercase"]);
});

test("every small-caps label shares one rule: muted, sans, size 6, semi-bold, 0.08em tracking", () => {
	const label = decls(topRule(".eyebrow, .rail-label, .switch-label, .callout-label, .meta-grid dt, :where(thead th)"));
	assert.deepEqual(label, {
		color: "var(--color-text-muted)",
		"font-family": "var(--sans-font)",
		"font-size": "var(--font-size-6)",
		"font-weight": "var(--font-weight--semi-bold)",
		"letter-spacing": "0.08em",
		"text-transform": "uppercase",
	});
});

test("a .chip takes its color from the parent's --context or --tone, and dashes what is not counted", () => {
	const chip = decls(topRule(".chip"));
	assert.equal(chip.border, "var(--thin-border-width) solid var(--chip-edge)");
	assert.deepEqual([chip["background-color"], chip.color, chip["border-radius"]], ["var(--chip-fill)", "var(--chip-ink)", "var(--radius-pill)"]);
	assert.deepEqual([chip["--chip-edge"], chip["--chip-fill"]], ["var(--color-border-strong)", "transparent"], "neutral without a context or tone");
	for (const context of ["test", "reading", "meeting"]) assert.equal(containerDecls(`style(--context: ${context})`)["--chip-hue"], `var(--color-tag-${context})`);
	const hued = containerDecls("style(--context: test) or style(--context: reading) or style(--context: meeting)");
	assert.deepEqual([hued["--chip-edge"], hued["--chip-fill"]], ["var(--chip-hue)", "color-mix(in oklab, var(--chip-hue) 14%, var(--color-page))"]);
	assert.equal(containerDecls("style(--context: practice) or style(--tone: warning) or style(--tone: muted)")["border-style"], "dashed");
	for (const tone of ["success", "error"]) assert.deepEqual(containerDecls(`style(--tone: ${tone})`), { "--chip-edge": `var(--color-${tone})`, "--chip-ink": `var(--color-${tone})` });
	assert.deepEqual(containerDecls("style(--tone: warning)"), { "--chip-edge": "var(--color-warning-edge)", "--chip-ink": "color-mix(in oklab, var(--color-warning-edge) 60%, var(--color-text))" }, "the warning edge is under 7:1 as text");
	assert.deepEqual(containerDecls("style(--tone: muted)"), { "--chip-ink": "var(--color-text-muted)" });
});

test("the .callout status card is square on its edge side, and the parent's --tone sets its edge and ink", () => {
	const card = decls(topRule(".callout"));
	assert.deepEqual(
		[card["border-inline-start"], card["border-start-start-radius"], card["border-end-start-radius"], card["border-start-end-radius"], card["border-end-end-radius"]],
		["var(--thick-border-width) solid var(--color-callout)", "0", "0", "var(--radius-card)", "var(--radius-card)"],
	);
	assert.equal(decls(topRule(".callout-tone"))["display"], "contents", "the wrapper that carries --tone adds no box");
	// Each edge alone is under 7:1 as text on its wash, so the ink leans toward the text color.
	for (const [tone, edge, share] of [["success", "success", 70], ["error", "error", 70], ["warning", "warning-edge", 60]]) {
		const rule = containerDecls(`style(--tone: ${tone})`, ".callout");
		assert.equal(rule["--color-callout"], `var(--color-${edge})`, tone);
		assert.equal(rule["--callout-ink"], `color-mix(in oklab, var(--color-${edge}) ${share}%, var(--color-text))`, tone);
	}
	assert.deepEqual(containerDecls("style(--tone: muted)", ".callout"), { "--color-callout": "var(--color-border)", "background-color": "var(--color-surface-subtle)" });
});

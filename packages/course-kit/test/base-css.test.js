/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

import { packageRoot } from "../lib/paths.js";
import { baseCss, child, containerDecls, decls, topRule } from "./css-rules.js";

/**
 * Declarations of every top-level `selector` rule, merged, and of its `@media print` blocks, merged.
 * @param {string} selector
 */
const screenAndPrint = (selector) => {
	const rules = baseCss.nodes.filter((node) => node.type === "rule" && node.selector === selector);
	const print = rules.flatMap((rule) => rule.nodes.filter((item) => item.type === "atrule" && item.name === "media" && item.params === "print"));
	return { screen: Object.assign({}, ...rules.map(decls)), print: Object.assign({}, ...print.map(decls)) };
};

test("a print-only row of separators is hidden on screen and a flex row in print", () => {
	expect(screenAndPrint(".separators.print-only"), "flex in print, not `revert`, which would drop the row layout").toStrictEqual({ screen: { display: "none" }, print: { display: "flex" } });
});

test("a screen-only row of separators is hidden in print", () => {
	expect(screenAndPrint(".separators.screen-only")).toStrictEqual({ screen: {}, print: { display: "none" } });
});

test("every link directly in a light table's cell is a 44px target, not only a lone one", () => {
	expect(decls(child(topRule(".table-light"), ":where(td, th) > a"))).toMatchObject({ display: "inline-flex", "min-block-size": "var(--target-min)" });
});

test("on a phone a document's page comes before its contents list, as it does in the source", () => {
	const layoutRule = topRule('.doc-layout[data-contents="true"]');
	expect(decls(layoutRule)["grid-template-areas"], "beside the page on a wide screen").toBe('"contents page"');
	expect(decls(child(layoutRule, "@media screen and (width <= 900px)"))["grid-template-areas"]).toBe('"page" "contents"');
	const layout = fs.readFileSync(path.join(packageRoot, "layouts", "document.webc"), "utf8");
	expect(layout.indexOf('class="content-column"') < layout.indexOf('class="doc-contents"'), "the page is first in the source, so a screen reader reaches its h1 before the list").toBeTruthy();
});

test("the kit's .button is the accent pill: 44px, a secondary variant, muted when disabled, a forced-colors border, motion only when allowed, a plain link in print", () => {
	const button = topRule(":is(a[href], button).button");
	expect(decls(button)["min-block-size"]).toBe("var(--target-min)");
	expect(decls(button).border).toBe("var(--thin-border-width) solid var(--color-accent)");
	expect(decls(button)["border-radius"]).toBe("var(--radius-pill)");
	expect(decls(button)["background-color"]).toBe("var(--color-accent)");
	expect(decls(button).color).toBe("var(--color-on-accent)");
	expect(decls(topRule(":where(.button)")).margin, "the margin reset has no specificity, so a component can set its own").toBe("0");
	expect(decls(child(button, "&:is(:hover, :focus-visible)"))["background-color"]).toBe("var(--color-accent-fill-hover)");
	const secondary = child(button, '&[data-variant="secondary"]');
	expect([decls(secondary)["border-color"], decls(secondary)["background-color"]]).toStrictEqual(["var(--color-border-strong)", "transparent"]);
	expect(decls(child(secondary, "&:is(:hover, :focus-visible):not(:disabled)"))["background-color"], "a disabled secondary button does not light up").toBe("var(--color-surface-accent)");
	expect(decls(child(button, "&:disabled"))).toStrictEqual({ "border-color": "var(--color-border)", "background-color": "var(--color-surface)", color: "var(--color-text-muted)", cursor: "not-allowed" });
	expect(decls(child(button, "@media (prefers-reduced-motion: no-preference)")).transition).toBeTruthy();
	expect(decls(child(button, "@media (forced-colors: active)"))["border-color"]).toBe("ButtonText");
	const print = decls(child(child(button, "@media print"), "&:is(a)"));
	expect([print.display, print.background, print["text-decoration"]]).toStrictEqual(["inline", "none", "underline"]);
});

test("the .letter badge is a mono tile on the surface", () => {
	const letter = decls(topRule(".letter"));
	expect([letter["font-family"], letter.background, letter["text-transform"]]).toStrictEqual(["var(--mono-font)", "var(--color-surface)", "uppercase"]);
});

test("every small-caps label shares one rule: muted, sans, size 6, semi-bold, 0.08em tracking", () => {
	const label = decls(topRule(".eyebrow, .rail-label, .switch-label, .callout-label, .meta-grid dt, :where(thead th)"));
	expect(label).toStrictEqual({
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
	expect(chip.border).toBe("var(--thin-border-width) solid var(--chip-edge)");
	expect([chip["background-color"], chip.color, chip["border-radius"]]).toStrictEqual(["var(--chip-fill)", "var(--chip-ink)", "var(--radius-pill)"]);
	expect([chip["--chip-edge"], chip["--chip-fill"]], "neutral without a context or tone").toStrictEqual(["var(--color-border-strong)", "transparent"]);
	for (const context of ["test", "reading", "meeting"]) expect(containerDecls(`style(--context: ${context})`)["--chip-hue"]).toBe(`var(--color-tag-${context})`);
	const hued = containerDecls("style(--context: test) or style(--context: reading) or style(--context: meeting)");
	expect([hued["--chip-edge"], hued["--chip-fill"]]).toStrictEqual(["var(--chip-hue)", "color-mix(in oklab, var(--chip-hue) 14%, var(--color-page))"]);
	expect(containerDecls("style(--context: practice) or style(--tone: warning) or style(--tone: muted)")["border-style"]).toBe("dashed");
	for (const tone of ["success", "error"]) expect(containerDecls(`style(--tone: ${tone})`)).toStrictEqual({ "--chip-edge": `var(--color-${tone})`, "--chip-ink": `var(--color-${tone})` });
	expect(containerDecls("style(--tone: warning)"), "the warning edge is under 7:1 as text").toStrictEqual({ "--chip-edge": "var(--color-warning-edge)", "--chip-ink": "color-mix(in oklab, var(--color-warning-edge) 60%, var(--color-text))" });
	expect(containerDecls("style(--tone: muted)")).toStrictEqual({ "--chip-ink": "var(--color-text-muted)" });
});

test("the .callout status card is square on its edge side, and the parent's --tone sets its edge and ink", () => {
	const card = decls(topRule(".callout"));
	expect([card["border-inline-start"], card["border-start-start-radius"], card["border-end-start-radius"], card["border-start-end-radius"], card["border-end-end-radius"]]).toStrictEqual(["var(--thick-border-width) solid var(--color-callout)", "0", "0", "var(--radius-card)", "var(--radius-card)"]);
	expect(decls(topRule(".callout-tone"))["display"], "the wrapper that carries --tone adds no box").toBe("contents");
	// Each edge alone is under 7:1 as text on its wash, so the ink leans toward the text color.
	for (const [tone, edge, share] of [["success", "success", 70], ["error", "error", 70], ["warning", "warning-edge", 60]]) {
		const rule = containerDecls(`style(--tone: ${tone})`, ".callout");
		expect(rule["--color-callout"], tone).toBe(`var(--color-${edge})`);
		expect(rule["--callout-ink"], tone).toBe(`color-mix(in oklab, var(--color-${edge}) ${share}%, var(--color-text))`);
	}
	expect(containerDecls("style(--tone: muted)", ".callout")).toStrictEqual({ "--color-callout": "var(--color-border)", "background-color": "var(--color-surface-subtle)" });
});

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import path from "node:path";

import postcss from "postcss";

import { packageRoot } from "../lib/paths.js";

/** The base stylesheet, parsed once. */
export const baseCss = postcss.parse(fs.readFileSync(path.join(packageRoot, "assets", "styles", "base.css"), "utf8"));

/** @param {string} selector @returns {string} the selector with whitespace collapsed */
const tidy = (selector) => selector.replace(/\s+/g, " ").trim();

/**
 * The one top-level rule whose selector is exactly `selector`. Throws when there is none, or more than one.
 * @param {string} selector
 * @param {import("postcss").Root} [root]
 * @returns {import("postcss").Rule}
 */
export function topRule(selector, root = baseCss) {
	const found = root.nodes.filter((node) => node.type === "rule" && tidy(node.selector) === tidy(selector));
	if (found.length !== 1) throw new Error(`expected one top-level "${selector}" rule, found ${found.length}`);
	return found[0];
}

/**
 * The direct child of `node` that is a rule with `selector`, or an at-rule written `@name params`. Throws when there is none.
 * @param {import("postcss").Container} node
 * @param {string} key `&:disabled`, or `@media print`
 * @returns {import("postcss").Container}
 */
export function child(node, key) {
	const found = node.nodes.find((item) => (item.type === "rule" ? tidy(item.selector) === tidy(key) : item.type === "atrule" && tidy(`@${item.name} ${item.params}`) === tidy(key)));
	if (!found) throw new Error(`no "${key}" inside "${node.selector ?? `@${node.name} ${node.params}`}"`);
	return found;
}

/**
 * The declarations written directly in `node`, not in its nested rules.
 * @param {import("postcss").Container} node
 * @returns {Record<string, string>}
 */
export function decls(node) {
	return Object.fromEntries(node.nodes.filter((item) => item.type === "decl").map((item) => [item.prop, item.value.replace(/\s+/g, " ")]));
}

/**
 * The declarations of the `selector` rule inside the top-level `@container` blocks whose condition is exactly `condition`.
 * @param {string} condition such as `style(--tone: success)`
 * @param {string} [selector]
 * @returns {Record<string, string>}
 */
export function containerDecls(condition, selector = ".chip") {
	const found = baseCss.nodes
		.filter((node) => node.type === "atrule" && node.name === "container" && tidy(node.params) === tidy(condition))
		.flatMap((node) => node.nodes.filter((item) => item.type === "rule" && tidy(item.selector) === tidy(selector)));
	if (found.length !== 1) throw new Error(`expected one "${selector}" in "@container ${condition}", found ${found.length}`);
	return decls(found[0]);
}

/**
 * The `<style>` blocks of a WebC component, parsed.
 * @param {...string} parts path from the package root, such as `components`, `site`, `slide-timetable.webc`
 * @returns {import("postcss").Root}
 */
export function componentCss(...parts) {
	const source = fs.readFileSync(path.join(packageRoot, ...parts), "utf8");
	return postcss.parse([...source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1]).join("\n"));
}

/**
 * The declarations of the one rule anywhere in `root` whose selector is exactly `selector`. Throws when there is none, or more than one.
 * @param {import("postcss").Root} root
 * @param {string} selector
 * @returns {Record<string, string>}
 */
export function ruleDecls(root, selector) {
	/** @type {import("postcss").Rule[]} */
	const found = [];
	root.walkRules((rule) => {
		if (tidy(rule.selector) === tidy(selector)) found.push(rule);
	});
	if (found.length !== 1) throw new Error(`expected one "${selector}" rule, found ${found.length}`);
	return decls(found[0]);
}

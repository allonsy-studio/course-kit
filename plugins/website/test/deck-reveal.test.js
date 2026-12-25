/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

import postcss from "postcss";

import { packageRoot } from "../lib/paths.js";

const read = (...parts) => fs.readFileSync(path.join(packageRoot, ...parts), "utf8");

const script = read("assets", "scripts", "deck.js");
const css = postcss.parse(read("assets", "styles", "deck.css"));

/** Every at-rule and rule a node sits in, innermost first. */
const ancestors = (node) => (node.parent && node.parent.type !== "root" ? [node.parent, ...ancestors(node.parent)] : []);

/** A node's selector with each enclosing rule's selector in front, so `&.is-revealed` reads in full. */
const fullSelector = (rule) => [rule, ...ancestors(rule)].filter((node) => node.type === "rule").reverse().map((node) => node.selector).join(" ").replaceAll(" &", "");

/** A selector list's parts, split on the commas outside parentheses. */
const parts = (selector) => selector.split(/,\s*(?![^()]*\))/).map((part) => part.trim());

const inMedia = (node, query) => ancestors(node).some((parent) => parent.type === "atrule" && parent.name === "media" && parent.params.includes(query));

const inPrint = (node) => inMedia(node, "print") && ancestors(node).some((parent) => parent.type === "atrule" && parent.name === "layer" && parent.params === "print");

/** The declarations of every rule whose full selector passes `match`, as `{ prop: value }` per rule. */
const rules = (match) => {
	const found = [];
	css.walkRules((rule) => {
		if (ancestors(rule).some((parent) => parent.type === "atrule" && parent.name === "keyframes")) return;
		if (match(fullSelector(rule), rule)) found.push({ rule, selector: fullSelector(rule), decls: Object.fromEntries(rule.nodes.filter((node) => node.type === "decl").map((decl) => [decl.prop, decl.value])) });
	});
	return found;
};

/** A keyframes block as `{ "from": { prop: value }, … }`. */
const keyframes = (name) => {
	const frames = {};
	css.walkAtRules("keyframes", (rule) => {
		if (rule.params !== name) return;
		for (const frame of rule.nodes) frames[frame.selector] = Object.fromEntries(frame.nodes.map((decl) => [decl.prop, decl.value]));
	});
	return frames;
};

test("the next-slide key uncovers a figure's steps in the same sequence as the slide's answers", () => {
	const hidden = /slides\[index\]\.querySelector\("([^"]+)"\)/.exec(script)?.[1];
	expect(hidden?.split(/,\s*/), "one selector list, so reveal() takes whichever comes first in the source of the current slide").toStrictEqual([".answer:not(.is-revealed)", "svg .step:not(.is-revealed)"]);
	expect(script).toMatch(/classList\.add\("is-revealed"\)/);
});

test("the script only answers the keys: the fade, the pop and the draw are CSS", () => {
	expect(script, "deck.js measures and animates nothing").not.toMatch(/pathLength|\.animate\(|requestAnimationFrame|getTotalLength/);
	expect(script.match(/is-revealed/g).length, "one class, named twice in the selector and added in one place").toBe(3);
});

test("a step is hidden until it is revealed, and only inside an svg", () => {
	const [hidden] = rules((selector, rule) => parts(selector).includes("svg .step") && !inPrint(rule) && !inMedia(rule, "prefers-reduced-motion"));
	expect(hidden?.decls).toStrictEqual({ visibility: "hidden", opacity: "0" });
	const revealed = hidden.rule.nodes.find((node) => node.type === "rule" && node.selector === "&.is-revealed");
	expect(Object.fromEntries(revealed.nodes.map((decl) => [decl.prop, decl.value]))).toStrictEqual({ visibility: "visible", opacity: "1" });
	for (const { selector } of rules((selector) => /\.step\b/.test(selector))) {
		for (const part of parts(selector)) if (/\.step\b/.test(part)) expect(part, `"${part}" would style a \`::: step\` block`).toMatch(/\bsvg\b.*\.step\b/);
	}
});

test("an answer and a step share one set of rules: hidden, revealed, faded, popped and drawn alike", () => {
	const hiding = rules((selector, rule) => !inPrint(rule) && rule.nodes.some((node) => node.prop === "visibility" && node.value === "hidden"));
	expect(hiding.map(({ selector }) => parts(selector)), "one rule hides both").toStrictEqual([[".answer", "svg .step"]]);
	const [fade] = rules((selector, rule) => inMedia(rule, "prefers-reduced-motion: no-preference") && rule.nodes.some((node) => node.prop === "transition") && parts(selector).includes("svg .step"));
	expect({ selector: parts(fade?.selector ?? ""), transition: fade?.decls.transition }).toStrictEqual({ selector: [".answer", "svg .step"], transition: "opacity 180ms ease-out" });
	for (const name of ["pop", "draw"]) {
		const animated = rules((selector) => new RegExp(`\\.is-revealed \\.${name}(\\[[^\\]]+\\])?$`).test(selector));
		expect(animated.length, `.${name} has one rule`).toBe(1);
		expect(animated[0].selector, `.${name} runs in a revealed answer or step`).toMatch(/^svg :is\(\.answer, \.step\)\.is-revealed /);
	}
});

test("print shows every step", () => {
	const [printed] = rules((selector, rule) => inPrint(rule) && parts(selector).includes("svg .step"));
	expect(printed?.decls).toStrictEqual({ visibility: "visible", opacity: "1" });
	expect(parts(printed.selector).includes(".answer"), "with the answers").toBeTruthy();
});

test("the fade, the pop and the draw run only when the reader has not asked for less motion", () => {
	const moving = [];
	css.walkDecls(/^(animation|transition)/, (decl) => {
		const selector = fullSelector(decl.parent);
		if (!/\.(step|pop|draw)\b/.test(selector)) return;
		moving.push(selector);
		expect(inMedia(decl, "prefers-reduced-motion: no-preference"), `\`${decl.prop}\` on "${selector}" is outside (prefers-reduced-motion: no-preference)`).toBeTruthy();
	});
	for (const name of ["step", "pop", "draw"]) expect(moving.some((selector) => new RegExp(`\\.${name}(\\[[^\\]]+\\])?$`).test(selector)), `.${name} has motion to guard`).toBeTruthy();
});

test("a drawn line starts empty, and its arrowhead waits for the stroke to arrive", () => {
	const [drawn] = rules((selector) => /\.is-revealed \.draw\b/.test(selector));
	expect(drawn.selector, "the dash offsets below are fractions of a path length of 1, so only a stroke that says so in its markup is drawn on").toMatch(/\.draw\[pathLength="1"\]$/);
	const { from, to, ...between } = keyframes("draw-on");
	expect(from).toStrictEqual({ "stroke-dasharray": "1", "stroke-dashoffset": "1", marker: "none" });
	expect(to, "the last frame leaves the marker to the figure's own marker-end").toStrictEqual({ "stroke-dasharray": "1", "stroke-dashoffset": "0" });
	const stops = Object.entries(between);
	expect(stops.length > 0 && stops.every(([, frame]) => frame.marker === "none"), "the marker is held off between the first and the last frame").toBeTruthy();
	expect(stops.some(([offset]) => Number.parseFloat(offset) >= 95), "and comes back only at the end").toBeTruthy();
	const dashed = [];
	css.walkDecls(/^stroke-dash/, (decl) => {
		if (!ancestors(decl).some((parent) => parent.type === "atrule" && parent.name === "keyframes")) dashed.push(fullSelector(decl.parent));
	});
	expect(dashed, "no dash outside the keyframes, so a still or printed line is whole").toStrictEqual([]);
});

/** Seconds in a CSS time (`180ms`, `0.4s`). */
const seconds = (time) => Number.parseFloat(time) / (time.endsWith("ms") ? 1000 : 1);

test("every transition and animation in a deck can be turned off, runs once and is over in a moment", () => {
	const moving = [];
	css.walkDecls(/^(animation|transition)(-|$)/, (decl) => {
		if (decl.value === "none") return;
		const selector = fullSelector(decl.parent);
		moving.push(selector);
		// 2.3.3: on only when the reader has not asked for less motion, or switched off in the same rule when they have.
		const override = decl.parent.nodes.find((node) => node.type === "atrule" && node.name === "media" && node.params.includes("prefers-reduced-motion: reduce"));
		const off = override?.nodes.some((node) => node.prop === decl.prop && node.value === "none");
		expect(inMedia(decl, "prefers-reduced-motion: no-preference") || off, `\`${decl.prop}\` on "${selector}" runs for a reader who asked for less motion`).toBeTruthy();
		// 2.2.2: nothing loops or runs back and forth, and nothing lasts five seconds.
		expect(decl.value, `"${selector}" repeats`).not.toMatch(/\b(infinite|alternate|alternate-reverse)\b/);
		expect(decl.prop, `"${selector}" sets how often or which way it runs`).not.toMatch(/iteration-count|direction/);
		const times = decl.value.match(/\b[\d.]+m?s\b/g) ?? [];
		expect(times.length > 0, `"${selector}" names no duration`).toBeTruthy();
		expect(times.reduce((sum, time) => sum + seconds(time), 0) < 1, `"${selector}" runs for a second or more`).toBeTruthy();
	});
	expect(moving.length >= 4, `found ${moving.length} of the deck's transitions and animations`).toBeTruthy();
	css.walkDecls("scroll-behavior", (decl) => {
		if (decl.value !== "smooth") return;
		const reduced = decl.parent.nodes.find((item) => item.type === "atrule" && item.params.replace(/\s+/g, " ") === "(prefers-reduced-motion: reduce)");
		expect(reduced?.nodes.some((item) => item.type === "decl" && item.prop === "scroll-behavior" && item.value === "auto"), "the slide scroll is instant for a reader who asked for less motion").toBe(true);
	});
});

test("no deck animation blinks: each keyframe set moves one way and changes no color", () => {
	const still = new Set(["scale", "stroke-dasharray", "stroke-dashoffset", "marker"]);
	let count = 0;
	css.walkAtRules("keyframes", (rule) => {
		count += 1;
		const frames = keyframes(rule.params);
		for (const [offset, frame] of Object.entries(frames)) for (const prop of Object.keys(frame)) expect(still.has(prop), `@keyframes ${rule.params} animates \`${prop}\` at ${offset}; opacity, visibility and color can flash`).toBeTruthy();
		// A property set at more than two stops could go there and back; only a held value may.
		for (const prop of still) {
			const values = Object.values(frames).map((frame) => frame[prop]).filter(Boolean);
			expect(values.length <= 2 || new Set(values).size === 1, `@keyframes ${rule.params} moves \`${prop}\` through ${values.join(", ")}`).toBeTruthy();
		}
	});
	expect(count, "pop-in and draw-on").toBe(2);
});

test("docs/slides.md documents the classes beside SVG reveals", () => {
	const docs = read("docs", "slides.md");
	const section = docs.slice(docs.indexOf("**SVG reveals.**"), docs.indexOf("**Reading size.**"));
	for (const name of ["step", "pop", "draw"]) expect(section, `no row for \`${name}\``).toMatch(new RegExp(`\\| \`${name}\` \\|`));
	for (const text of ['<g class="step">', 'class="stroke-accent draw"', '<g class="pop">', "prefers-reduced-motion: no-preference", '<g class="answer">', "2.3.3", "2.2.2", "2.3.2", "The finished figure says everything"]) expect(section.includes(text), `the section is missing ${text}`).toBeTruthy();
});

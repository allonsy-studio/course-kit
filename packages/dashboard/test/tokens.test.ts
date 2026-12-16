/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { describe, expect, it } from "vitest";

import css from "../src/styles/tokens.css?raw";

const tokens = Object.fromEntries([...css.matchAll(/--(ck-[\w-]+):\s*(#[0-9a-f]{6})/gi)].map(([, name, hex]) => [name, hex]));

function luminance(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const c = parseInt(hex.slice(i, i + 2), 16) / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

/** Text and background pairs the dashboard uses. */
const TEXT_PAIRS: [string, string][] = [
	["ck-ink", "ck-surface-page"],
	["ck-ink", "ck-surface-raised"],
	["ck-ink", "ck-surface-panel"],
	["ck-ink", "ck-surface-button"],
	["ck-ink-strong", "ck-surface-panel"],
	["ck-ink-muted", "ck-surface-page"],
	["ck-ink-muted", "ck-surface-raised"],
	["ck-ink-muted", "ck-surface-panel"],
	["ck-link", "ck-surface-page"],
	["ck-link", "ck-surface-raised"],
	["ck-link", "ck-surface-panel"],
	["ck-ink-on-primary", "ck-primary"],
	["ck-ink-on-primary", "ck-ink-strong"],
	["ck-error", "ck-surface-raised"],
];

describe("tokens", () => {
	it.each(TEXT_PAIRS)("%s on %s meets 7:1 (WCAG AAA)", (fg, bg) => {
		expect(tokens[fg], fg).toBeDefined();
		expect(tokens[bg], bg).toBeDefined();
		expect(contrast(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(7);
	});

	it("progress fill meets 3:1 against its track (WCAG 1.4.11)", () => {
		expect(contrast(tokens["ck-progress"], tokens["ck-surface-placeholder"])).toBeGreaterThanOrEqual(3);
	});

	it("focus ring meets 3:1 against every surface (WCAG 2.4.13)", () => {
		for (const bg of ["ck-surface-page", "ck-surface-raised", "ck-surface-panel"]) {
			expect(contrast(tokens["ck-focus"], tokens[bg])).toBeGreaterThanOrEqual(3);
		}
	});
});

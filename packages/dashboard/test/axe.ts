/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import axe from "axe-core";

/**
 * Runs axe on a rendered tree with the WCAG 2.2 A, AA and AAA rules and returns the violations as readable lines.
 * jsdom has no layout, so colour contrast is checked in `tokens.test.ts` instead.
 */
export async function axeViolations(container: Element = document.body): Promise<string[]> {
	const results = await axe.run(container, {
		runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag2aaa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
		rules: { "color-contrast": { enabled: false }, "color-contrast-enhanced": { enabled: false }, region: { enabled: false } },
	});
	return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${v.help} (${n.target.join(" ")})`));
}

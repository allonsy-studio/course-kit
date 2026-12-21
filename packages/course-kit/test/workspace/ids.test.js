/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { describe, expect, it } from "vitest";
import { createId, ID_PATTERN, isId, slugify } from "../../lib/workspace/ids.js";

describe("permanent IDs", () => {
	it("keeps a readable stem and adds a random suffix", () => {
		const id = createId("CS 210: Web Design");
		expect(id).toMatch(/^cs-210-web-design-[0-9a-z]{6}$/);
		expect(isId(id)).toBe(true);
	});

	it("never uses the look-alike letters i, l, o and u in the suffix", () => {
		for (let n = 0; n < 200; n++) expect(createId("x").slice(2)).not.toMatch(/[ilou]/);
	});

	it("draws again when an ID is taken", () => {
		const seen = new Set();
		let calls = 0;
		const id = createId("a", (candidate) => {
			calls++;
			seen.add(candidate);
			return calls < 3;
		});
		expect(calls).toBe(3);
		expect(seen.has(id)).toBe(true);
	});

	it("uses a longer random ID without a label", () => {
		expect(createId()).toMatch(/^[0-9a-z]{10}$/);
	});

	it("slugifies accents, punctuation and long labels", () => {
		expect(slugify("Écriture & Rhétorique")).toBe("ecriture-rhetorique");
		expect(slugify("  --  ")).toBe("");
		expect(slugify("x".repeat(80))).toHaveLength(40);
	});

	it("rejects values that are not IDs", () => {
		for (const value of ["", "-a", "A1", "a_b", "a".repeat(65), 3, null]) expect(isId(value)).toBe(false);
		expect(ID_PATTERN.test("a".repeat(64))).toBe(true);
	});
});

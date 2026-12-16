/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/**
 * Case- and accent-insensitive match of every word in the query against the texts.
 * An empty query matches everything.
 */
export function matches(query: string, ...texts: (string | undefined)[]): boolean {
	const fold = (s: string) => s.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase();
	const words = fold(query).split(/\s+/).filter(Boolean);
	if (!words.length) return true;
	const haystack = fold(texts.filter(Boolean).join(" "));
	return words.every((w) => haystack.includes(w));
}

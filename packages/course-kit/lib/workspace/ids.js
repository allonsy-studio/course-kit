/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/** Matches a permanent ID; mirrors `common.schema.json#/$defs/id`. */
export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** Lowercase Crockford base32: no i, l, o or u, so IDs read back without mistakes. */
const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";

const SUFFIX = 6;

/**
 * Whether a value is a valid permanent ID.
 * @param {unknown} value
 * @returns {value is string}
 */
export const isId = (value) => typeof value === "string" && ID_PATTERN.test(value);

/**
 * A readable ID part from a label: lowercase ASCII words joined by hyphens.
 * @param {string} label such as "CS 210: Web Design"
 * @returns {string} such as "cs-210-web-design", at most 40 characters
 */
export function slugify(label) {
	return label
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.slice(0, 40)
		.replace(/^-+|-+$/g, "");
}

/**
 * A random suffix from the Web Crypto API, so it runs in Node and the browser.
 * @param {number} [length]
 */
function randomPart(length = SUFFIX) {
	const bytes = crypto.getRandomValues(new Uint8Array(length));
	let out = "";
	for (const byte of bytes) out += ALPHABET[byte & 31];
	return out;
}

/**
 * Makes a new permanent ID. A label keeps it readable; the random suffix keeps two records
 * with the same label, such as the same course number at two colleges, apart.
 * @param {string} [label] such as a course code or term name
 * @param {(id: string) => boolean} [taken] true when an ID is already used; a clash draws a new suffix
 * @returns {string} such as "cs-210-4k9x2m"
 */
export function createId(label = "", taken = () => false) {
	const stem = slugify(label);
	for (;;) {
		const id = stem ? `${stem}-${randomPart()}` : randomPart(10);
		if (!taken(id)) return id;
	}
}

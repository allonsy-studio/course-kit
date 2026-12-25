/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/**
 * Draws the page.
 * @param {HTMLElement} element
 */
export default function mount(element) {
	element.textContent = "Nothing to grade.";
	return () => element.replaceChildren();
}

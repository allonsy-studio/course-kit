/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/**
 * @typedef {object} Step one step a command finished, for a progress list
 * @property {"done" | "skipped" | "warning"} status
 * @property {string} message
 */

/** @typedef {(step: Step) => void} OnStep */

/** @type {OnStep} */
export const quiet = () => {};

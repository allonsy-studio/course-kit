/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/** Cascade levels, least to most specific. */
export const LEVELS = /** @type {const} */ (["kit", "institution", "instructor", "course", "offering"]);

/** @typedef {(typeof LEVELS)[number]} Level */

/**
 * @typedef {object} Layer one level's values
 * @property {Level} level
 * @property {string} name shown as the source, such as "CS 210" or "Example College pack 3"
 * @property {Record<string, unknown>} [values]
 * @property {readonly string[]} [locked] keys later layers cannot override; locks the value in force here
 */

/**
 * @typedef {object} Resolved
 * @property {unknown} value
 * @property {Level | "machine"} level where the value came from
 * @property {string} source name of that layer
 * @property {string} [lockedBy] name of the layer that locked it
 * @property {string[]} [ignored] names of later layers whose value the lock overrode
 */

/**
 * @typedef {object} ResolveOptions
 * @property {Record<string, unknown>} [machine] values saved on this computer only
 * @property {ReadonlySet<string>} [machineKeys] settings read only from `machine`
 */

/**
 * Resolves settings through the cascade: kit default, then each layer in order. A locked key
 * keeps the value in force at the layer that locked it.
 * @param {Record<string, unknown>} defaults kit defaults; only these keys resolve
 * @param {readonly Layer[]} layers in cascade order
 * @param {ResolveOptions} [options]
 * @returns {Record<string, Resolved>}
 */
export function resolveSettings(defaults, layers, { machine = {}, machineKeys = new Set() } = {}) {
	/** @type {Record<string, Resolved>} */
	const out = {};
	for (const [key, value] of Object.entries(defaults)) {
		if (machineKeys.has(key)) {
			out[key] = Object.hasOwn(machine, key) ? { value: machine[key], level: "machine", source: "This computer only" } : { value, level: "kit", source: "Kit default" };
			continue;
		}
		/** @type {Resolved} */
		let resolved = { value, level: "kit", source: "Kit default" };
		for (const layer of layers) {
			const has = layer.values !== undefined && Object.hasOwn(layer.values, key);
			if (resolved.lockedBy) {
				if (has) (resolved.ignored ??= []).push(layer.name);
				continue;
			}
			if (has) resolved = { value: layer.values?.[key], level: layer.level, source: layer.name };
			if (layer.locked?.includes(key)) resolved.lockedBy = layer.name;
		}
		out[key] = resolved;
	}
	return out;
}

/**
 * Plain values from a resolved set.
 * @param {Record<string, Resolved>} resolved
 * @returns {Record<string, unknown>}
 */
export const valuesOf = (resolved) => Object.fromEntries(Object.entries(resolved).map(([key, r]) => [key, r.value]));

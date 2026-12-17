/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { LEVELS } from "./types.js";
import type { Layer, Level, ResolvedSetting, SettingDefinition, SettingValue } from "./types.js";

const rank = (level: Level): number => LEVELS.indexOf(level);

/**
 * Resolves each setting through the cascade, kit default first, most specific last.
 * A locked entry stops later layers from overriding it.
 * @param definitions Settings to resolve.
 * @param layers Layers in force at the shown level, any order.
 * @param machine Values saved only on this computer.
 * @param shown Level whose own values count as overrides.
 */
export function resolveSettings(definitions: SettingDefinition[], layers: Layer[], machine: Record<string, SettingValue>, shown: Level): ResolvedSetting[] {
	const ordered = [...layers].sort((a, b) => rank(a.level) - rank(b.level));
	return definitions.map((definition) => {
		if (definition.machineLocal) {
			const own = definition.key in machine;
			return { definition, value: own ? machine[definition.key]! : definition.default, source: own ? "This computer only" : "Kit default", sourceLevel: own ? "machine" : "kit", overridden: false };
		}
		let resolved: ResolvedSetting = { definition, value: definition.default, source: "Kit default", sourceLevel: "kit", overridden: false };
		for (const layer of ordered) {
			const entry = layer.values[definition.key];
			if (!entry || rank(layer.level) > rank(shown)) continue;
			if (resolved.lockedBy) break;
			resolved = { definition, value: entry.value, source: layer.name, sourceLevel: layer.level, overridden: layer.level === shown };
			if (entry.locked && layer.level !== shown) resolved.lockedBy = layer.name;
		}
		return resolved;
	});
}

/**
 * Lists the layers that apply at a level: every layer up to and including it.
 * @param layers All known layers.
 * @param shown Level being viewed.
 */
export function layersFor(layers: Layer[], shown: Level): Layer[] {
	return layers.filter((layer) => rank(layer.level) <= rank(shown));
}

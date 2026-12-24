/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { LEVELS, machineKeys, resolveSettings, settingDefaults } from "@allons-y/course-kit/settings";
import type { Layer, SettingSchema } from "@allons-y/course-kit/settings";
import { toDefinition } from "./schema.js";
import type { EditableLevel, ResolvedSetting } from "./types.js";

/** The parts of the settings snapshot the cascade needs. */
export interface CascadeInput {
	settings: SettingSchema[];
	/** In cascade order. */
	layers: Layer[];
	machine: Record<string, unknown>;
}

/**
 * Resolves every setting at a level with the kit's cascade.
 * @param input Settings, layers and values saved on this computer.
 * @param shown Level being viewed; layers past it are left out, and its own values count as overrides.
 */
export function settingRows({ settings, layers, machine }: CascadeInput, shown: EditableLevel): ResolvedSetting[] {
	const inForce = layers.filter((layer) => LEVELS.indexOf(layer.level) <= LEVELS.indexOf(shown));
	const resolved = resolveSettings(settingDefaults(settings), inForce, { machine, machineKeys: machineKeys(settings) });
	return settings.map((setting) => {
		const { value, source, level, lockedBy } = resolved[setting.key]!;
		return { definition: toDefinition(setting), value, source, lockedBy, overridden: level === shown };
	});
}

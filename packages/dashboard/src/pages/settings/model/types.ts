/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/** Cascade levels, least to most specific. */
export const LEVELS = ["kit", "institution", "instructor", "course", "offering"] as const;

export type Level = (typeof LEVELS)[number];

/** Levels the page can show values for; kit and institution are inherited sources only. */
export type EditableLevel = Extract<Level, "instructor" | "course" | "offering">;

export type SettingValue = boolean | number | string;

interface BaseDefinition {
	/** Settings-file key, such as `instructorFilePrefix`. */
	key: string;
	label: string;
	/** One short sentence shown under the label. */
	description: string;
	/** Plugin that owns the setting; core when absent. */
	plugin?: string;
	/** Saved only on this computer, never in a committed file. */
	machineLocal?: boolean;
	/** Shown only while this boolean setting is on. */
	dependsOn?: string;
	/** Carries the visible AI badge and disclosure. */
	ai?: boolean;
}

export interface BooleanDefinition extends BaseDefinition {
	type: "boolean";
	default: boolean;
}

export interface NumberDefinition extends BaseDefinition {
	type: "number";
	default: number;
	min: number;
	max: number;
	/** Field label beside the input, such as "Per term". */
	unit: string;
}

export interface TextDefinition extends BaseDefinition {
	type: "text";
	default: string;
	/** Field label beside the input. */
	field: string;
	maxLength?: number;
	/** Empty string allowed (turns the feature off). */
	allowEmpty?: boolean;
}

export interface PathDefinition extends BaseDefinition {
	type: "path";
	default: string;
}

/** A key pasted here goes to the git-ignored `.env`; the settings file keeps only `envVar`. */
export interface SecretDefinition extends BaseDefinition {
	type: "secret";
	default: "";
	envVar: string;
}

/** Read-only summary of a structured value edited elsewhere, such as the grade scale. */
export interface SummaryDefinition extends BaseDefinition {
	type: "summary";
	default: string;
}

export type SettingDefinition = BooleanDefinition | NumberDefinition | TextDefinition | PathDefinition | SecretDefinition | SummaryDefinition;

export interface LayerEntry {
	value: SettingValue;
	/** Later levels cannot override this value. */
	locked?: boolean;
}

export interface Layer {
	level: Level;
	/** Display name of the level, such as "CS 210" or "Example College pack v3". */
	name: string;
	values: Record<string, LayerEntry>;
}

export interface ResolvedSetting {
	definition: SettingDefinition;
	value: SettingValue;
	/** Name of the layer that set the value. */
	source: string;
	sourceLevel: Level | "machine";
	/** Set when a less specific level locked the value. */
	lockedBy?: string;
	/** True when the shown level holds its own value for this key. */
	overridden: boolean;
}

export interface ScopeCrumb {
	level: EditableLevel;
	id: string;
	name: string;
}

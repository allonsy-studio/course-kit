/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Level } from "@allons-y/course-kit/settings";

/** Levels the page can show values for; kit and institution are inherited sources only. */
export type EditableLevel = Extract<Level, "instructor" | "course" | "offering">;

/** A value the page can edit; structured ones are read-only here. */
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
}

export interface NumberDefinition extends BaseDefinition {
	type: "number";
	min: number;
	max: number;
	/** Field label beside the input, such as "Per term". */
	unit: string;
}

export interface TextDefinition extends BaseDefinition {
	type: "text";
	/** Field label beside the input. */
	field: string;
	maxLength?: number;
}

export interface PathDefinition extends BaseDefinition {
	type: "path";
}

/** A key pasted here goes to the git-ignored `.env`; the setting's value is only the variable's name. */
export interface SecretDefinition extends BaseDefinition {
	type: "secret";
}

/** Read-only summary of a structured value edited elsewhere, such as the grade scale. */
export interface SummaryDefinition extends BaseDefinition {
	type: "summary";
}

export type SettingDefinition = BooleanDefinition | NumberDefinition | TextDefinition | PathDefinition | SecretDefinition | SummaryDefinition;

export interface ResolvedSetting {
	definition: SettingDefinition;
	value: unknown;
	/** Name of the layer that set the value. */
	source: string;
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

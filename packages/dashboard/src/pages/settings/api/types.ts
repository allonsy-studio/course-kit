/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Layer, SettingSchema } from "@allons-y/course-kit/settings";
import type { EditableLevel, ScopeCrumb, SettingValue } from "../model/types.js";

export interface InstitutionLms {
	id: string;
	name: string;
	isDefault: boolean;
	firstTerm?: string;
	lastTerm?: string;
	/** ISO date the LMS stops being offered. */
	deprecatedOn?: string;
}

export interface Term {
	id: string;
	name: string;
	/** ISO dates. */
	startsOn: string;
	endsOn: string;
	holidays: number;
}

export interface Institution {
	name: string;
	timezone: string;
	lms: InstitutionLms[];
	terms: Term[];
	/** Pack the institution came from, with what it locks. */
	pack?: { name: string; locks: string[] };
}

export interface Plugin {
	id: string;
	name: string;
	version: string;
	source: string;
	enabled: boolean;
	/** Core range the plugin needs, when the installed core is too old. */
	needsCore?: string;
}

export interface CollegePack {
	id: string;
	name: string;
	version: number;
	lastTerm: string;
	update?: { version: number; changes: string[] };
}

export interface Backup {
	id: string;
	/** ISO date-time. */
	takenAt: string;
	sizeMb: number;
}

export interface BackupState {
	automatic: boolean;
	schedule: string;
	location: string | null;
	keep: number;
	recent: Backup[];
}

export interface SettingsSnapshot {
	/** Core settings, then those of the plugins that are on. */
	settings: SettingSchema[];
	/** The kit's `settingsLayers` for the chosen offering, in cascade order. */
	layers: Layer[];
	machine: Record<string, unknown>;
	/** Workspace, course and offering, in that order. */
	scope: ScopeCrumb[];
	/** Env variables that hold a value; values never leave the server. */
	envSet: string[];
	institution: Institution;
	timezones: string[];
	plugins: Plugin[];
	packs: CollegePack[];
	backups: BackupState;
}

export interface SaveRequest {
	level: EditableLevel;
	/** New values for the level. */
	set: Record<string, SettingValue>;
	/** Keys whose override at this level is removed, so the inherited value applies. */
	clear: string[];
	/** Values saved only on this computer. */
	machine: Record<string, SettingValue>;
	/** Pasted keys by env variable; written to `.env`, never echoed. */
	secrets: Record<string, string>;
}

/**
 * Thrown when the server rejects values. For settings, each message is keyed by setting and reads
 * on from its label, such as "must be 10 or less" (the kit's `validateSettings`).
 */
export class ValidationError extends Error {
	constructor(public readonly fields: Record<string, string>) {
		super("Some values were not saved.");
		this.name = "ValidationError";
	}
}

/** Settings methods of the dashboard API. */
export interface SettingsApi {
	getSettings(): Promise<SettingsSnapshot>;
	saveSettings(request: SaveRequest): Promise<void>;
	saveInstitution(change: Pick<Institution, "name" | "timezone">): Promise<void>;
	setPluginEnabled(id: string, enabled: boolean): Promise<void>;
	applyPackUpdate(id: string): Promise<void>;
	backUpNow(): Promise<Backup>;
	/** Restores beside newer data; never overwrites it. */
	restoreBackup(id: string, recoveryKey: string): Promise<{ folder: string }>;
}

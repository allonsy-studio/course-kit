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
	deprecated: boolean;
	/** ISO date the LMS stops being offered, when known. */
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
	/** Null before the first institution is added. */
	id: string | null;
	name: string;
	timezone: string;
	lms: InstitutionLms[];
	terms: Term[];
	/** Pack the institution came from, with what it locks. */
	pack?: { name: string; locks: string[] };
}

export type InstitutionChange = Pick<Institution, "id" | "name" | "timezone">;

export interface Plugin {
	/** npm package name. */
	id: string;
	name: string;
	version: string;
	source: string;
	enabled: boolean;
	/** Why the plugin does not work, in a sentence. */
	problem?: string;
}

export interface CollegePack {
	id: string;
	name: string;
	version: string;
	lastTerm?: string;
	update?: { version: string; changes: string[] };
}

export interface Backup {
	id: string;
	/** ISO date-time. */
	takenAt: string;
	bytes: number;
	/** The database was damaged when this was made, so only its student files can be restored. */
	damaged?: boolean;
	/** Why it cannot be restored. */
	problem?: string;
}

export interface BackupState {
	/** Folder backups go to; null when it cannot be used. */
	location: string | null;
	/** Why backups cannot be made or listed. */
	problem?: string;
	/** Newest first. */
	recent: Backup[];
}

export interface BackupResult {
	backup: Backup;
	/** What the data check found just before the backup. */
	check?: { errors: number; warnings: number };
	/** Links and other entries that could not be copied. */
	skipped: string[];
}

export interface RestoreResult {
	folder: string;
	/** True for a damaged backup, which gives back student files but no database. */
	filesOnly: boolean;
	/** Plugins whose data is in the backup but which are off now. */
	pluginsOff: string[];
}

/** What the Settings page is showing: nothing for the workspace alone, a course, and one of its offerings. */
export interface SettingsScope {
	course?: string;
	/** Without one, the course's most relevant offering is used. */
	offering?: string;
}

export interface SettingsSnapshot {
	/** Core settings, then those of the plugins that are on. */
	settings: SettingSchema[];
	/** Live values down to the course, in cascade order. */
	layers: Layer[];
	/** What the offering runs under: the copy made when it was created, then its own values. */
	offeringLayers: Layer[];
	machine: Record<string, unknown>;
	/** Workspace, course and offering, in that order, as far as they are chosen. */
	scope: ScopeCrumb[];
	/** The course's offerings, most relevant first. */
	offerings: { id: string; name: string }[];
	/** Env variables that hold a value; values never leave the server. */
	envSet: string[];
	institution: Institution;
	/** How many institutions the workspace has. */
	institutionCount: number;
	timezones: string[];
	plugins: Plugin[];
	packs: CollegePack[];
	backups: BackupState;
	/** Workspace files that could not be read, each with what is wrong. */
	problems: string[];
}

export interface SaveRequest {
	level: EditableLevel;
	/** ID of the workspace, course or offering. */
	id: string;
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
	getSettings(scope?: SettingsScope): Promise<SettingsSnapshot>;
	saveSettings(request: SaveRequest): Promise<void>;
	saveInstitution(change: InstitutionChange): Promise<void>;
	/** Resolves to the plugin as it is now, or nothing when it is no longer listed. */
	setPluginEnabled(id: string, enabled: boolean): Promise<Plugin | undefined>;
	applyPackUpdate(id: string): Promise<void>;
	suggestPassphrase(): Promise<string>;
	/** The passphrase is used once and never kept. */
	backUpNow(passphrase: string): Promise<BackupResult>;
	/** Restores beside newer data; never overwrites it. */
	restoreBackup(id: string, passphrase: string): Promise<RestoreResult>;
}

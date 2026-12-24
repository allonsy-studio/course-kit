/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { settingDefaults, settingSchemas } from "@allons-y/course-kit/settings";
import { ValidationError } from "./types.js";
import type { SettingsApi, SettingsSnapshot } from "./types.js";

/** Sample workspace: one institution from a college pack, one course, one offering. */
export function sampleSnapshot(): SettingsSnapshot {
	return {
		settings: [...settingSchemas()],
		layers: [
			{ level: "institution", name: "Example College pack v3", values: { gradeScale: settingDefaults().gradeScale }, locked: ["gradeScale"] },
			{ level: "instructor", name: "Workspace", values: {} },
			{ level: "course", name: "CS 210", values: { extensionLimit: 3 } },
			{ level: "offering", name: "Spring 2027", values: {} },
		],
		machine: { privateDataFolder: "~/instructor-private" },
		scope: [
			{ level: "instructor", id: "workspace", name: "Workspace" },
			{ level: "course", id: "cs-210", name: "CS 210" },
			{ level: "offering", id: "cs-210-2027sp", name: "Spring 2027" },
		],
		envSet: [],
		institution: {
			name: "Example College",
			timezone: "America/New_York",
			lms: [
				{ id: "canvas", name: "Canvas", isDefault: true, firstTerm: "Fall 2024" },
				{ id: "moodle", name: "Moodle", isDefault: false, lastTerm: "Spring 2025", deprecatedOn: "2025-06-01" },
			],
			terms: [
				{ id: "2027sp", name: "Spring 2027", startsOn: "2027-01-11", endsOn: "2027-05-07", holidays: 3 },
				{ id: "2027fa", name: "Fall 2027", startsOn: "2027-08-23", endsOn: "2027-12-10", holidays: 4 },
			],
			pack: { name: "Example College pack v3", locks: ["grade scale", "attendance policy", "academic integrity policy"] },
		},
		timezones: ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu", "Europe/London", "UTC"],
		plugins: [
			{ id: "grading", name: "Grading", version: "1.0.0", source: "npm @allons-y", enabled: false },
			{ id: "canvas", name: "Canvas LMS", version: "1.0.0", source: "npm @allons-y", enabled: false },
			{ id: "website", name: "Student website", version: "1.0.0", source: "npm @allons-y", enabled: false },
		],
		packs: [{ id: "example-college", name: "Example College", version: 3, lastTerm: "Fall 2027", update: { version: 4, changes: ["Adds Summer 2028 term dates", "Moves the D cut-off from 60 to 63", "Marks Moodle as removed"] } }],
		backups: {
			automatic: true,
			schedule: "Daily",
			location: "/Volumes/Backup/course-kit",
			keep: 30,
			recent: [
				{ id: "b2", takenAt: "2026-12-16T13:00:00Z", sizeMb: 42 },
				{ id: "b1", takenAt: "2026-12-15T13:00:00Z", sizeMb: 41 },
			],
		},
	};
}

/**
 * In-memory settings over the sample workspace, used until the local server lands.
 * @param seed Starting data; defaults to the sample workspace.
 * @param wait Delays and clones each answer, as the shared sample API does.
 */
export function createSampleSettingsApi(seed: SettingsSnapshot = sampleSnapshot(), wait: <T>(value: T) => Promise<T> = async (v) => structuredClone(v)): SettingsApi {
	const state: SettingsSnapshot = structuredClone(seed);
	let next = state.backups.recent.length + 1;
	return {
		getSettings: () => wait(state),
		async saveSettings({ level, set, clear, machine, secrets }) {
			// Loaded on save, so the schema checker stays out of the bundle once the server checks values.
			const { validateSettings } = await import("@allons-y/course-kit/validate");
			const errors = validateSettings(state.settings, { ...set, ...machine });
			if (Object.keys(errors).length) throw new ValidationError(errors);
			const layer = state.layers.find((l) => l.level === level);
			if (!layer) throw new Error(`No ${level} layer.`);
			for (const key of clear) delete layer.values?.[key];
			layer.values = { ...layer.values, ...set };
			Object.assign(state.machine, machine);
			for (const [envVar, value] of Object.entries(secrets)) {
				if (value && !state.envSet.includes(envVar)) state.envSet.push(envVar);
			}
		},
		async saveInstitution(change) {
			if (!change.name.trim()) throw new ValidationError({ name: "Enter the institution name." });
			Object.assign(state.institution, change);
		},
		async setPluginEnabled(id, enabled) {
			const plugin = state.plugins.find((p) => p.id === id);
			if (!plugin) throw new Error(`No plugin ${id}.`);
			plugin.enabled = enabled;
		},
		async applyPackUpdate(id) {
			const pack = state.packs.find((p) => p.id === id);
			if (!pack?.update) throw new Error(`No update for ${id}.`);
			pack.version = pack.update.version;
			delete pack.update;
		},
		async backUpNow() {
			const backup = { id: `b${++next}`, takenAt: new Date().toISOString(), sizeMb: state.backups.recent[0]?.sizeMb ?? 1 };
			state.backups.recent.unshift(backup);
			return backup;
		},
		async restoreBackup(id, recoveryKey) {
			const backup = state.backups.recent.find((b) => b.id === id);
			if (!backup) throw new Error(`No backup ${id}.`);
			if (recoveryKey.trim().length < 8) throw new ValidationError({ recoveryKey: "That recovery key does not match this backup." });
			return { folder: `${state.machine.privateDataFolder ?? "~/instructor-private"}-restored-${backup.takenAt.slice(0, 10)}` };
		},
	};
}

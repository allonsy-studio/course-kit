/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { settingDefaults, settingSchemas } from "@allons-y/course-kit/settings";
import { validateSettings } from "@allons-y/course-kit/validate";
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
		],
		offeringLayers: [
			{ level: "institution", name: "Example College pack v3", values: { gradeScale: settingDefaults().gradeScale }, locked: ["gradeScale"] },
			{ level: "course", name: "CS 210", values: { extensionLimit: 3 } },
			{ level: "offering", name: "Spring 2027", values: {} },
		],
		machine: { privateDataFolder: "~/instructor-private" },
		scope: [
			{ level: "instructor", id: "workspace", name: "Workspace" },
			{ level: "course", id: "cs-210", name: "CS 210" },
			{ level: "offering", id: "cs-210-2027sp", name: "Spring 2027" },
		],
		offerings: [{ id: "cs-210-2027sp", name: "Spring 2027" }],
		envSet: [],
		institutionCount: 1,
		institution: {
			id: "example-college",
			name: "Example College",
			timezone: "America/New_York",
			lms: [
				{ id: "canvas", name: "Canvas", isDefault: true, deprecated: false, firstTerm: "Fall 2024" },
				{ id: "moodle", name: "Moodle", isDefault: false, lastTerm: "Spring 2025", deprecated: true, deprecatedOn: "2025-06-01" },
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
		packs: [{ id: "example-college", name: "Example College", version: "3", lastTerm: "Fall 2027", update: { version: "4", changes: ["Adds Summer 2028 term dates", "Moves the D cut-off from 60 to 63", "Marks Moodle as removed"] } }],
		backups: {
			location: "/Volumes/Backup/course-kit",
			recent: [
				{ id: "b2", takenAt: "2026-12-16T13:00:00Z", bytes: 42_000_000 },
				{ id: "b1", takenAt: "2026-12-15T13:00:00Z", bytes: 41_000_000 },
			],
		},
		problems: [],
	};
}

/**
 * In-memory settings over the sample workspace. Every course shows the same one.
 * @param seed Starting data; defaults to the sample workspace.
 * @param wait Delays and clones each answer, as the shared sample API does.
 */
export function createSampleSettingsApi(seed: SettingsSnapshot = sampleSnapshot(), wait: <T>(value: T) => Promise<T> = async (v) => structuredClone(v)): SettingsApi {
	const state: SettingsSnapshot = structuredClone(seed);
	let next = state.backups.recent.length + 1;
	return {
		getSettings: ({ course } = {}) => wait(course ? state : { ...state, offerings: [], offeringLayers: [], layers: state.layers.filter((l) => l.level !== "course"), scope: state.scope.slice(0, 1) }),
		async saveSettings({ level, set, clear, machine, secrets }) {
			const errors = validateSettings(state.settings, { ...set, ...machine });
			if (Object.keys(errors).length) throw new ValidationError(errors);
			// The sample offering has no copy of its own, so a course change shows there too.
			const layers = [...state.layers, ...state.offeringLayers].filter((l) => l.level === level);
			if (!layers.length) throw new Error(`No ${level} layer.`);
			for (const layer of layers) {
				for (const key of clear) delete layer.values?.[key];
				layer.values = { ...layer.values, ...set };
			}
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
			return structuredClone(plugin);
		},
		async applyPackUpdate(id) {
			const pack = state.packs.find((p) => p.id === id);
			if (!pack?.update) throw new Error(`No update for ${id}.`);
			pack.version = pack.update.version;
			delete pack.update;
		},
		suggestPassphrase: async () => "maple-otter-lantern-quiet-river-sample",
		async backUpNow(passphrase) {
			if (passphrase.length < 12) throw new ValidationError({ passphrase: "Use at least 12 characters." });
			const backup = { id: `b${++next}`, takenAt: new Date().toISOString(), bytes: state.backups.recent[0]?.bytes ?? 1_000_000 };
			state.backups.recent.unshift(backup);
			return { backup, check: { errors: 0, warnings: 0 }, skipped: [] };
		},
		async restoreBackup(id, passphrase) {
			const backup = state.backups.recent.find((b) => b.id === id);
			if (!backup) throw new Error(`No backup ${id}.`);
			if (passphrase.length < 12) throw new ValidationError({ passphrase: "That passphrase does not open this backup." });
			return { filesOnly: false, pluginsOff: [], folder: `${state.machine.privateDataFolder ?? "~/instructor-private"}-restored-${backup.takenAt.slice(0, 10)}` };
		},
	};
}

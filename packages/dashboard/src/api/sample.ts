/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { createSampleSettingsApi, sampleSnapshot } from "../pages/settings/api/sample.js";
import type { SettingsSnapshot } from "../pages/settings/api/types.js";
import type { CourseSummary, DashboardApi, SetupStatus } from "./client.js";

/** Made-up courses for development and tests. */
export const SAMPLE_COURSES: CourseSummary[] = [
	{ id: "cs-210", shortName: "CS 210" },
	{ id: "cs-115", shortName: "CS 115" },
	{ id: "art-250", shortName: "ART 250" },
];

/** Welcome's states, for development (`?sample=fresh`) and tests. */
export const SAMPLE_SETUP = {
	fresh: {
		steps: [
			{ key: "details", filled: 0, total: 3 },
			{ key: "institution", filled: 0, total: 5 },
			{ key: "course", filled: 0, total: 4 },
		],
		warnings: [],
	},
	partial: {
		steps: [
			{ key: "details", filled: 3, total: 3 },
			{ key: "institution", filled: 2, total: 5 },
			{ key: "course", filled: 0, total: 4 },
		],
		warnings: [],
	},
	done: {
		steps: [
			{ key: "details", filled: 3, total: 3 },
			{ key: "institution", filled: 5, total: 5 },
			{ key: "course", filled: 4, total: 4 },
		],
		warnings: [],
	},
	"cloud-sync": {
		steps: [
			{ key: "details", filled: 3, total: 3 },
			{ key: "institution", filled: 0, total: 5 },
			{ key: "course", filled: 0, total: 4 },
		],
		warnings: [{ kind: "cloud-sync", folder: "~/Dropbox/teaching" }],
	},
} satisfies Record<string, SetupStatus>;

export type SampleSetup = keyof typeof SAMPLE_SETUP;

export interface SampleOptions {
	courses?: CourseSummary[];
	setup?: SetupStatus;
	/** Milliseconds to wait before answering, to show loading states. */
	delay?: number;
	/** Starting settings; defaults to the sample workspace. */
	settings?: SettingsSnapshot;
}

/** An in-memory API with made-up data, used until the local server lands (plan branch 9). */
export function createSampleApi({ courses = SAMPLE_COURSES, setup = SAMPLE_SETUP.partial, delay = 0, settings = sampleSnapshot() }: SampleOptions = {}): DashboardApi {
	const wait = <T>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(structuredClone(value)), delay));
	return {
		listCourses: () => wait(courses),
		getSetupStatus: () => wait(setup),
		...createSampleSettingsApi(settings, wait),
	};
}

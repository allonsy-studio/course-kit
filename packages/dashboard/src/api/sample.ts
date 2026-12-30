/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { SAMPLE_GRADEBOOKS } from "../pages/gradebook/sample.js";
import { createSampleSettingsApi, sampleSnapshot } from "../pages/settings/api/sample.js";
import type { SettingsSnapshot } from "../pages/settings/api/types.js";
import type { ActivePlugins, CourseSummary, DashboardApi, Gradebook, SetupStatus } from "./client.js";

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
		warnings: [{ kind: "cloud-sync", what: "workspace", service: "Dropbox", folder: "~/Dropbox/teaching" }],
	},
} satisfies Record<string, SetupStatus>;

export type SampleSetup = keyof typeof SAMPLE_SETUP;

/** Shows the grading entries in the menu, for the pages still to be built. */
export const SAMPLE_PLUGINS: ActivePlugins = { on: ["grading"], pages: [] };

export interface SampleOptions {
	courses?: CourseSummary[];
	setup?: SetupStatus;
	plugins?: ActivePlugins;
	/** Gradebooks by course ID. */
	gradebooks?: Record<string, Gradebook>;
	/** Milliseconds to wait before answering, to show loading states. */
	delay?: number;
	/** Starting settings; defaults to the sample workspace. */
	settings?: SettingsSnapshot;
}

/** An in-memory API with made-up data, for development and tests. */
export function createSampleApi({ courses = SAMPLE_COURSES, setup = SAMPLE_SETUP.partial, plugins = SAMPLE_PLUGINS, gradebooks = SAMPLE_GRADEBOOKS, delay = 0, settings = sampleSnapshot() }: SampleOptions = {}): DashboardApi {
	const wait = <T>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(structuredClone(value)), delay));
	return {
		listCourses: () => wait(courses),
		getSetupStatus: () => wait(setup),
		getPlugins: () => wait(plugins),
		getGradebook: (courseId) => (gradebooks[courseId] ? wait(gradebooks[courseId]) : Promise.reject(new Error(`No sample gradebook for ${courseId}.`))),
		loadPluginPage: () => Promise.reject(new Error("The sample data has no plugin pages.")),
		...createSampleSettingsApi(settings, wait),
	};
}

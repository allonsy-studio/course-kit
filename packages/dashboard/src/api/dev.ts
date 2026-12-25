/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { DashboardApi } from "./client.js";
import { createSampleApi, SAMPLE_SETUP, type SampleSetup } from "./sample.js";

/**
 * Sample data for the dev server. `?sample=fresh|partial|done|cloud-sync` picks Welcome's state;
 * `fresh` also starts with no courses.
 */
export function createDevApi(search: string): DashboardApi {
	const sample = new URLSearchParams(search).get("sample") ?? "partial";
	const setup = SAMPLE_SETUP[sample as SampleSetup] ?? SAMPLE_SETUP.partial;
	return createSampleApi({ setup, courses: sample === "fresh" ? [] : undefined, delay: 300 });
}

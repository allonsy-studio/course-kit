/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { DashboardApi } from "../../src/api/client.js";
import { createSampleApi, SAMPLE_COURSES } from "../../src/api/sample.js";
import { sampleSnapshot } from "../../src/pages/settings/api/sample.js";
import type { SettingsSnapshot } from "../../src/pages/settings/api/types.js";
import { renderApp } from "../render.js";

/** With one course, the page shows it without a choice in the top bar. */
export const ONE_COURSE = SAMPLE_COURSES.slice(0, 1);

/**
 * Renders the app at the Settings page over fresh sample data.
 * @param options.url Starting URL, such as `/settings?level=course`.
 * @param options.edit Changes the sample settings before render.
 * @param options.api Replaces the sample API.
 */
export function renderSettings({ url = "/settings", edit, api }: { url?: string; edit?: (s: SettingsSnapshot) => void; api?: DashboardApi } = {}) {
	const settings = sampleSnapshot();
	edit?.(settings);
	const dashboardApi = api ?? createSampleApi({ settings, courses: ONE_COURSE });
	return { ...renderApp(url, dashboardApi), api: dashboardApi };
}

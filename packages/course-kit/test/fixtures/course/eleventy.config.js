/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import courseKit from "@allons-y/course-kit-website";

/** @param {import('@11ty/eleventy').UserConfig} config */
export default async function (config) {
	courseKit(config, {
		root: import.meta.dirname,
		institution: { name: "Example College", timezone: "America/New_York" },
	});
}

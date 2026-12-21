/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		name: "@allons-y/create-course-kit",
		environment: "node",
		include: ["test/**/*.test.ts"],
		testTimeout: 60_000,
	},
});

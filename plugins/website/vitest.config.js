/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		name: "@allons-y/course-kit-website",
		environment: "node",
		include: ["test/**/*.test.js"],
		setupFiles: ["./test/setup.js"],
		// Some tests run a full Eleventy build or `process.chdir`, which needs child processes and more than the 5s default.
		pool: "forks",
		testTimeout: 120_000,
		hookTimeout: 120_000,
	},
});

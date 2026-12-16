/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { defineConfig } from "vitest/config";

// Vitest workspaces; `packages/course-kit` stays on node:test until its own migration branch.
export default defineConfig({
	test: {
		projects: ["packages/dashboard"],
	},
});

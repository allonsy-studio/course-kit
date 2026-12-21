/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		projects: ["packages/*"],
		coverage: {
			provider: "v8",
			reporter: ["text", "cobertura"],
			include: ["packages/*/{index,lib/**/*,glue/**/*,skills/**/*}.js", "packages/*/src/**/*.{ts,tsx}"],
			exclude: ["**/test/**", "**/*.config.*", "**/*.d.ts"],
		},
	},
});

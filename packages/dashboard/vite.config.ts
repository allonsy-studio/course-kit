/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/** Where `course-kit start` listens. */
const SERVER = process.env.COURSE_KIT_SERVER ?? "http://127.0.0.1:4310";

export default defineConfig({
	plugins: [react()],
	build: {
		// Core ships the build, so it goes straight into that package.
		outDir: "../course-kit/dashboard",
		emptyOutDir: true,
		sourcemap: true,
	},
	server: {
		// `VITE_API=http yarn dashboard` reads the server `course-kit start` runs, which answers only its own address.
		proxy: { "^/(api|plugin-files)/": { target: SERVER, changeOrigin: true, headers: { origin: SERVER } } },
	},
	test: {
		name: "@allons-y/course-kit-dashboard",
		environment: "jsdom",
		setupFiles: ["./test/setup.ts"],
		include: ["test/**/*.test.{ts,tsx}"],
		css: true,
	},
});

import js from "@allons-y/opx-lint-js/eslint.config.js";
import json from "@allons-y/opx-lint-json/eslint.config.js";
import md from "@allons-y/opx-lint-md/eslint.config.js";
import ts from "@allons-y/opx-lint-ts/eslint.config.js";
import licenseHeader from "eslint-plugin-license-header";

const kit = "packages/course-kit";
const website = "plugins/website";

export default [
	...js,
	...json,
	...md,
	...ts,
	// Built sites and the starter's sample course are output and sample content, not source.
	{ ignores: ["**/_site/**", "**/_a11y/**", "**/coverage/**", "**/dist/**", `${kit}/dashboard/**`, `${website}/examples/**`, `${website}/landing/cypress/screenshots/**`] },
	// Written by `yarn docs` and `yarn schema`.
	{ ignores: [`${website}/docs/components-reference.md`, `${website}/docs/tokens.md`] },
	// Placeholders and task lists in templates and the sample worksheet that the Markdown rules misread.
	{ ignores: [`${kit}/skills/test-generator/templates/**`, `${website}/preview/stories/practice/sample.worksheet.md`, `${website}/preview/_slides/**`] },
	{
		// Every source and test file carries the SPDX header.
		files: ["**/src/**/*.{js,ts,tsx}", "**/test/**/*.{js,ts,tsx}", "**/bin/**/*.{js,ts}"],
		plugins: { "license-header": licenseHeader },
		rules: { "license-header/header": ["error", "./.license-header.js"] },
	},
	{
		// Scripts the kit publishes, and the preview's own, run in the browser.
		files: [`${website}/assets/scripts/**/*.js`, `${website}/preview/content/assets/**/*.js`],
		languageOptions: {
			globals: {
				document: "readonly",
				window: "readonly",
				localStorage: "readonly",
				navigator: "readonly",
				matchMedia: "readonly",
				location: "readonly",
				history: "readonly",
				URL: "readonly",
				ResizeObserver: "readonly",
				OffscreenCanvas: "readonly",
				CSSStyleSheet: "readonly",
				CustomEvent: "readonly",
				getComputedStyle: "readonly",
				requestAnimationFrame: "readonly",
				IntersectionObserver: "readonly",
				HTMLElement: "readonly",
				HTMLButtonElement: "readonly",
				customElements: "readonly",
				Event: "readonly",
				KeyboardEvent: "readonly",
				MutationObserver: "readonly",
				fetch: "readonly",
				setTimeout: "readonly",
				clearTimeout: "readonly",
				Image: "readonly",
				FormData: "readonly",
				CSS: "readonly",
				sessionStorage: "readonly",
				alert: "readonly",
				console: "readonly",
				screen: "readonly",
				NodeFilter: "readonly",
				getSelection: "readonly",
				DOMParser: "readonly",
			},
		},
	},
	{
		// The landing site's accessibility check runs in Cypress.
		files: [`${website}/landing/cypress/**/*.js`],
		languageOptions: {
			globals: {
				cy: "readonly",
				Cypress: "readonly",
				describe: "readonly",
				it: "readonly",
				expect: "readonly",
				window: "readonly",
				beforeEach: "readonly",
			},
		},
	},
];

/** Media features each audited mode emulates. */
export const MODES = {
	light: [{ name: "prefers-color-scheme", value: "light" }],
	dark: [{ name: "prefers-color-scheme", value: "dark" }],
	// Windows high contrast.
	"forced-colors": [
		{ name: "forced-colors", value: "active" },
		{ name: "prefers-color-scheme", value: "light" },
	],
};

export const A11Y_MODES = Object.keys(MODES);

export const VIEWPORTS = {
	desktop: [1280, 800],
	mobile: [390, 844],
};

/**
 * Each width and mode the axe audit runs a page in. Forced colors runs at the desktop width only: contrast is skipped
 * there, and the light and dark runs already check the mobile layout's structure.
 */
export const A11Y_RUNS = Object.keys(VIEWPORTS).flatMap((viewport) =>
	A11Y_MODES.filter((mode) => mode !== "forced-colors" || viewport === "desktop").map((mode) => [viewport, mode]),
);

/** WCAG 2.2 AAA rule sets: the A and AA rules, the AAA ones (7:1 contrast among them), & axe's best practices. */
export const A11Y_TAGS = ["wcag2a", "wcag2aa", "wcag2aaa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

/** The narrowest width a page must reflow to without scrolling sideways (WCAG 1.4.10). */
export const REFLOW_WIDTH = 320;

/** Frames whose layout is the likeliest to scroll sideways at 320px: `stacked.cy.js` also runs axe on them at that width. */
export const NARROW_FRAMES = [
	"/components/frames/site/course-summary/default/",
	"/components/frames/site/syllabus/default/",
	"/components/frames/site/syllabus/with-additional-outcomes/",
	"/components/frames/site/instructor/default/",
	"/components/frames/site/instructor/icon-links-all/",
	"/components/frames/site/instructor/icon-links-long-address/",
	"/components/frames/ui/table-rubric/levels/",
	"/components/frames/ui/table-rubric/milestones/",
];

/** Frames the reflow check covers on every run, even when a pull request does not affect them. */
export const REFLOW_FRAMES = [...NARROW_FRAMES, "/components/frames/site/schedule-overview/sticky-row/"];

/** The smallest operable target, in CSS px (WCAG 2.5.5 AAA). */
export const TARGET_MIN = 44;

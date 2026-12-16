/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

export interface NavItem {
	to: string;
	label: string;
	/** Plugin that provides the page; its entries are hidden, not greyed out, while the plugin is off. */
	plugin?: string;
}

export interface NavGroup {
	label: string;
	items: NavItem[];
	/** Shown before the workspace has a course. */
	alwaysShown?: boolean;
}

/** Side-menu groups, in the wireframes' order. Settings is not here: it is the gear in the top bar. */
export const NAV: NavGroup[] = [
	{ label: "Home", alwaysShown: true, items: [{ to: "/", label: "Dashboard" }] },
	{
		label: "Planning",
		items: [
			{ to: "/calendar", label: "Calendar & plans" },
			{ to: "/materials", label: "Materials" },
			{ to: "/quizzes", label: "Quizzes & tests" },
			{ to: "/course-rules", label: "Course rules" },
		],
	},
	{
		label: "Students",
		items: [
			{ to: "/roster", label: "Roster", plugin: "grading" },
			{ to: "/attendance", label: "Attendance", plugin: "grading" },
			{ to: "/notes", label: "Notes & follow-ups", plugin: "grading" },
		],
	},
	{
		label: "Grading",
		items: [
			{ to: "/grading", label: "Grading queue", plugin: "grading" },
			{ to: "/gradebook", label: "Gradebook", plugin: "grading" },
			{ to: "/heatmap", label: "Class heatmap", plugin: "grading" },
			{ to: "/missing-work", label: "Missing work", plugin: "grading" },
			{ to: "/lms-export", label: "LMS export", plugin: "grading" },
		],
	},
	{ label: "Workspace", alwaysShown: true, items: [{ to: "/workflows", label: "Courses & workflows" }] },
];

/** Groups and items to show, given whether a course exists and which plugins are on. */
export function visibleNav(hasCourse: boolean, plugins: ReadonlySet<string>): NavGroup[] {
	return NAV.filter((group) => hasCourse || group.alwaysShown)
		.map((group) => ({ ...group, items: group.items.filter((item) => !item.plugin || plugins.has(item.plugin)) }))
		.filter((group) => group.items.length > 0);
}

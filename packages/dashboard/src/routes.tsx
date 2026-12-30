/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { RouteObject } from "react-router";

import { GradebookPage } from "./pages/gradebook/GradebookPage.js";
import { HomePage } from "./pages/home/HomePage.js";
import { NotBuiltYet } from "./pages/NotBuiltYet.js";
import { PluginPage } from "./pages/plugin/PluginPage.js";
import { SettingsPage } from "./pages/settings/SettingsPage.js";
import { WelcomePage } from "./pages/welcome/WelcomePage.js";
import { NAV } from "./shell/nav.js";
import { AppLayout } from "./shell/AppLayout.js";

/** Menu pages with a route of their own below. */
const BUILT = ["/", "/gradebook"];

/** Menu pages that later branches build. */
const placeholders: RouteObject[] = NAV.flatMap((group) => group.items)
	.filter((item) => !BUILT.includes(item.to))
	.map((item) => ({ path: item.to.slice(1), element: <NotBuiltYet title={item.label} /> }));

/** Guided pages Welcome links to, built by plan branch 12. */
const workflows: RouteObject[] = [
	{ path: "setup/details", element: <NotBuiltYet title="Add your details" /> },
	{ path: "setup/institution", element: <NotBuiltYet title="Add an institution" /> },
	{ path: "setup/course", element: <NotBuiltYet title="Add a course" /> },
	{ path: "workflows/adopt", element: <NotBuiltYet title="Adopt a course" /> },
	{ path: "workflows/restore", element: <NotBuiltYet title="Restore a backup" /> },
	{ path: "workflows/move-workspace", element: <NotBuiltYet title="Move the workspace folder" /> },
];

export const routes: RouteObject[] = [
	{
		// First-run and guided pages: top bar and one centred column, no side menu.
		element: <AppLayout variant="focus" />,
		children: [{ path: "welcome", element: <WelcomePage /> }, ...workflows],
	},
	{
		element: <AppLayout variant="full" />,
		children: [
			{ index: true, element: <HomePage /> },
			{ path: "gradebook", element: <GradebookPage /> },
			{ path: "settings", element: <SettingsPage /> },
			{ path: "plugins/*", element: <PluginPage /> },
			...placeholders,
			{ path: "help", element: <NotBuiltYet title="Help" /> },
			{ path: "*", element: <NotBuiltYet title="Page not found" /> },
		],
	},
];

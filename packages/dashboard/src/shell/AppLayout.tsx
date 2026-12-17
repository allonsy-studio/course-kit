/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { Outlet } from "react-router";

import { useCourses } from "../api/queries.js";
import { RouteFocus } from "./RouteFocus.js";
import { SideNav } from "./SideNav.js";
import { TopBar } from "./TopBar.js";
import "./shell.css";

/** Plugins whose menu entries show. Replaced by the enable list from the plugin API (plan branch 8). */
const ENABLED_PLUGINS: ReadonlySet<string> = new Set(["grading"]);

export interface AppLayoutProps {
	/**
	 * `full`: top bar with course switcher, side menu and main area. `focus`: top bar only and one centred column, for
	 * first-run and guided pages.
	 */
	variant?: "full" | "focus";
}

/** The fixed app frame: skip link, top bar, optional side menu, and one main landmark for the routed page. */
export function AppLayout({ variant = "full" }: AppLayoutProps) {
	const courses = useCourses();
	const list = courses.data ?? [];
	return (
		<div className={`ck-app ck-app--${variant}`}>
			<a href="#main" className="ck-skip-link">
				Skip to main content
			</a>
			<TopBar courses={variant === "full" ? list : undefined} />
			<div className="ck-app__body">
				{variant === "full" && <SideNav hasCourse={list.length > 0} plugins={ENABLED_PLUGINS} />}
				<main id="main" className="ck-main" tabIndex={-1}>
					<Outlet />
				</main>
			</div>
			<RouteFocus />
		</div>
	);
}

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { Outlet } from "react-router";

import type { ActivePlugins } from "../api/client.js";
import { useCourses, usePlugins } from "../api/queries.js";
import { RouteFocus } from "./RouteFocus.js";
import { SideNav } from "./SideNav.js";
import { SignedOut } from "./SignedOut.js";
import { TopBar } from "./TopBar.js";
import "./shell.css";

const NO_PLUGINS: ActivePlugins = { on: [], pages: [] };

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
	const plugins = usePlugins();
	const list = courses.data ?? [];
	return (
		<div className={`ck-app ck-app--${variant}`}>
			<a href="#main" className="ck-skip-link">
				Skip to main content
			</a>
			<TopBar courses={variant === "full" ? list : undefined} />
			<SignedOut />
			<div className="ck-app__body">
				{variant === "full" && <SideNav hasCourse={list.length > 0} plugins={plugins.data ?? NO_PLUGINS} />}
				<main id="main" className="ck-main" tabIndex={-1}>
					<Outlet />
				</main>
			</div>
			<RouteFocus />
		</div>
	);
}

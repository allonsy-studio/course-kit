/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { NavLink } from "react-router";

import type { ActivePlugins } from "../api/client.js";
import { visibleNav } from "./nav.js";

export interface SideNavProps {
	hasCourse: boolean;
	plugins: ActivePlugins;
}

/** Grouped side menu. The current page gets `aria-current="page"`, a white row, a teal edge bar and bold text. */
export function SideNav({ hasCourse, plugins }: SideNavProps) {
	return (
		<nav className="ck-side-nav" aria-label="Main">
			{visibleNav(hasCourse, plugins).map((group, i) => (
				<div key={group.label} className="ck-side-nav__group">
					<p className="ck-side-nav__heading" id={`nav-group-${i}`}>
						{group.label}
					</p>
					<ul aria-labelledby={`nav-group-${i}`}>
						{group.items.map((item) => (
							<li key={item.to}>
								<NavLink to={item.to} end={item.to === "/"} className="ck-side-nav__link">
									{item.label}
								</NavLink>
							</li>
						))}
					</ul>
				</div>
			))}
		</nav>
	);
}

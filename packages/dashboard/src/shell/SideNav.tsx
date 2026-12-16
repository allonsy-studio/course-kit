/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { NavLink } from "react-router";

import { visibleNav } from "./nav.js";

export interface SideNavProps {
	hasCourse: boolean;
	plugins: ReadonlySet<string>;
}

/** Grouped side menu. The current page gets `aria-current="page"`, a white row, a teal edge bar and bold text. */
export function SideNav({ hasCourse, plugins }: SideNavProps) {
	return (
		<nav className="ck-side-nav" aria-label="Main">
			{visibleNav(hasCourse, plugins).map((group) => (
				<div key={group.label} className="ck-side-nav__group">
					<p className="ck-side-nav__heading" id={`nav-${group.label.toLowerCase()}`}>
						{group.label}
					</p>
					<ul aria-labelledby={`nav-${group.label.toLowerCase()}`}>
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

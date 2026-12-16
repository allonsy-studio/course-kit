/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { Link } from "react-router";

import type { CourseSummary } from "../api/client.js";
import { CourseSwitcher } from "./CourseSwitcher.js";
import { IconLink } from "./IconLink.js";
import { SaveStatus } from "./SaveStatus.js";

export interface TopBarProps {
	/** Courses for the switcher; leave out on pages that are not about a course. */
	courses?: CourseSummary[];
}

/** App name, course switcher, save status, then the Settings gear and Help at the right. */
export function TopBar({ courses }: TopBarProps) {
	return (
		<header className="ck-top-bar">
			<Link to="/" className="ck-top-bar__name">
				course-kit
			</Link>
			{courses && courses.length > 0 && <CourseSwitcher courses={courses} />}
			<span className="ck-top-bar__spacer" />
			<SaveStatus />
			<IconLink to="/settings" icon="gear" label="Settings" />
			<IconLink to="/help" icon="help" label="Help" size={26} />
		</header>
	);
}

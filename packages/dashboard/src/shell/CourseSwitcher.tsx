/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useId } from "react";

import type { CourseSummary } from "../api/client.js";
import { useCourseScope } from "./CourseContext.js";

/** Top-bar course switcher with short names. Its "Course" label is for screen readers only. */
export function CourseSwitcher({ courses }: { courses: CourseSummary[] }) {
	const id = useId();
	const { scope, setScope } = useCourseScope();
	return (
		<div className="ck-course-switcher">
			<label htmlFor={id} className="ck-visually-hidden">
				Course
			</label>
			<select id={id} className="ck-select" value={scope} onChange={(event) => setScope(event.target.value)}>
				<option value="all">All courses</option>
				{courses.map((course) => (
					<option key={course.id} value={course.id}>
						{course.shortName}
					</option>
				))}
			</select>
		</div>
	);
}

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { Link } from "react-router";

import { useApi } from "../../api/client.js";
import { useCourses } from "../../api/queries.js";
import { useCourseScope } from "../../shell/CourseContext.js";
import { PageHeading } from "../../shell/PageHeading.js";
import { NotBuiltYet } from "../NotBuiltYet.js";
import { CourseGradebook } from "./CourseGradebook.js";
import "./gradebook.css";

/** Running grades per course, filtered by the top bar's course switcher. */
export function GradebookPage() {
	const api = useApi();
	const { scope } = useCourseScope();
	const courses = useCourses();
	if (!api.getGradebook) return <NotBuiltYet title="Gradebook" />;
	const shown = courses.data?.filter(({ id }) => scope === "all" || id === scope);
	return (
		<>
			<PageHeading title="Gradebook" lede="Running grade from the weights and scale in force. Missing and ungraded work is left out." />
			{shown?.map((course) => <CourseGradebook key={course.id} course={course} />)}
			{courses.data?.length === 0 && (
				<p>
					Grades are kept per course. <Link to="/setup/course">Add a course</Link> to start a gradebook.
				</p>
			)}
		</>
	);
}

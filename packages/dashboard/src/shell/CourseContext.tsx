/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

/** `"all"` or one course's ID. Multi-course pages default to all courses; picking one filters the page to it. */
export type CourseScope = "all" | string;

interface CourseScopeValue {
	scope: CourseScope;
	setScope: (scope: CourseScope) => void;
}

const CourseScopeContext = createContext<CourseScopeValue>({ scope: "all", setScope: () => {} });

export function CourseScopeProvider({ children, initial = "all" }: { children: ReactNode; initial?: CourseScope }) {
	const [scope, setScope] = useState<CourseScope>(initial);
	const value = useMemo(() => ({ scope, setScope }), [scope]);
	return <CourseScopeContext.Provider value={value}>{children}</CourseScopeContext.Provider>;
}

export function useCourseScope(): CourseScopeValue {
	return useContext(CourseScopeContext);
}

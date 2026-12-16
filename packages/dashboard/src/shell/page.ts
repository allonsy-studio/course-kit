/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useEffect } from "react";

/** Sets the document title to "<page> · course-kit" (WCAG 2.4.2). */
export function usePageTitle(title: string): void {
	useEffect(() => {
		document.title = `${title} · course-kit`;
	}, [title]);
}

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useEffect, useRef } from "react";
import { useLocation } from "react-router";

/**
 * After client-side navigation, moves focus to the new page's h1 so screen readers announce it and keyboard users start
 * at the top. The first load keeps the browser's own focus.
 */
export function RouteFocus() {
	const { pathname } = useLocation();
	const first = useRef(true);
	useEffect(() => {
		if (first.current) {
			first.current = false;
			return;
		}
		const heading = document.querySelector<HTMLElement>("main h1");
		if (heading) {
			heading.tabIndex = -1;
			heading.focus();
		}
	}, [pathname]);
	return null;
}

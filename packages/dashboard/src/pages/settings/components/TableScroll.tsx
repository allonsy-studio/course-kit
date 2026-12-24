/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Scrolls a wide table inside its own box. It joins the tab order only while it overflows. */
export function TableScroll({ label, children }: { label: string; children: ReactNode }) {
	const ref = useRef<HTMLDivElement>(null);
	const [overflows, setOverflows] = useState(false);
	useEffect(() => {
		const box = ref.current;
		if (!box || typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(() => setOverflows(box.scrollWidth > box.clientWidth));
		observer.observe(box);
		if (box.firstElementChild) observer.observe(box.firstElementChild);
		return () => observer.disconnect();
	}, []);
	return (
		<div ref={ref} className="ck-table-scroll" {...(overflows && { role: "group", "aria-label": `${label}, scrolls sideways`, tabIndex: 0 })}>
			{children}
		</div>
	);
}

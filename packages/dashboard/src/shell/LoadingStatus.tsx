/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useEffect, useState } from "react";

/** Loading text appears only after this many milliseconds, so fast loads don't flash it. */
export const LOADING_TEXT_DELAY = 2000;

/** Polite loading message. Keep it outside any `aria-busy` area, which can hold announcements back. */
export function LoadingStatus({ text }: { text: string }) {
	const [show, setShow] = useState(false);
	useEffect(() => {
		const timer = setTimeout(() => setShow(true), LOADING_TEXT_DELAY);
		return () => clearTimeout(timer);
	}, []);
	return (
		<p role="status" className="ck-muted ck-loading-status">
			{show ? text : ""}
		</p>
	);
}

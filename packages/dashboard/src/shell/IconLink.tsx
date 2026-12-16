/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useEffect, useState, type KeyboardEvent } from "react";
import { NavLink } from "react-router";

import { Icon, type IconName } from "./icons.js";

export interface IconLinkProps {
	to: string;
	icon: IconName;
	/** Accessible name, also shown as the tooltip. */
	label: string;
	size?: number;
}

/**
 * A 44px borderless icon link with a tooltip on hover and keyboard focus. Escape hides the tooltip (WCAG 1.4.13). Sets
 * `aria-current="page"` while on its route.
 */
export function IconLink({ to, icon, label, size = 24 }: IconLinkProps) {
	const [dismissed, setDismissed] = useState(false);
	useEffect(() => {
		if (!dismissed) return;
		const reset = () => setDismissed(false);
		window.addEventListener("pointermove", reset, { once: true });
		return () => window.removeEventListener("pointermove", reset);
	}, [dismissed]);
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key === "Escape") setDismissed(true);
	};
	return (
		<span className="ck-icon-link" data-tooltip-dismissed={dismissed || undefined}>
			<NavLink to={to} aria-label={label} className="ck-icon-link__target" onKeyDown={onKeyDown} onBlur={() => setDismissed(false)}>
				<Icon name={icon} size={size} />
			</NavLink>
			<span className="ck-icon-link__tooltip" aria-hidden="true">
				{label}
			</span>
		</span>
	);
}

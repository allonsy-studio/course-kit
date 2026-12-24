/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useEffect, useState } from "react";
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
	const [hovered, setHovered] = useState(false);
	// Hover alone gives the link no key events, so Escape is heard on the window.
	useEffect(() => {
		if (!hovered) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") setDismissed(true);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [hovered]);
	const onLeave = () => {
		setHovered(false);
		setDismissed(false);
	};
	return (
		<span className="ck-icon-link" data-tooltip-dismissed={dismissed || undefined} onPointerEnter={() => setHovered(true)} onPointerLeave={onLeave}>
			<NavLink to={to} aria-label={label} className="ck-icon-link__target" onKeyDown={(event) => event.key === "Escape" && setDismissed(true)} onBlur={() => setDismissed(false)}>
				<Icon name={icon} size={size} />
			</NavLink>
			<span className="ck-icon-link__tooltip" aria-hidden="true">
				{label}
			</span>
		</span>
	);
}

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { Icon } from "./Icon.js";
import type { EditableLevel, ScopeCrumb } from "../model/types.js";

interface ScopeBreadcrumbsProps {
	crumbs: ScopeCrumb[];
	current: EditableLevel;
	/** Builds the link for a level. */
	hrefFor: (level: EditableLevel) => string;
}

/** Settings level as breadcrumbs: each level inherits from the one on its left. */
export function ScopeBreadcrumbs({ crumbs, current, hrefFor }: ScopeBreadcrumbsProps) {
	const currentRef = useRef<HTMLSpanElement>(null);
	const shown = useRef(current);
	// The link just followed becomes plain text, so focus moves to it.
	useEffect(() => {
		if (shown.current === current) return;
		shown.current = current;
		currentRef.current?.focus();
	}, [current]);
	return (
		<div className="ck-scope">
			<div className="ck-scope__row">
				<span className="ck-hint">
					Showing values for
				</span>
				<nav aria-label="Settings level">
					<ol>
						{crumbs.map((crumb, i) => (
							<li key={crumb.level}>
								{i > 0 && <Icon name="chevronRight" size={16} />}
								{crumb.level === current ? (
									<span ref={currentRef} tabIndex={-1} aria-current="location" className="ck-scope__current">
										{crumb.name}
									</span>
								) : (
									<Link to={hrefFor(crumb.level)}>{crumb.name}</Link>
								)}
							</li>
						))}
					</ol>
				</nav>
			</div>
			<p className="ck-hint">Each level inherits from the one on its left and can override it. “From” on each row says which level set the value.</p>
		</div>
	);
}

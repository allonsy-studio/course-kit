/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { Link } from "react-router";

import type { SetupStep } from "../../api/client.js";
import { Icon } from "../../shell/icons.js";
import { cardAction, STEP_COPY, stepState } from "./model.js";

export interface SetupCardProps {
	step: SetupStep;
	/** The next sensible step: teal border and the screen's one primary button. */
	isNext: boolean;
}

/** One starting point. Done cards recede to the panel surface (never opacity) and keep Edit. */
export function SetupCard({ step, isNext }: SetupCardProps) {
	const copy = STEP_COPY[step.key];
	const state = stepState(step);
	const action = cardAction(step);
	const headingId = `setup-${step.key}`;
	return (
		<li className={`ck-setup-card ck-setup-card--${state}${isNext ? " ck-setup-card--next" : ""}`} aria-labelledby={headingId}>
			<h2 id={headingId} className="ck-setup-card__title">
				{copy.title}
			</h2>
			<p className="ck-setup-card__status ck-muted">
				{state === "done" && <Icon name="check" />} {action.status}
			</p>
			<p className="ck-setup-card__summary">{copy.summary}</p>
			<div className="ck-setup-card__action">
				<Link to={copy.to} className={`ck-button${isNext ? " ck-button--primary" : ""}`} aria-label={action.label}>
					{action.verb}
				</Link>
			</div>
		</li>
	);
}

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { SetupStep } from "../../api/client.js";
import { percentFilled, progressText } from "./model.js";

/** Segmented progress bar: one segment over each card, filled as that card's form fills. */
export function SetupProgress({ steps }: { steps: SetupStep[] }) {
	const { done, summary, valueText } = progressText(steps);
	return (
		<>
			<div className="ck-setup-progress" role="progressbar" aria-label="Setup progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done} aria-valuetext={valueText}>
				{steps.map((step) => (
					<span key={step.key} className="ck-setup-progress__segment">
						<span className="ck-setup-progress__fill" style={{ width: `${percentFilled(step)}%` }} />
					</span>
				))}
			</div>
			{/* Read through aria-valuetext above, so hidden here to avoid hearing it twice. */}
			<p className="ck-setup-progress__text ck-muted" aria-hidden="true">
				{summary}
			</p>
		</>
	);
}

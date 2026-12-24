/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { SetupStep, SetupStepKey } from "../../api/client.js";

export type StepState = "done" | "doing" | "todo";

export interface StepCopy {
	/** Card heading. */
	title: string;
	/** What the form asks for. */
	summary: string;
	/** Used in the action's accessible name: "Continue adding an institution". */
	object: string;
	/** Short name for the progress text: "Institution 2 of 5 fields". */
	short: string;
	/** The form's route. */
	to: string;
}

export const STEP_COPY: Record<SetupStepKey, StepCopy> = {
	details: { title: "Add your details", summary: "Name, contact, office hours", object: "your details", short: "Your details", to: "/setup/details" },
	institution: { title: "Add an institution", summary: "Time zone, learning management system (LMS), terms, scale, policies", object: "an institution", short: "Institution", to: "/setup/institution" },
	course: { title: "Add a course", summary: "Title, term, meeting times, repo", object: "a course", short: "Course", to: "/setup/course" },
};

/** Done once every required field has a value; doing once any has. */
export function stepState({ filled, total }: SetupStep): StepState {
	if (filled >= total) return "done";
	return filled > 0 ? "doing" : "todo";
}

/** The one sensible next step: the first form in progress, else the first not started. */
export function nextStep(steps: SetupStep[]): SetupStepKey | undefined {
	return (steps.find((s) => stepState(s) === "doing") ?? steps.find((s) => stepState(s) === "todo"))?.key;
}

export function isSetupDone(steps: SetupStep[]): boolean {
	return steps.every((s) => stepState(s) === "done");
}

/** Share of a form filled, 0 to 100, for its progress segment. */
export function percentFilled({ filled, total }: SetupStep): number {
	return total > 0 ? Math.min(100, Math.round((100 * filled) / total)) : 100;
}

/** "1 of 3 done." for sight, plus the forms in progress for `aria-valuetext`. */
export function progressText(steps: SetupStep[]): { done: number; summary: string; valueText: string } {
	const done = steps.filter((s) => stepState(s) === "done").length;
	const summary = `${done} of ${steps.length} done.`;
	const partial = steps.filter((s) => stepState(s) === "doing").map((s) => `${STEP_COPY[s.key].short} ${s.filled} of ${s.total} fields.`);
	return { done, summary, valueText: [summary, ...partial].join(" ") };
}

/** Status line, button word and accessible name for one card. */
export function cardAction(step: SetupStep): { status: string; verb: string; label: string } {
	const { object } = STEP_COPY[step.key];
	switch (stepState(step)) {
		case "done":
			return { status: "Done", verb: "Edit", label: `Edit ${object}` };
		case "doing":
			return { status: `In progress · ${step.filled} of ${step.total} fields`, verb: "Continue", label: `Continue adding ${object}` };
		default:
			return { status: "Not started", verb: "Start", label: `Start adding ${object}` };
	}
}

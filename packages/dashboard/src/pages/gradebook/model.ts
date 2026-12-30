/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Gradebook, GradeBand, GradebookCategory, GradebookStudent } from "../../api/client.js";

/** Percent per category ID; null or missing is ungraded. */
export type Percents = Record<string, number | null>;

/** What-if scores, by student then category. They live in the page and are never sent anywhere. */
export type WhatIf = Record<string, Percents>;

export interface Grade {
	/** Null until something is graded. */
	percent: number | null;
	letter: string | null;
	atRisk: boolean;
}

/** A student's row: scores as shown, and the grade they give. */
export interface GradeRow {
	student: GradebookStudent;
	percents: Percents;
	grade: Grade;
	/** The grade from confirmed scores alone. */
	recorded: Grade;
}

/** Highest what-if score, with room for bonus points. */
export const MAX_PERCENT = 200;

/** Two decimals, as the gradebook query rounds. */
const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export const formatPercent = (value: number) => `${round(value)}%`;

/** Weighted average of the graded categories only, so ungraded work neither helps nor hurts. */
export function runningPercent(categories: GradebookCategory[], percents: Percents): number | null {
	let points = 0;
	let weight = 0;
	for (const { id, percent } of categories) {
		const score = percents[id];
		if (score == null) continue;
		points += score * percent;
		weight += percent;
	}
	return weight > 0 ? round(points / weight) : null;
}

/** The band with the highest minimum the percentage reaches. */
export function letterFor(bands: GradeBand[], percent: number): string | null {
	const reached = bands.filter((band) => percent >= band.minPercent);
	return reached.sort((a, b) => b.minPercent - a.minPercent)[0]?.letter ?? null;
}

export function gradeFor({ categories, bands, atRiskBelow }: Gradebook, percents: Percents): Grade {
	const percent = runningPercent(categories, percents);
	return percent === null ? { percent, letter: null, atRisk: false } : { percent, letter: letterFor(bands, percent), atRisk: percent < atRiskBelow };
}

export function gradeRows(book: Gradebook, whatIf: WhatIf = {}): GradeRow[] {
	return book.students.map((student) => {
		const percents = { ...student.percents, ...whatIf[student.id] };
		return { student, percents, grade: gradeFor(book, percents), recorded: gradeFor(book, student.percents) };
	});
}

/** Adds one what-if score. Going back to the confirmed score drops the change. */
export function setWhatIf(whatIf: WhatIf, student: GradebookStudent, category: string, value: number | null): WhatIf {
	const scores = { ...whatIf[student.id], [category]: value };
	if (value === (student.percents[category] ?? null)) delete scores[category];
	return { ...whatIf, [student.id]: scores };
}

/** Reads a typed score. Blank means ungraded. */
export function parsePercent(text: string): { value: number | null } | { error: string } {
	const typed = text.trim().replace(/\s*%$/, "");
	if (typed === "") return { value: null };
	const value = /^(\d+\.?\d*|\.\d+)$/.test(typed) ? Number(typed) : NaN;
	return value <= MAX_PERCENT ? { value: round(value) } : { error: `Use 0 to ${MAX_PERCENT}, or blank for ungraded.` };
}

export const totalWeight = (categories: GradebookCategory[]) => round(categories.reduce((sum, { percent }) => sum + percent, 0));

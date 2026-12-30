/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Gradebook, GradeBand } from "../../api/client.js";

const BANDS: GradeBand[] = [
	{ letter: "A", minPercent: 93 },
	{ letter: "A−", minPercent: 90 },
	{ letter: "B+", minPercent: 87 },
	{ letter: "B", minPercent: 83 },
	{ letter: "B−", minPercent: 80 },
	{ letter: "C+", minPercent: 77 },
	{ letter: "C", minPercent: 73 },
	{ letter: "C−", minPercent: 70 },
	{ letter: "D", minPercent: 60 },
	{ letter: "F", minPercent: 0 },
];

/** Made-up grades: CS 210 is mid-term, CS 115 has nothing graded, and ART 250's weights do not total 100. */
export const SAMPLE_GRADEBOOKS: Record<string, Gradebook> = {
	"cs-210": {
		categories: [
			{ id: "labs", name: "Labs", percent: 20 },
			{ id: "projects", name: "Projects", percent: 40 },
			{ id: "quizzes", name: "Quizzes", percent: 15 },
			{ id: "exams", name: "Exams", percent: 25 },
		],
		bands: BANDS,
		atRiskBelow: 70,
		students: [
			{ id: "e-chen", name: "Avery Chen", percents: { labs: 92, projects: 88, quizzes: 80 } },
			{ id: "e-diaz", name: "Casey Diaz", percents: { labs: 64, projects: 58, quizzes: 71 } },
			{ id: "e-haddad", name: "Noor Haddad", percents: { labs: 85, projects: 78.5, quizzes: 90 } },
			{ id: "e-morgan", name: "Riley Morgan", percents: { labs: 100, projects: 95, quizzes: 90 } },
			{ id: "e-okafor", name: "Sam Okafor", percents: { labs: 45, projects: 62, quizzes: 55 } },
			{ id: "e-patel", name: "Jordan Patel", percents: { labs: 70, quizzes: 65 } },
			{ id: "e-reyes", name: "Quinn Reyes", percents: {} },
		],
	},
	"cs-115": {
		categories: [
			{ id: "homework", name: "Homework", percent: 60 },
			{ id: "final", name: "Final exam", percent: 40 },
		],
		bands: BANDS,
		atRiskBelow: 70,
		students: [
			{ id: "e-kim", name: "Devon Kim", percents: {} },
			{ id: "e-lopez", name: "Jamie Lopez", percents: {} },
		],
	},
	"art-250": {
		categories: [
			{ id: "studio", name: "Studio work", percent: 45 },
			{ id: "critiques", name: "Critiques", percent: 20 },
			{ id: "portfolio", name: "Portfolio", percent: 30 },
		],
		bands: BANDS,
		atRiskBelow: 70,
		students: [
			{ id: "e-novak", name: "Robin Novak", percents: { studio: 106, critiques: 91 } },
			{ id: "e-silva", name: "Drew Silva", percents: { studio: 82, critiques: 76 } },
		],
	},
};

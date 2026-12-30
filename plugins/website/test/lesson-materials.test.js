/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { expect, test } from "vitest";

import { lessonDecks, lessonMaterials } from "../lib/lesson-materials.js";

const lesson = { week: 3, day: 2, date: "2026-09-10", readings: [{ title: "Ch 1", href: "/r/1" }], resources: [], meetingReadings: [], due: [] };
const base = {
	lesson,
	lessons: [lesson],
	collections: { deck: [{ url: "/slides/week-3-day-2/", data: { week: 3, day: 2, title: "Who's listening" } }], assignment: [] },
};

test("lessonDecks finds the decks for the page's meeting", () => {
	expect(lessonDecks(base).map((deck) => deck.title)).toStrictEqual(["Who's listening"]);
	expect(lessonDecks({ lesson, collections: {} })).toStrictEqual([]);
});

test("lessonMaterials lists only the sections that have something, in order", () => {
	const titles = lessonMaterials(base).map((section) => section.title);
	expect(titles).toStrictEqual(["Slides for this meeting", "Assigned before this week", "Posted for the class"]);
});

test("a deck links to its speaker notes, and resources say so when there are none", () => {
	const [slides, , resources] = lessonMaterials(base);
	expect(slides.items[0]).toStrictEqual({
		title: "Who's listening",
		href: "/slides/week-3-day-2/",
		extra: { text: "speaker notes", href: "/lessons/week-3/day-2/notes/", after: "(printable)" },
	});
	expect(resources.items).toStrictEqual([]);
	expect(resources.empty).toBe("Nothing posted for this week yet.");
});

test("deadlines, per-meeting readings, exercises and demos carry a due note", () => {
	const detailed = {
		...base,
		lesson: {
			...lesson,
			readings: [],
			meetingReadings: [{ title: "MDN", href: "/m", check: "3 questions", due: "2026-09-10", dueTime: "11:59 pm" }],
			due: [{ title: "M1", href: "/p", due: "2026-09-10" }, { title: "No date" }],
		},
		lessonDemos: [{ slug: "grid", title: "Grid", description: "One declaration" }],
		collections: { deck: [], assignment: [{ url: "/assignment/css/", data: { title: "CSS", due: "2026-09-10" } }] },
	};
	detailed.lessons = [detailed.lesson];
	const byTitle = Object.fromEntries(lessonMaterials(detailed).map((section) => [section.title, section.items]));
	expect(byTitle["Demos from this meeting"]).toStrictEqual([{ title: "Grid", href: "/demo/grid/", note: "One declaration" }]);
	expect(byTitle["Exercises due"][0].note).toBe("Thu, Sep 10");
	expect(byTitle["Reading for this meeting"][0].note).toBe("3 questions, due Thu, Sep 10, 11:59PM");
	expect(byTitle["Deadlines to announce"].map((item) => item.note)).toStrictEqual(["due Thu, Sep 10", ""]);
	expect(!("Assigned before this week" in byTitle)).toBeTruthy();
});

test("lessonDemos that is not a list is no demos: Eleventy passes a computed key as \"\" while it scans dependencies", () => {
	const lesson = { week: 1, day: 1, date: "2026-09-01", display: "Tue, Sep 1" };
	for (const lessonDemos of ["", undefined, null, {}, "grid"]) {
		const sections = lessonMaterials({ lesson, lessons: [lesson], lessonDemos, collections: { deck: [], assignment: [] } });
		expect(!sections.some((section) => section.title === "Demos from this meeting"), `lessonDemos ${JSON.stringify(lessonDemos)}`).toBeTruthy();
	}
});

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { describe, expect, it } from "vitest";
import { createOffering, defaultLms, indexWorkspace, isChoosable, settingsLayers, takeInForce, todayIn, workspaceIds, workspaceSettings } from "../../lib/workspace/model.js";
import { COURSE, INSTITUTION, TERM, sample } from "./helpers.js";

const lecture = { label: "Lecture", days: /** @type {import("../../lib/workspace/types.js").Weekday[]} */ (["mon", "wed"]), startTime: "10:00", endTime: "10:50", building: "Harris Hall", room: "110" };

describe("loading the sample workspace", () => {
	it("reads every file without problems", async () => {
		const workspace = await sample();
		expect(workspace.issues).toEqual([]);
		expect(workspace.institutions.map((i) => i.id)).toEqual([INSTITUTION]);
		expect(workspace.courses.map((c) => c.data.id)).toEqual([COURSE]);
		expect(workspace.courses[0].offerings).toHaveLength(1);
		expect(workspace.machine).toEqual({});
	});

	it("indexes records by ID", async () => {
		const index = indexWorkspace(await sample());
		expect(index.terms.get(TERM)?.institution.id).toBe(INSTITUTION);
		expect(index.courses.get(COURSE)?.data.code).toBe("CS 210");
		expect(index.offerings.size).toBe(1);
	});
});

describe("settings cascade over the workspace", () => {
	it("applies pack, your college changes, workspace and course, in that order", async () => {
		const workspace = await sample();
		expect(settingsLayers(workspace, { courseId: COURSE }).map((l) => l.name)).toEqual(["Example College pack 3.0.0", "Example College: your changes", "Workspace", "CS 210"]);
		const course = workspaceSettings(workspace, { courseId: COURSE });
		expect(course.extensionLimit).toMatchObject({ value: 3, level: "course" });
		expect(course.showTimeEstimates).toMatchObject({ value: true, level: "instructor" });
		expect(course.gradeScale).toMatchObject({ level: "institution", lockedBy: "Example College pack 3.0.0" });
		expect(workspaceSettings(workspace, { institutionId: INSTITUTION }).extensionLimit).toMatchObject({ value: 2, source: "Example College: your changes" });
		expect(workspaceSettings(workspace).extensionLimit).toMatchObject({ value: 2, level: "kit" });
	});

	it("keeps a pack lock over a course that tries to change the grade scale", async () => {
		const workspace = await sample();
		workspace.courses[0].data.settings = { gradeScale: { bands: [{ letter: "P", minPercent: 50 }] } };
		expect(workspaceSettings(workspace, { courseId: COURSE }).gradeScale).toMatchObject({ value: { name: "Example College scale" }, ignored: ["CS 210"] });
	});

	it("reads an offering's settings from its in-force copy, so later changes do not rewrite it", async () => {
		const workspace = await sample();
		const offering = workspace.courses[0].offerings[0].data;
		workspace.courses[0].data.settings = { extensionLimit: 9 };
		workspace.institutions[0].lockedSettings = [];
		offering.settings = { extensionLimit: 4, gradeScale: { bands: [{ letter: "P", minPercent: 50 }] } };
		const resolved = workspaceSettings(workspace, { offeringId: offering.id });
		expect(resolved.extensionLimit).toMatchObject({ value: 4, level: "offering" });
		expect(resolved.gradeScale).toMatchObject({ value: { name: "Example College scale" }, lockedBy: "Institution (in force 2026-12-20)" });
	});

	it("follows live values for an offering with no in-force copy", async () => {
		const workspace = await sample();
		const offering = workspace.courses[0].offerings[0].data;
		delete offering.inForce;
		workspace.courses[0].data.settings = { extensionLimit: 9 };
		expect(workspaceSettings(workspace, { offeringId: offering.id }).extensionLimit.value).toBe(9);
	});

	it("reads machine-local settings from settings.local.json only", async () => {
		const workspace = await sample();
		workspace.settings.privateDataFolder = "/committed";
		expect(workspaceSettings(workspace).privateDataFolder.value).toBe("~/instructor-private");
		workspace.machine.privateDataFolder = "/Users/me/private";
		expect(workspaceSettings(workspace).privateDataFolder).toMatchObject({ value: "/Users/me/private", level: "machine" });
	});

	it("names a missing course or offering", async () => {
		const workspace = await sample();
		expect(() => settingsLayers(workspace, { courseId: "nope" })).toThrow(/No course "nope"/);
		expect(() => settingsLayers(workspace, { offeringId: "nope" })).toThrow(/No offering "nope"/);
	});
});

describe("createOffering", () => {
	it("gives the offering permanent IDs, the default LMS, class meetings and its own copy of what applies", async () => {
		const workspace = await sample();
		const offering = createOffering(workspace, { courseId: COURSE, termId: TERM, section: "02", meetingTimes: [lecture], today: "2027-01-20" });
		expect(offering.id).toMatch(/^cs-210-spring-2027-02-[0-9a-z]{6}$/);
		expect(offering).toMatchObject({ courseId: COURSE, termId: TERM, lmsId: "example-canvas", status: "current" });
		expect(offering.meetingTimes?.[0]).toMatchObject({ label: "Lecture", building: "Harris Hall" });
		expect(offering.meetings?.[0]).toMatchObject({ date: "2027-01-11", meetingTimeId: offering.meetingTimes?.[0].id });
		expect(offering.meetings?.some((m) => m.date === "2027-01-18")).toBe(false);
		expect(offering.inForce?.takenOn).toBe("2027-01-20");
		const ids = workspaceIds(workspace);
		for (const record of [offering, ...(offering.meetingTimes ?? []), ...(offering.meetings ?? [])]) expect(ids.has(record.id)).toBe(false);
	});

	it("is planned before the term starts and needs no meeting times", async () => {
		const offering = createOffering(await sample(), { courseId: COURSE, termId: TERM, section: "03", today: "2026-12-01" });
		expect(offering).toMatchObject({ status: "planned", meetingTimes: [], meetings: [] });
	});

	it("takes a chosen LMS, but not a deprecated or unknown one", async () => {
		const workspace = await sample();
		expect(() => createOffering(workspace, { courseId: COURSE, termId: TERM, section: "04", lmsId: "example-moodle", today: "2027-01-01" })).toThrow(/deprecated/);
		expect(() => createOffering(workspace, { courseId: COURSE, termId: TERM, section: "04", lmsId: "nope", today: "2027-01-01" })).toThrow(/no LMS "nope"/);
		workspace.institutions[0].lms?.push({ id: "example-d2l", name: "D2L" });
		expect(createOffering(workspace, { courseId: COURSE, termId: TERM, section: "04", lmsId: "example-d2l", today: "2027-01-01" }).lmsId).toBe("example-d2l");
	});

	it("names a missing course or term", async () => {
		const workspace = await sample();
		expect(() => createOffering(workspace, { courseId: "nope", termId: TERM, section: "1" })).toThrow(/No course/);
		expect(() => createOffering(workspace, { courseId: COURSE, termId: "nope", section: "1" })).toThrow(/No term/);
	});
});

describe("takeInForce", () => {
	it("copies settings with their source, locks, grade categories, both sets of policies and the term", async () => {
		const workspace = await sample();
		const inForce = takeInForce(workspace, workspace.courses[0].offerings[0].data, "2027-02-01");
		expect(inForce.settings.gradeScale).toMatchObject({ from: "institution", locked: true });
		expect(inForce.settings.extensionLimit).toEqual({ value: 3, from: "course" });
		expect(inForce.settings.privateDataFolder).toBeUndefined();
		expect(inForce.policies?.map((p) => `${p.from}:${p.id}`)).toEqual(["institution:academic-integrity", "course:late-work-r5h1ts"]);
		expect(inForce.gradeCategories?.map((c) => c.percent)).toEqual([60, 25, 15]);
		expect(inForce.term).toMatchObject({ name: "Spring 2027", startDate: "2027-01-11" });
		inForce.gradeCategories?.pop();
		expect(workspace.courses[0].data.gradeCategories).toHaveLength(3);
	});
});

describe("LMS choice", () => {
	const lms = (/** @type {object} */ extra) => ({ id: "a", name: "A", ...extra });

	it("allows a deprecated LMS until its deprecation date", () => {
		expect(isChoosable(lms({}), "2027-01-01")).toBe(true);
		expect(isChoosable(lms({ deprecated: true }), "2027-01-01")).toBe(false);
		expect(isChoosable(lms({ deprecated: true, deprecationDate: "2027-06-01" }), "2027-01-01")).toBe(true);
		expect(isChoosable(lms({ deprecated: true, deprecationDate: "2027-06-01" }), "2027-06-01")).toBe(false);
	});

	it("falls back to the only choosable LMS when the default is retired", () => {
		const institution = { id: "i", name: "I", timezone: "UTC", lms: [lms({ id: "old", isDefault: true, deprecated: true }), lms({ id: "new" })] };
		expect(defaultLms(institution, "2027-01-01")?.id).toBe("new");
		expect(defaultLms({ ...institution, lms: [] }, "2027-01-01")).toBeUndefined();
	});
});

describe("todayIn", () => {
	it("gives the date in the institution's time zone", () => {
		const now = new Date("2027-01-01T03:00:00Z");
		expect(todayIn("America/New_York", now)).toBe("2026-12-31");
		expect(todayIn("UTC", now)).toBe("2027-01-01");
	});
});

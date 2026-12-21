/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { describe, expect, it } from "vitest";
import { checkWorkspace } from "../../lib/workspace/check.js";
import { sample } from "./helpers.js";

const TODAY = "2026-12-20";

/** Messages from checking the sample after a change, as "file#pointer message". */
async function after(/** @type {(w: import("../../lib/workspace/types.js").Workspace) => void} */ change) {
	const workspace = await sample();
	change(workspace);
	return checkWorkspace(workspace, { today: TODAY }).map((i) => `${i.severity} ${i.file}#${i.path} ${i.message}`);
}

const offeringOf = (/** @type {import("../../lib/workspace/types.js").Workspace} */ w) => w.courses[0].offerings[0].data;

describe("checkWorkspace", () => {
	it("finds nothing wrong with the sample workspace", async () => {
		expect(await after(() => {})).toEqual([]);
	});

	it("catches an ID used twice anywhere in the workspace", async () => {
		const issues = await after((w) => {
			const offering = offeringOf(w);
			if (offering.meetings) offering.meetings[1].id = offering.meetings[0].id;
			w.courses[0].data.gradeCategories?.push({ id: "example-college", name: "Extra", percent: 0 });
		});
		expect(issues).toEqual([expect.stringMatching(/gradeCategories\/3\/id uses the ID "example-college", already used at institutions.json#\/institutions\/0\/id/), expect.stringMatching(/meetings\/1\/id uses the ID/)]);
	});

	it("catches links to records that do not exist", async () => {
		const issues = await after((w) => {
			const offering = offeringOf(w);
			offering.termId = "2030-fall";
			offering.courseId = "other-course";
			if (offering.meetings) offering.meetings[0].meetingTimeId = "nope";
			w.courses[0].data.institutionId = "nowhere";
			w.institutions[0].lms?.[0] && (w.institutions[0].lms[0].firstTermId = "1999-fall");
		});
		expect(issues).toEqual(
			expect.arrayContaining([
				expect.stringMatching(/lms\/0\/firstTermId names the term "1999-fall"/),
				expect.stringMatching(/course.json#\/institutionId names the institution "nowhere"/),
				expect.stringMatching(/#\/termId names the term "2030-fall"/),
				expect.stringMatching(/#\/courseId is "other-course", but this file is in the folder/),
				expect.stringMatching(/meetings\/0\/meetingTimeId names the meeting time "nope"/),
			]),
		);
	});

	it("catches an LMS that is unknown, deprecated or missing", async () => {
		expect(await after((w) => (offeringOf(w).lmsId = "nope"))).toEqual([expect.stringMatching(/error .*#\/lmsId names the LMS "nope", which Example College does not list/)]);
		expect(await after((w) => (offeringOf(w).lmsId = "example-moodle"))).toEqual([expect.stringMatching(/warning .*Moodle is deprecated at Example College/)]);
		expect(
			await after((w) => {
				offeringOf(w).lmsId = "example-moodle";
				w.institutions[0].lms?.[1] && (w.institutions[0].lms[1].deprecationDate = "2027-06-01");
			}),
		).toEqual([expect.stringMatching(/being retired at Example College on 2027-06-01/)]);
		expect(
			await after((w) => {
				offeringOf(w).status = "finished";
				offeringOf(w).lmsId = "example-moodle";
			}),
		).toEqual([]);
		expect(await after((w) => delete offeringOf(w).lmsId)).toEqual([expect.stringMatching(/has no LMS. Example College lists Canvas, Moodle/)]);
		expect(await after((w) => w.institutions[0].lms?.forEach((l) => (l.isDefault = true)))).toEqual([expect.stringMatching(/marks 2 LMSs as the default/)]);
	});

	it("catches dates and times out of order", async () => {
		const issues = await after((w) => {
			const term = w.institutions[0].terms?.[0];
			if (!term) return;
			term.dates?.push({ date: "2027-04-10", endDate: "2027-04-01", kind: "break", label: "Backwards" }, { date: "2027-09-01", kind: "holiday", label: "Too late" });
			const offering = offeringOf(w);
			if (offering.meetingTimes) offering.meetingTimes[0].endTime = "09:00";
			if (offering.meetings) offering.meetings[0].date = "2027-01-13";
			offering.meetings?.push({ id: "late-meeting", meetingTimeId: offering.meetingTimes?.[1].id ?? "", date: "2027-06-05" });
			term.endDate = "2027-01-01";
		});
		expect(issues).toEqual(
			expect.arrayContaining([
				expect.stringMatching(/terms\/0\/endDate is before the start date/),
				expect.stringMatching(/dates\/3\/endDate is before 2027-04-10/),
				expect.stringMatching(/warning .*dates\/4 "Too late" falls outside Spring 2027/),
				expect.stringMatching(/meetingTimes\/0\/endTime 09:00 is not after the start time 09:30/),
				expect.stringMatching(/meetings\/0\/date 2027-01-13 is not one of Lecture's days/),
				expect.stringMatching(/meetings\/48\/date 2027-06-05 falls outside Spring 2027/),
			]),
		);
	});

	it("catches grade categories that do not total 100, and repeated names", async () => {
		expect(
			await after((w) => {
				const categories = w.courses[0].data.gradeCategories ?? [];
				categories[0].percent = 50;
				categories[1].name = "projects";
			}),
		).toEqual([expect.stringMatching(/gradeCategories add up to 90%/), expect.stringMatching(/warning .*gradeCategories\/1\/name "projects" is used by two categories/)]);
	});

	it("warns about settings a lock overrides, unknown settings and settings in the wrong file", async () => {
		const issues = await after((w) => {
			w.institutions[0].localSettings = { gradeScale: { bands: [{ letter: "A", minPercent: 95 }] } };
			w.courses[0].data.settings = { gradeScale: { bands: [{ letter: "A", minPercent: 95 }] }, mystery: 1 };
			offeringOf(w).settings = { gradeScale: { bands: [{ letter: "A", minPercent: 95 }] } };
			w.settings.privateDataFolder = "/tmp/x";
			w.machine.extensionLimit = 4;
			w.institutions[0].lockedSettings?.push("nonsense");
		});
		expect(issues).toEqual([
			expect.stringMatching(/settings.json#\/privateDataFolder belongs on this computer only/),
			expect.stringMatching(/settings.local.json#\/extensionLimit is a shared setting/),
			expect.stringMatching(/lockedSettings\/1 "nonsense" is not a known setting/),
			expect.stringMatching(/localSettings\/gradeScale is locked by Example College/),
			expect.stringMatching(/course.json#\/settings\/gradeScale is locked by Example College/),
			expect.stringMatching(/course.json#\/settings\/mystery is not a known setting/),
			expect.stringMatching(/#\/settings\/gradeScale is locked by the settings in force/),
		]);
	});

	it("warns about an offering with no in-force copy, and checks it against live locks", async () => {
		const issues = await after((w) => {
			const offering = offeringOf(w);
			delete offering.inForce;
			offering.settings = { gradeScale: { bands: [{ letter: "A", minPercent: 95 }] } };
		});
		expect(issues).toEqual([expect.stringMatching(/has no in-force copy/), expect.stringMatching(/settings\/gradeScale is locked by Example College/)]);
	});

	it("checks the time zone, pack, course list and offering file name", async () => {
		const issues = await after((w) => {
			w.institutions[0].timezone = "Mars/Olympus";
			w.config.packs = [];
			w.config.courses[0].id = "renamed";
			offeringOf(w).id = "renamed-offering";
		});
		expect(issues).toEqual(
			expect.arrayContaining([
				expect.stringMatching(/timezone "Mars\/Olympus" is not a time zone/),
				expect.stringMatching(/pack\/id names the pack "example-college", which course-kit.json does not list/),
				expect.stringMatching(/course.json#\/id is "cs-210-web-k4m9qz", but course-kit.json lists this folder as "renamed"/),
				expect.stringMatching(/warning .*#\/id is "renamed-offering"; name the file renamed-offering.json/),
			]),
		);
	});

	it("passes on problems found while loading", async () => {
		const workspace = await sample();
		workspace.issues.push({ severity: "error", file: "x.json", path: "", message: "is missing" });
		expect(checkWorkspace(workspace, { today: TODAY })[0]).toMatchObject({ file: "x.json" });
	});
});

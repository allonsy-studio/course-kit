/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { describe, expect, it } from "vitest";

import { SAMPLE_SETUP } from "../src/api/sample.js";
import { cardAction, isSetupDone, nextStep, percentFilled, progressText, stepState } from "../src/pages/welcome/model.js";

describe("stepState", () => {
	it.each([
		[0, 5, "todo"],
		[2, 5, "doing"],
		[5, 5, "done"],
		[0, 0, "done"],
	] as const)("%i of %i fields is %s", (filled, total, state) => {
		expect(stepState({ key: "institution", filled, total })).toBe(state);
	});
});

describe("nextStep", () => {
	it("is the first form when nothing is started", () => {
		expect(nextStep(SAMPLE_SETUP.fresh.steps)).toBe("details");
	});

	it("prefers a form in progress over an earlier one not started", () => {
		expect(nextStep([{ key: "details", filled: 0, total: 3 }, { key: "institution", filled: 1, total: 5 }])).toBe("institution");
	});

	it("is the first form not started once the others are done", () => {
		expect(nextStep(SAMPLE_SETUP["cloud-sync"].steps)).toBe("institution");
	});

	it("is undefined when everything is done", () => {
		expect(nextStep(SAMPLE_SETUP.done.steps)).toBeUndefined();
	});
});

describe("isSetupDone", () => {
	it("needs every form done", () => {
		expect(isSetupDone(SAMPLE_SETUP.done.steps)).toBe(true);
		expect(isSetupDone(SAMPLE_SETUP.partial.steps)).toBe(false);
	});
});

describe("percentFilled", () => {
	it("rounds and caps at 100", () => {
		expect(percentFilled({ key: "details", filled: 1, total: 3 })).toBe(33);
		expect(percentFilled({ key: "details", filled: 4, total: 3 })).toBe(100);
	});
});

describe("progressText", () => {
	it("names the forms in progress for screen readers", () => {
		expect(progressText(SAMPLE_SETUP.partial.steps)).toEqual({ done: 1, summary: "1 of 3 done.", valueText: "1 of 3 done. Institution 2 of 5 fields." });
	});
});

describe("cardAction", () => {
	it.each([
		[3, 3, "Done", "Edit", "Edit your details"],
		[1, 3, "In progress · 1 of 3 fields", "Continue", "Continue adding your details"],
		[0, 3, "Not started", "Start", "Start adding your details"],
	])("%i of %i fields", (filled, total, status, verb, label) => {
		expect(cardAction({ key: "details", filled, total })).toEqual({ status, verb, label });
	});
});

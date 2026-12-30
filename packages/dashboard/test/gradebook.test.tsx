/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { createHttpApi } from "../src/api/client.js";
import { createSampleApi, SAMPLE_COURSES } from "../src/api/sample.js";
import { createSession } from "../src/api/session.js";
import { formatPercent, letterFor, parsePercent, runningPercent, setWhatIf } from "../src/pages/gradebook/model.js";
import { SAMPLE_GRADEBOOKS } from "../src/pages/gradebook/sample.js";
import { axeViolations } from "./axe.js";
import { renderApp } from "./render.js";

const { categories, bands, students } = SAMPLE_GRADEBOOKS["cs-210"];
const cs210 = SAMPLE_COURSES.slice(0, 1);

/** Opens the CS 210 gradebook alone; `whatIf` turns the grid on. */
async function open({ whatIf = false } = {}) {
	const user = userEvent.setup();
	const view = renderApp("/gradebook", createSampleApi({ courses: cs210 }));
	const table = await screen.findByRole("table", { name: "Running grades, CS 210" });
	if (!whatIf) return { ...view, user, table };
	await user.click(screen.getByRole("button", { name: "What-if mode, CS 210" }));
	return { ...view, user, table: screen.getByRole("grid", { name: "Running grades, CS 210" }) };
}

const row = (name: string) => screen.getByRole("row", { name: new RegExp(`^${name}`) });
/** An editable-mode cell after the name: scores by category, running grade, letter. */
const gridcell = (name: string, index: number) => within(row(name)).getAllByRole("gridcell")[index];
const announced = (text: RegExp | string) => expect(screen.getAllByRole("status").some((s) => (typeof text === "string" ? s.textContent === text : text.test(s.textContent ?? "")))).toBe(true);

describe("grades", () => {
	it("weighs graded categories only", () => {
		expect(runningPercent(categories, { labs: 92, projects: 88, quizzes: 80 })).toBe(87.47);
		expect(runningPercent(categories, { labs: 70, projects: null })).toBe(70);
		expect(runningPercent(categories, { labs: 0 })).toBe(0);
		expect(runningPercent(categories, {})).toBeNull();
	});

	it("lets bonus points pass 100", () => {
		expect(runningPercent([{ id: "a", name: "A", percent: 10 }], { a: 104 })).toBe(104);
		expect(letterFor(bands, 104)).toBe("A");
	});

	it("gives the highest band reached, in any band order", () => {
		expect(letterFor([...bands].reverse(), 90)).toBe("A−");
		expect(letterFor(bands, 89.99)).toBe("B+");
		expect(letterFor([{ letter: "P", minPercent: 50 }], 40)).toBeNull();
	});

	it("reads typed scores", () => {
		expect(parsePercent(" 85.5% ")).toEqual({ value: 85.5 });
		expect(parsePercent("")).toEqual({ value: null });
		for (const bad of ["abc", "-1", "201", "8,5", "1e2", "."]) expect(parsePercent(bad), bad).toHaveProperty("error");
		expect(formatPercent(78.5)).toBe("78.5%");
	});

	it("drops a what-if score that matches the confirmed one", () => {
		const changed = setWhatIf({}, students[0], "labs", 50);
		expect(changed).toEqual({ "e-chen": { labs: 50 } });
		expect(setWhatIf(changed, students[0], "labs", 92)).toEqual({ "e-chen": {} });
		expect(setWhatIf({}, students[0], "exams", null)).toEqual({ "e-chen": {} });
	});
});

describe("gradebook page", () => {
	it("shows weights in the headings, running grades, and gaps as not graded", async () => {
		const { container } = await open();
		expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Student", "Labs 20%", "Projects 40%", "Quizzes 15%", "Exams 25%", "Running", "Letter"]);
		expect(within(row("Avery Chen")).getAllByRole("cell").slice(-2).map((c) => c.textContent)).toEqual(["87.47%", "B+"]);
		expect(within(row("Jordan Patel")).getByText("At risk")).toBeVisible();
		expect(within(row("Quinn Reyes")).getAllByText("Not graded")).toHaveLength(6);
		expect(await axeViolations(container)).toEqual([]);
	});

	it("lists at-risk students only", async () => {
		const { user } = await open();
		const filter = screen.getByRole("button", { name: "At-risk only (3), CS 210" });
		await user.click(filter);
		expect(filter).toHaveAttribute("aria-pressed", "true");
		expect(screen.getAllByRole("rowheader").map((h) => h.textContent)).toEqual(["Casey Diaz", "Sam Okafor", "Jordan Patel"]);
	});

	it("shows each course until the top bar picks one", async () => {
		const user = userEvent.setup();
		renderApp("/gradebook");
		await waitFor(() => expect(screen.getAllByRole("table")).toHaveLength(3));
		expect(screen.getByText("Grades appear here after the first confirmed score.")).toBeVisible();
		expect(screen.getByRole("heading", { name: "Weights total 95%, not 100%" })).toBeVisible();
		expect(screen.getByRole("link", { name: "Fix the weights in Course rules" })).toHaveAttribute("href", "/course-rules");
		await user.selectOptions(screen.getByRole("combobox"), "cs-210");
		expect(screen.getAllByRole("table")).toHaveLength(1);
	});

	it("points to adding a course when there is none", async () => {
		renderApp("/gradebook", createSampleApi({ courses: [] }));
		expect(await screen.findByRole("link", { name: "Add a course" })).toHaveAttribute("href", "/setup/course");
	});

	it("tries again after a failed load and moves focus to the course", async () => {
		const user = userEvent.setup();
		const api = createSampleApi({ courses: cs210 });
		const load = api.getGradebook!;
		api.getGradebook = vi.fn(load).mockRejectedValueOnce(new Error("no"));
		renderApp("/gradebook", api);
		await user.click(await screen.findByRole("button", { name: "Try again" }));
		expect(await screen.findByRole("table")).toBeVisible();
		expect(screen.getByRole("heading", { name: "CS 210" })).toHaveFocus();
	});

	it("has no made-up grades on the real server", async () => {
		const api = { ...createSampleApi(), getGradebook: createHttpApi({ session: createSession() }).getGradebook };
		renderApp("/gradebook", api);
		expect(await screen.findByText(/not built yet/)).toBeVisible();
	});
});

describe("what-if mode", () => {
	it("is a grid with one tab stop, and says nothing is saved", async () => {
		const { container, table, user } = await open({ whatIf: true });
		expect(screen.getByRole("heading", { name: "What-if: not saved" })).toBeVisible();
		announced("What-if mode is on. Nothing you change is saved.");
		expect(table.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
		expect(table).toHaveAccessibleDescription(/arrow keys move/);
		expect(gridcell("Avery Chen", 4)).toHaveAttribute("aria-readonly", "true");
		expect(await axeViolations(container)).toEqual([]);
		await user.click(gridcell("Avery Chen", 0));
		expect(await axeViolations(container)).toEqual([]);
	});

	it("moves by keyboard and stops at the edges", async () => {
		const { user } = await open({ whatIf: true });
		await user.tab();
		await user.tab();
		await user.tab();
		expect(gridcell("Avery Chen", 0)).toHaveFocus();
		await user.keyboard("{ArrowDown}{ArrowRight}");
		expect(gridcell("Casey Diaz", 1)).toHaveFocus();
		await user.keyboard("{Home}{ArrowLeft}");
		expect(screen.getByRole("rowheader", { name: "Casey Diaz" })).toHaveFocus();
		await user.keyboard("{Control>}{End}{/Control}{ArrowDown}");
		expect(gridcell("Quinn Reyes", 5)).toHaveFocus();
		await user.keyboard("{PageUp}");
		expect(gridcell("Avery Chen", 5)).toHaveFocus();
	});

	it("changes a score, updates the grade, announces it and keeps focus on the cell", async () => {
		const { user } = await open({ whatIf: true });
		await user.click(gridcell("Avery Chen", 1));
		const input = screen.getByRole("textbox", { name: "Projects, Avery Chen, percent" });
		expect(input).toHaveFocus();
		expect(input).toHaveValue("88");
		await user.keyboard("100{Enter}");
		expect(gridcell("Avery Chen", 1)).toHaveFocus();
		expect(gridcell("Avery Chen", 1)).toHaveTextContent("100%changed, was 88%");
		expect(gridcell("Avery Chen", 4)).toHaveTextContent("93.87% was 87.47%");
		announced("Avery Chen: running grade 93.87%, A. Confirmed grade: 87.47%, B+.");
	});

	it("types over, cancels and clears from the keyboard", async () => {
		const { user } = await open({ whatIf: true });
		await user.click(gridcell("Avery Chen", 0));
		await user.keyboard("5{Escape}");
		expect(gridcell("Avery Chen", 0)).toHaveFocus();
		expect(gridcell("Avery Chen", 0)).toHaveTextContent(/^92%$/);
		await user.keyboard("7");
		expect(screen.getByRole("textbox")).toHaveValue("7");
		await user.keyboard("5{Enter}");
		expect(gridcell("Avery Chen", 0)).toHaveTextContent("75%");
		await user.keyboard("{Delete}");
		expect(gridcell("Avery Chen", 0)).toHaveTextContent("Not graded");
	});

	it("explains a bad score, and drops it if focus leaves", async () => {
		const { user, container } = await open({ whatIf: true });
		await user.click(gridcell("Avery Chen", 0));
		await user.keyboard("abc{Enter}");
		const input = screen.getByRole("textbox");
		expect(input).toHaveFocus();
		expect(input).toBeInvalid();
		expect(input).toHaveAccessibleDescription(/0 to 200/);
		expect(await axeViolations(container)).toEqual([]);
		await user.tab();
		expect(screen.queryByRole("textbox")).toBeNull();
		expect(gridcell("Avery Chen", 0)).toHaveTextContent(/^92%$/);
		announced(/^Labs for Avery Chen was not changed/);
	});

	it("accepts a score when focus leaves", async () => {
		const { user } = await open({ whatIf: true });
		await user.click(gridcell("Avery Chen", 0));
		await user.keyboard("60");
		await user.click(gridcell("Casey Diaz", 0));
		expect(gridcell("Avery Chen", 0)).toHaveTextContent("60%");
		expect(screen.getByRole("textbox", { name: /Casey Diaz/ })).toHaveFocus();
	});

	it("keeps an at-risk row listed while its grade improves", async () => {
		const { user } = await open({ whatIf: true });
		await user.click(screen.getByRole("button", { name: /^At-risk only/ }));
		await user.click(gridcell("Jordan Patel", 0));
		await user.keyboard("100{Enter}");
		expect(gridcell("Jordan Patel", 0)).toHaveFocus();
		expect(within(row("Jordan Patel")).queryByText("At risk")).toBeNull();
	});

	it("throws the changes away on exit and returns focus to the button", async () => {
		const { user } = await open({ whatIf: true });
		await user.click(gridcell("Avery Chen", 0));
		await user.keyboard("10{Enter}");
		await user.click(screen.getByRole("button", { name: "Exit what-if mode, CS 210" }));
		expect(screen.getByRole("button", { name: "What-if mode, CS 210" })).toHaveFocus();
		expect(screen.queryByRole("grid")).toBeNull();
		expect(within(row("Avery Chen")).getAllByRole("cell")[0]).toHaveTextContent(/^92%$/);
	});
});

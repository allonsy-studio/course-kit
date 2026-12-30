/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import type { PluginPage } from "../src/api/client.js";
import { createSampleApi } from "../src/api/sample.js";
import { NAV, visibleNav } from "../src/shell/nav.js";
import { axeViolations } from "./axe.js";
import { renderApp } from "./render.js";

const GRADING_ON = { on: ["grading"], pages: [] };
const page = (title: string, nav?: string): PluginPage => ({ route: `/plugins/x/${title.toLowerCase().replaceAll(" ", "-")}`, title, nav, module: "/plugin-files/x/1.0.0/page.js" });

describe("visibleNav", () => {
	it("adds plugin pages to the group they name, in place of a built-in entry with the same name", () => {
		const groups = visibleNav(true, { on: ["grading"], pages: [page("Gradebook", "Grading"), page("Peer review", "Grading"), page("Pairs", "Group work"), page("Hidden")] });
		const items = (label: string) => groups.find((g) => g.label === label)?.items.map((i) => i.label);
		expect(items("Grading")).toEqual(["Grading queue", "Gradebook", "Class heatmap", "Missing work", "LMS export", "Peer review"]);
		expect(groups.flatMap((g) => g.items).filter((i) => i.label === "Gradebook")).toEqual([{ to: "/plugins/x/gradebook", label: "Gradebook" }]);
		expect(groups.map((g) => g.label).slice(-2)).toEqual(["Group work", "Workspace"]);
		expect(groups.flatMap((g) => g.items).some((i) => i.label === "Hidden")).toBe(false);
		expect(NAV.some((g) => g.label === "Group work")).toBe(false);
	});

	it("shows every group when a course exists and plugins are on", () => {
		expect(visibleNav(true, GRADING_ON).map((g) => g.label)).toEqual(NAV.map((g) => g.label));
	});

	it("shows only Home and Workspace before the first course", () => {
		expect(visibleNav(false, GRADING_ON).map((g) => g.label)).toEqual(["Home", "Workspace"]);
	});

	it("hides a plugin's entries while it is off", () => {
		const labels = visibleNav(true, { on: [], pages: [] }).map((g) => g.label);
		expect(labels).not.toContain("Grading");
		expect(labels).not.toContain("Students");
	});
});

describe("AppLayout", () => {
	it("has a skip link, landmarks and one h1", async () => {
		renderApp("/materials");
		expect(screen.getByRole("link", { name: "Skip to main content" })).toHaveAttribute("href", "#main");
		expect(screen.getByRole("banner")).toBeInTheDocument();
		expect(screen.getByRole("main")).toBeInTheDocument();
		expect(await screen.findByRole("navigation", { name: "Main" })).toBeInTheDocument();
		expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
		expect(document.title).toBe("Materials · course-kit");
	});

	it("marks the current menu item and the Settings gear with aria-current", async () => {
		renderApp("/settings");
		const gear = screen.getByRole("link", { name: "Settings" });
		expect(gear).toHaveAttribute("aria-current", "page");
		const nav = await screen.findByRole("navigation", { name: "Main" });
		expect(within(nav).queryByRole("link", { current: "page" })).toBeNull();
	});

	it("lists courses by short name in the switcher, defaulting to All courses", async () => {
		renderApp("/materials");
		const select = await screen.findByRole("combobox", { name: "Course" });
		await waitFor(() => expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["All courses", "CS 210", "CS 115", "ART 250"]));
		expect(select).toHaveValue("all");
		await userEvent.selectOptions(select, "cs-115");
		expect(select).toHaveValue("cs-115");
	});

	it("shows only Home and Workspace in the menu with no courses", async () => {
		renderApp("/materials", createSampleApi({ courses: [] }));
		const nav = await screen.findByRole("navigation", { name: "Main" });
		await waitFor(() => expect(within(nav).queryByText("Planning")).toBeNull());
		expect(within(nav).getByRole("link", { name: "Courses & workflows" })).toBeInTheDocument();
	});

	it("moves focus to the new page's h1 after navigation", async () => {
		renderApp("/materials");
		await userEvent.click(await screen.findByRole("link", { name: "Roster" }));
		expect(await screen.findByRole("heading", { level: 1, name: "Roster" })).toHaveFocus();
	});

	it("hides a tooltip on Escape while the pointer is over it", async () => {
		renderApp("/materials");
		const wrapper = screen.getByRole("link", { name: "Settings" }).parentElement!;
		await userEvent.hover(wrapper);
		await userEvent.keyboard("{Escape}");
		expect(wrapper).toHaveAttribute("data-tooltip-dismissed");
		await userEvent.unhover(wrapper);
		expect(wrapper).not.toHaveAttribute("data-tooltip-dismissed");
	});

	it("has no axe violations", async () => {
		const { container } = renderApp("/materials");
		await screen.findByRole("combobox", { name: "Course" });
		expect(await axeViolations(container)).toEqual([]);
	});
});

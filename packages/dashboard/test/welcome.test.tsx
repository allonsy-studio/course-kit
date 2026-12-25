/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { act, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DashboardApi, SetupStatus } from "../src/api/client.js";
import { createSampleApi, SAMPLE_SETUP } from "../src/api/sample.js";
import { LOADING_TEXT_DELAY } from "../src/shell/LoadingStatus.js";
import { axeViolations } from "./axe.js";
import { renderApp } from "./render.js";

const withSetup = (setup: keyof typeof SAMPLE_SETUP) => createSampleApi({ setup: SAMPLE_SETUP[setup] });

async function cards() {
	const list = await screen.findByRole("list");
	return within(list).getAllByRole("listitem");
}

afterEach(() => {
	vi.useRealTimers();
});

describe("WelcomePage", () => {
	it("uses the focus layout: no side menu or course switcher, one h1, a document title", async () => {
		renderApp("/welcome");
		expect(await screen.findByRole("heading", { level: 1, name: "Welcome to course-kit" })).toBeInTheDocument();
		expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
		expect(screen.queryByRole("combobox", { name: "Course" })).toBeNull();
		expect(screen.getByRole("link", { name: "Settings" })).toBeInTheDocument();
		expect(document.title).toBe("Welcome to course-kit · course-kit");
	});

	it("shows three cards with headings, each saying what is done and what is left", async () => {
		renderApp("/welcome");
		const items = await cards();
		expect(items.map((item) => within(item).getByRole("heading", { level: 2 }).textContent)).toEqual(["Add your details", "Add an institution", "Add a course"]);
		expect(items[0]).toHaveTextContent("Done");
		expect(items[1]).toHaveTextContent("In progress · 2 of 5 fields");
		expect(items[2]).toHaveTextContent("Not started");
	});

	it("names each card's list item by its heading", async () => {
		renderApp("/welcome");
		await cards();
		expect(screen.getByRole("listitem", { name: "Add an institution" })).toBeInTheDocument();
	});

	it("gives only the next step the primary button and its route", async () => {
		renderApp("/welcome");
		const items = await cards();
		const links = items.map((item) => within(item).getByRole("link"));
		expect(links.map((l) => l.textContent)).toEqual(["Edit", "Continue", "Start"]);
		expect(links.map((l) => l.getAttribute("aria-label"))).toEqual(["Edit your details", "Continue adding an institution", "Start adding a course"]);
		expect(links.filter((l) => l.classList.contains("ck-button--primary"))).toEqual([links[1]]);
		expect(links[1]).toHaveAttribute("href", "/setup/institution");
		expect(items[1]).toHaveClass("ck-setup-card--next");
		expect(items[0]).toHaveClass("ck-setup-card--done");
	});

	it("makes Add your details the primary step in a fresh workspace", async () => {
		renderApp("/welcome", withSetup("fresh"));
		const items = await cards();
		expect(within(items[0]).getByRole("link", { name: "Start adding your details" })).toHaveClass("ck-button--primary");
		expect(screen.getByRole("progressbar", { name: "Setup progress" })).toHaveAttribute("aria-valuetext", "0 of 3 done.");
	});

	it("reports progress with a text equivalent, one segment per card", async () => {
		renderApp("/welcome");
		const bar = await screen.findByRole("progressbar", { name: "Setup progress" });
		expect(bar).toHaveAttribute("aria-valuenow", "1");
		expect(bar).toHaveAttribute("aria-valuemax", "3");
		expect(bar).toHaveAttribute("aria-valuetext", "1 of 3 done. Institution 2 of 5 fields.");
		const fills = bar.querySelectorAll<HTMLElement>(".ck-setup-progress__fill");
		expect([...fills].map((f) => f.style.width)).toEqual(["100%", "40%", "0%"]);
	});

	it("when everything is done, has no primary card and offers the dashboard", async () => {
		renderApp("/welcome", withSetup("done"));
		const items = await cards();
		expect(items.every((item) => item.classList.contains("ck-setup-card--done"))).toBe(true);
		expect(items.map((item) => within(item).getByRole("link").textContent)).toEqual(["Edit", "Edit", "Edit"]);
		expect(screen.getByRole("link", { name: "Go to the dashboard" })).toHaveAttribute("href", "/");
	});

	it("warns when the workspace is in a cloud-sync folder, with a way to move it", async () => {
		renderApp("/welcome", withSetup("cloud-sync"));
		const callout = await screen.findByRole("region", { name: /cloud-sync folder/ });
		expect(callout).toHaveTextContent("~/Dropbox/teaching");
		expect(within(callout).getByRole("link", { name: /^Move it/ })).toHaveAttribute("href", "/workflows/move-workspace");
	});

	it("names the private data folder when that is the one that syncs", async () => {
		const setup: SetupStatus = { ...SAMPLE_SETUP.partial, warnings: [...SAMPLE_SETUP["cloud-sync"].warnings, { kind: "cloud-sync", what: "private-data", service: "OneDrive", folder: "~/OneDrive/private" }] };
		renderApp("/welcome", createSampleApi({ setup }));
		const callout = await screen.findByRole("region", { name: /Your private data folder is in a cloud-sync folder/ });
		expect(callout).toHaveTextContent("~/OneDrive/private, which OneDrive syncs");
		expect(within(callout).getByRole("link")).toHaveAttribute("href", "/settings");
		expect(screen.getByRole("region", { name: /Your workspace is in a cloud-sync folder/ })).toBeInTheDocument();
	});

	it("links to adopting a course and restoring a backup", async () => {
		renderApp("/welcome");
		expect(screen.getByRole("link", { name: "Adopt a course" })).toHaveAttribute("href", "/workflows/adopt");
		expect(screen.getByRole("link", { name: "Restore a backup" })).toHaveAttribute("href", "/workflows/restore");
	});

	it("shows a skeleton, and loading text only after two seconds", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: false });
		const api: DashboardApi = { ...createSampleApi(), getSetupStatus: () => new Promise(() => {}) };
		renderApp("/welcome", api);
		const status = within(screen.getByRole("main")).getByRole("status");
		expect(status.closest("[aria-busy]")).toBeNull();
		expect(status).toBeEmptyDOMElement();
		await act(() => vi.advanceTimersByTimeAsync(LOADING_TEXT_DELAY));
		expect(status).toHaveTextContent("Loading your setup…");
	});

	it("shows an error with Try again, and recovers", async () => {
		let fail = true;
		const sample = createSampleApi();
		const api: DashboardApi = { ...sample, getSetupStatus: () => (fail ? Promise.reject(new Error("down")) : sample.getSetupStatus()) };
		renderApp("/welcome", api);
		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("Couldn’t read your workspace.");
		fail = false;
		await userEvent.click(within(alert).getByRole("button", { name: "Try again" }));
		expect(await cards()).toHaveLength(3);
		expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it.each(["fresh", "partial", "done", "cloud-sync"] as const)("has no axe violations (%s)", async (setup) => {
		const { container } = renderApp("/welcome", withSetup(setup));
		await cards();
		expect(await axeViolations(container)).toEqual([]);
	});
});

describe("HomePage", () => {
	it("sends an unfinished workspace to Welcome", async () => {
		const { router } = renderApp("/");
		expect(await screen.findByRole("heading", { level: 1, name: "Welcome to course-kit" })).toBeInTheDocument();
		expect(router.state.location.pathname).toBe("/welcome");
	});

	it("stays on the dashboard once setup is done", async () => {
		const { router } = renderApp("/", withSetup("done"));
		expect(await screen.findByRole("heading", { level: 1, name: "Dashboard" })).toBeInTheDocument();
		expect(router.state.location.pathname).toBe("/");
	});
});

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { MountPage } from "../src/api/client.js";
import { createSampleApi } from "../src/api/sample.js";
import { axeViolations } from "./axe.js";
import { renderApp } from "./render.js";

const plugins = { on: ["grading"], pages: [{ route: "/plugins/grading/queue", title: "Grading queue", nav: "Grading", module: "/plugin-files/grading/1.0.0/queue.js" }] };
const api = (loadPluginPage: () => Promise<MountPage>) => ({ ...createSampleApi({ plugins }), loadPluginPage });

afterEach(() => {
	vi.restoreAllMocks();
});

describe("PluginPage", () => {
	it("draws the plugin's page under its title, and cleans up when the instructor leaves", async () => {
		const cleanUp = vi.fn();
		const { container } = renderApp(
			"/plugins/grading/queue",
			api(async () => (element) => {
				element.textContent = "3 to grade";
				return cleanUp;
			}),
		);
		expect(await screen.findByText("3 to grade")).toBeInTheDocument();
		expect(screen.getByRole("heading", { level: 1, name: "Grading queue" })).toBeInTheDocument();
		await waitFor(() => expect(screen.getByRole("link", { name: "Grading queue" })).toHaveAttribute("aria-current", "page"));
		expect(await axeViolations(container)).toEqual([]);
		await userEvent.click(screen.getByRole("link", { name: "Roster" }));
		expect(cleanUp).toHaveBeenCalledOnce();
		expect(screen.queryByText("3 to grade")).not.toBeInTheDocument();
	});

	it("says so when the plugin's code fails, and keeps the app working", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		renderApp(
			"/plugins/grading/queue",
			api(async () => () => {
				throw new Error("boom");
			}),
		);
		expect(await screen.findByRole("alert")).toHaveTextContent("its plugin has a problem");
		expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
	});

	it("explains an address no plugin has", async () => {
		renderApp("/plugins/grading/gone", createSampleApi({ plugins }));
		expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
	});
});

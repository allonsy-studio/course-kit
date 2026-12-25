/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { createSampleApi, SAMPLE_COURSES } from "../../src/api/sample.js";
import { ApiError } from "../../src/api/client.js";
import { axeViolations } from "../axe.js";
import { ONE_COURSE, renderSettings } from "./render.js";

const ready = () => screen.findByRole("list", { name: "General settings" });
const row = (label: string) => screen.getByText(label, { selector: ".ck-row__label span" }).closest("li")!;

describe("Settings page", () => {
	it("shows the four sections as landmarks, with jump links", async () => {
		renderSettings();
		await ready();
		expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
		for (const name of ["General", "Institution", "Plugins & college packs", "Backups & restore"]) {
			expect(screen.getByRole("region", { name })).toBeInTheDocument();
			expect(within(screen.getByRole("navigation", { name: "On this page" })).getByRole("link", { name })).toBeInTheDocument();
		}
	});

	it("moves focus to a section heading from its jump link", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		await user.click(screen.getByRole("link", { name: "Backups & restore" }));
		expect(screen.getByRole("heading", { level: 2, name: "Backups & restore" })).toHaveFocus();
	});

	it("shows scope breadcrumbs with the current level marked", async () => {
		renderSettings({ url: "/settings?level=course" });
		await ready();
		const nav = screen.getByRole("navigation", { name: "Settings level" });
		expect(within(nav).getByText("CS 210")).toHaveAttribute("aria-current", "location");
		expect(within(nav).getByRole("link", { name: "Workspace" })).toBeInTheDocument();
		expect(within(nav).getByRole("link", { name: "Spring 2027" })).toBeInTheDocument();
	});

	it("says where each value comes from, and inherits course values at the offering", async () => {
		renderSettings({ url: "/settings?level=offering" });
		await ready();
		expect(within(row("Extension limit")).getByText("From: CS 210")).toBeInTheDocument();
		expect(within(row("Instructor file prefix")).getByText("From: Kit default")).toBeInTheDocument();
		expect(within(row("Private data folder")).getByText("From: This computer only")).toBeInTheDocument();
	});

	it("starts every switch off and labels it On", async () => {
		renderSettings();
		await ready();
		const switches = screen.getAllByRole("switch");
		expect(switches.length).toBeGreaterThan(0);
		for (const s of switches) expect(s).not.toBeChecked();
		expect(screen.getByRole("switch", { name: "Teaching assistant On" })).toBeInTheDocument();
		expect(screen.getByRole("switch", { name: "Grading On" })).toBeInTheDocument();
	});

	it("shows Teaching assistant tasks and the key field only when it is on, with the AI disclosure", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		expect(screen.queryByText("Draft feedback")).not.toBeInTheDocument();
		expect(within(row("Teaching assistant")).getByText("Suggestions come from an AI model. You decide.")).toBeInTheDocument();
		expect(within(row("Teaching assistant")).getByText("AI")).toBeInTheDocument();
		await user.click(screen.getByRole("switch", { name: "Teaching assistant On" }));
		expect(screen.getByText("Draft feedback")).toBeInTheDocument();
		expect(screen.getByLabelText("Paste key")).toHaveAttribute("type", "password");
	});

	it("never shows a saved key again, only its variable name", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		await user.click(screen.getByRole("switch", { name: "Teaching assistant On" }));
		await user.type(screen.getByLabelText("Paste key"), "sk-secret-value");
		await user.click(screen.getByRole("button", { name: "Save to Workspace" }));
		expect(await screen.findByText("COURSE_KIT_AI_KEY")).toBeInTheDocument();
		expect(screen.queryByDisplayValue("sk-secret-value")).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Replace model api key" })).toBeInTheDocument();
	});

	it("shows a locked value read-only with the pack that locked it", async () => {
		renderSettings({ url: "/settings?level=course" });
		await ready();
		const scale = row("Grade scale");
		expect(within(scale).getByText("Locked")).toBeInTheDocument();
		expect(within(scale).getByText("From: Example College pack v3")).toBeInTheDocument();
		expect(within(scale).queryByRole("textbox")).not.toBeInTheDocument();
	});
});

describe("Number fields", () => {
	it("show min and max, step with the stacked buttons and stop at the limits", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		const input = screen.getByRole("spinbutton", { name: "Extension limit Per term" });
		expect(input).toHaveValue(2);
		expect(input).toHaveAttribute("min", "0");
		expect(input).toHaveAttribute("max", "10");
		expect(input).toHaveAccessibleDescription("Whole number, 0 to 10.");
		const up = screen.getByRole("button", { name: "Increase extension limit" });
		expect(up).toHaveAttribute("tabindex", "-1");
		await user.click(up);
		expect(input).toHaveValue(3);
		await user.clear(input);
		await user.type(input, "10");
		expect(up).toBeDisabled();
	});

	it("block an out-of-range value, with a message by the field and in a summary", async () => {
		const user = userEvent.setup();
		const { api } = renderSettings();
		await ready();
		const input = screen.getByRole("spinbutton", { name: "Extension limit Per term" });
		await user.clear(input);
		await user.type(input, "12");
		await user.click(screen.getByRole("button", { name: "Save to Workspace" }));
		const summary = await screen.findByRole("group", { name: "1 value needs fixing" });
		await waitFor(() => expect(summary).toHaveFocus());
		expect(within(summary).getByRole("link", { name: "Extension limit" })).toHaveAttribute("href", "#setting-extensionLimit");
		expect(summary).toHaveTextContent("Extension limit must be 10 or less.");
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(input).toHaveAccessibleDescription(/^Extension limit must be 10 or less\./);
		const saved = await api.getSettings();
		expect(saved.layers.find((l) => l.level === "instructor")!.values?.extensionLimit).toBeUndefined();
	});
});

describe("Saving overrides", () => {
	it("saves to the shown level and updates From", async () => {
		const user = userEvent.setup();
		const { api } = renderSettings({ url: "/settings?level=offering" });
		await ready();
		const input = screen.getByRole("spinbutton", { name: "Extension limit Per term" });
		await user.clear(input);
		await user.type(input, "4");
		await user.click(screen.getByRole("button", { name: "Save to Spring 2027" }));
		expect(await screen.findByText("Saved to Spring 2027.")).toBeInTheDocument();
		await waitFor(() => expect(within(row("Extension limit")).getByText("From: Spring 2027")).toBeInTheDocument());
		expect((await api.getSettings({ course: "cs-210" })).offeringLayers.find((l) => l.level === "offering")!.values?.extensionLimit).toBe(4);
	});

	it("removes an override so the inherited value applies again", async () => {
		const user = userEvent.setup();
		renderSettings({ url: "/settings?level=course" });
		await ready();
		await user.click(screen.getByRole("button", { name: "Use the inherited extension limit" }));
		await waitFor(() => expect(within(row("Extension limit")).getByText("From: Kit default")).toBeInTheDocument());
		expect(screen.getByRole("spinbutton", { name: "Extension limit Per term" })).toHaveValue(2);
	});

	it("lets a folder setting go back to empty when the kit allows it", async () => {
		const user = userEvent.setup();
		const { api } = renderSettings({ edit: (s) => (s.machine.backupFolder = "/Volumes/Backup") });
		await ready();
		await user.click(screen.getByRole("button", { name: "Change backup folder" }));
		await user.clear(screen.getByRole("textbox", { name: "Backup folder Folder" }));
		await user.click(screen.getByRole("button", { name: "Save to Workspace" }));
		await screen.findByText("Saved to Workspace.");
		expect((await api.getSettings()).machine.backupFolder).toBe("");
	});

	it("keeps the private data folder on this computer only", async () => {
		const user = userEvent.setup();
		const { api } = renderSettings();
		await ready();
		await user.click(screen.getByRole("button", { name: "Change private data folder" }));
		const field = screen.getByRole("textbox", { name: "Private data folder Folder" });
		await user.clear(field);
		await user.type(field, "/Users/me/private");
		await user.click(screen.getByRole("button", { name: "Save to Workspace" }));
		await screen.findByText("Saved to Workspace.");
		const saved = await api.getSettings();
		expect(saved.machine.privateDataFolder).toBe("/Users/me/private");
		expect(saved.layers.some((l) => "privateDataFolder" in (l.values ?? {}))).toBe(false);
	});
});

describe("Search", () => {
	it("filters rows across sections and announces how many match", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		await user.type(screen.getByRole("searchbox", { name: "Search settings" }), "canvas");
		expect(await screen.findByText("2 matches")).toBeInTheDocument();
		expect(screen.getByText("No general settings match “canvas”.")).toBeInTheDocument();
		expect(screen.getByRole("rowheader", { name: "Canvas" })).toBeInTheDocument();
		expect(screen.getByRole("rowheader", { name: "Canvas LMS" })).toBeInTheDocument();
		expect(screen.queryByRole("rowheader", { name: "Grading" })).not.toBeInTheDocument();
	});

	it("finds a setting by its explanation", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		await user.type(screen.getByRole("searchbox", { name: "Search settings" }), "answer keys");
		await waitFor(() => expect(screen.getByText("1 match")).toBeInTheDocument());
		expect(row("Instructor file prefix")).toBeInTheDocument();
	});
});

describe("Institution, plugins and backups", () => {
	it("marks a deprecated LMS in text, with its date", async () => {
		renderSettings();
		await ready();
		const moodle = screen.getByRole("rowheader", { name: "Moodle" }).closest("tr")!;
		expect(within(moodle).getByText(/Deprecated 1 Jun 2025/)).toBeInTheDocument();
	});

	it("requires an institution name", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		await user.clear(screen.getByLabelText("Name"));
		await user.click(screen.getByRole("button", { name: "Save institution" }));
		expect(screen.getByLabelText("Name")).toHaveAccessibleDescription(/Enter the institution name/);
	});

	it("turns a plugin on and says so", async () => {
		const user = userEvent.setup();
		const { api } = renderSettings();
		await ready();
		await user.click(screen.getByRole("switch", { name: "Grading On" }));
		expect(await screen.findByText("Grading turned on.")).toBeInTheDocument();
		expect((await api.getSettings()).plugins.find((p) => p.id === "grading")!.enabled).toBe(true);
	});

	it("reviews a pack update before applying it", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		const review = screen.getByRole("button", { name: "Review update" });
		await user.click(review);
		expect(review).toHaveAttribute("aria-expanded", "true");
		expect(screen.getByText("Moves the D cut-off from 60 to 63")).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Update to version 4" }));
		expect(await screen.findByText("Example College updated to version 4.")).toBeInTheDocument();
	});

	it("says why a plugin does not work, and lets it be turned off", async () => {
		const user = userEvent.setup();
		const problem = "Grading needs a newer course-kit. Update course-kit to use it.";
		const { api } = renderSettings({ edit: (s) => Object.assign(s.plugins[0]!, { enabled: true, problem }) });
		await ready();
		const toggle = screen.getByRole("switch", { name: "Grading On" });
		expect(toggle).toHaveAccessibleDescription(problem);
		await user.click(toggle);
		expect((await api.getSettings()).plugins[0]!.enabled).toBe(false);
	});

	it("says so when nothing is installed", async () => {
		renderSettings({ edit: (s) => Object.assign(s, { plugins: [], packs: [] }) });
		await ready();
		expect(screen.getByText("No plugins or college packs are installed.")).toBeInTheDocument();
	});

	it("adds the first institution", async () => {
		const user = userEvent.setup();
		const { api } = renderSettings({ edit: (s) => (s.institution = { id: null, name: "", timezone: "UTC", lms: [], terms: [] }) });
		await ready();
		expect(screen.getByText("No institution yet. Add the first one here.")).toBeInTheDocument();
		await user.type(screen.getByLabelText("Name"), "State U");
		await user.click(screen.getByRole("button", { name: "Add institution" }));
		await screen.findByText("Institution added.");
		expect((await api.getSettings()).institution).toMatchObject({ name: "State U", timezone: "UTC" });
	});
});

describe("Backups", () => {
	const PASSPHRASE = "correct horse battery";
	const open = (name: string | RegExp) => screen.getAllByRole("button", { name })[0]!;

	it("backs up with a passphrase typed twice, and lists the new backup", async () => {
		const user = userEvent.setup();
		const { api } = renderSettings();
		await ready();
		const start = open("Back up now");
		await user.click(start);
		expect(start).toHaveAttribute("aria-expanded", "true");
		const save = screen.getByRole("button", { name: "Back up" });
		await user.click(save);
		expect(screen.getByLabelText("Passphrase")).toHaveFocus();
		await user.type(screen.getByLabelText("Passphrase"), PASSPHRASE);
		await user.click(save);
		expect(screen.getByLabelText("Passphrase again")).toHaveFocus();
		expect(screen.getByLabelText("Passphrase again")).toHaveAccessibleDescription("The two passphrases are not the same.");
		await user.type(screen.getByLabelText("Passphrase again"), PASSPHRASE);
		await user.click(save);
		expect(await screen.findByText(/^Backup finished at [^.]+\.$/)).toHaveAttribute("role", "status");
		expect(start).toHaveFocus();
		expect((await api.getSettings()).backups.recent).toHaveLength(3);
	});

	it("shows the kit's reason for refusing a passphrase by the field", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		await user.click(open("Back up now"));
		await user.type(screen.getByLabelText("Passphrase"), "short");
		await user.type(screen.getByLabelText("Passphrase again"), "short");
		await user.click(screen.getByRole("button", { name: "Back up" }));
		expect(screen.getByLabelText("Passphrase")).toHaveAccessibleDescription("Use at least 12 characters.");
		expect(screen.getByLabelText("Passphrase")).toHaveFocus();
	});

	it("fills in a suggested passphrase and shows it, so it can be saved", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		await user.click(open("Back up now"));
		await user.click(screen.getByRole("button", { name: "Suggest a passphrase" }));
		const field = screen.getByLabelText("Passphrase");
		await waitFor(() => expect(field).toHaveFocus());
		expect(field).toHaveAttribute("type", "text");
		expect((field as HTMLInputElement).value).not.toBe("");
		expect(screen.getByLabelText("Passphrase again")).toHaveValue((field as HTMLInputElement).value);
	});

	it("says what a backup left out and what the data check found", async () => {
		const user = userEvent.setup();
		const sample = createSampleApi({ courses: ONE_COURSE });
		const backup = { id: "b9", takenAt: "2026-12-17T13:00:00Z", bytes: 1, damaged: true };
		renderSettings({ api: { ...sample, backUpNow: async () => ({ backup, check: { errors: 2, warnings: 0 }, skipped: ["old-link"] }) } });
		await ready();
		await user.click(open("Back up now"));
		await user.click(screen.getByRole("button", { name: "Suggest a passphrase" }));
		await user.click(screen.getByRole("button", { name: "Back up" }));
		const status = await screen.findByText(/^Backup finished/);
		expect(status).toHaveTextContent("Your private database is damaged");
		expect(status).toHaveTextContent("The data check found 2 problems");
		expect(status).toHaveTextContent("Not copied, because they are links and not files: old-link.");
	});

	it("restores beside current data, and names plugins that are off", async () => {
		const user = userEvent.setup();
		const sample = createSampleApi({ courses: ONE_COURSE });
		renderSettings({ api: { ...sample, restoreBackup: async (id, p) => ({ ...(await sample.restoreBackup(id, p)), pluginsOff: ["grading"] }) } });
		await ready();
		const start = open(/^Restore the backup from/);
		await user.click(start);
		const field = screen.getByLabelText("Backup passphrase");
		expect(field).toHaveAttribute("type", "password");
		await user.click(screen.getByRole("button", { name: "Show passphrase" }));
		expect(field).toHaveAttribute("type", "text");
		await user.click(screen.getByRole("button", { name: "Restore beside current data" }));
		expect(field).toHaveAccessibleDescription("Enter the backup's passphrase.");
		expect(field).toHaveFocus();
		await user.type(field, PASSPHRASE);
		await user.click(screen.getByRole("button", { name: "Restore beside current data" }));
		expect(await screen.findByText(/Nothing was overwritten\. It also holds data from plugins that are off: grading\.$/)).toBeInTheDocument();
		expect(start).toHaveFocus();
	});

	it("returns focus to Restore on Cancel", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		const start = open(/^Restore the backup from/);
		await user.click(start);
		await user.click(screen.getByRole("button", { name: "Cancel" }));
		expect(start).toHaveFocus();
		expect(screen.queryByLabelText("Backup passphrase")).not.toBeInTheDocument();
	});

	it("lists a backup that cannot be restored with the reason and no Restore button", async () => {
		renderSettings({ edit: (s) => (s.backups.recent = [{ id: "torn", takenAt: "2026-12-16T13:00:00Z", bytes: 310_000, problem: "This file is cut short." }]) });
		await ready();
		expect(screen.getByRole("row", { name: /This file is cut short\. 310 KB/ })).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /^Restore the backup from/ })).not.toBeInTheDocument();
	});

	it("says so when nothing is backed up, and when backups cannot be made", async () => {
		const first = renderSettings({ edit: (s) => (s.backups.recent = []) });
		await ready();
		expect(screen.getByText("Never backed up")).toBeInTheDocument();
		expect(screen.queryByRole("table", { name: "Recent backups" })).not.toBeInTheDocument();
		first.unmount();
		renderSettings({ edit: (s) => (s.backups = { location: null, problem: "Set the private data folder first.", recent: [] }) });
		await ready();
		expect(screen.getByRole("group", { name: "Backups cannot be made yet" })).toHaveTextContent("Set the private data folder first.");
		expect(screen.queryByRole("button", { name: "Back up now" })).not.toBeInTheDocument();
	});

	it("has no axe violations with a panel open", async () => {
		const user = userEvent.setup();
		const { container } = renderSettings();
		await ready();
		await user.click(open("Back up now"));
		await user.click(screen.getByRole("button", { name: "Back up" }));
		expect(await axeViolations(container)).toEqual([]);
	});
});

describe("Choosing a course", () => {
	it("shows the workspace alone until one of several courses is chosen", async () => {
		const user = userEvent.setup();
		renderSettings({ url: "/settings?level=course", api: createSampleApi() });
		await ready();
		expect(screen.getByText("Choose a course in the top bar to see and change its own settings.")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Save to Workspace" })).toBeInTheDocument();
		await user.selectOptions(screen.getByRole("combobox", { name: "Course" }), "cs-210");
		expect(await screen.findByRole("button", { name: "Save to CS 210" })).toBeInTheDocument();
	});

	it("picks between terms and sections, keeping focus and each one's edits", async () => {
		const user = userEvent.setup();
		const sample = createSampleApi({ courses: SAMPLE_COURSES.slice(0, 1) });
		const offerings = [
			{ id: "o1", name: "Spring 2027, section 01" },
			{ id: "o2", name: "Spring 2027, section 02" },
		];
		renderSettings({
			url: "/settings?level=offering",
			api: {
				...sample,
				async getSettings(scope) {
					const s = await sample.getSettings(scope);
					const shown = offerings.find((o) => o.id === scope?.offering) ?? offerings[0]!;
					return { ...s, offerings, scope: [...s.scope.slice(0, 2), { level: "offering", ...shown }] };
				},
			},
		});
		await ready();
		await user.click(screen.getByRole("switch", { name: "Time estimates On" }));
		const select = screen.getByRole("combobox", { name: "Term and section" });
		await user.selectOptions(select, "o2");
		expect(await screen.findByRole("button", { name: "Save to Spring 2027, section 02" })).toBeInTheDocument();
		expect(select).toHaveFocus();
		expect(screen.getByRole("switch", { name: "Time estimates On" })).not.toBeChecked();
		await user.selectOptions(select, "o1");
		await waitFor(() => expect(screen.getByRole("switch", { name: "Time estimates On" })).toBeChecked());
	});

	it("shows what the offering runs under, not later changes to the course", async () => {
		renderSettings({ url: "/settings?level=offering", edit: (s) => (s.layers.find((l) => l.level === "course")!.values = { extensionLimit: 9 }) });
		await ready();
		expect(screen.getByRole("spinbutton", { name: "Extension limit Per term" })).toHaveValue(3);
	});
});

describe("States and accessibility", () => {
	it("announces one error with one retry when settings cannot be read, and recovers", async () => {
		const user = userEvent.setup();
		const sample = createSampleApi({ courses: ONE_COURSE });
		let fail = true;
		renderSettings({ api: { ...sample, getSettings: () => (fail ? Promise.reject(new Error("offline")) : sample.getSettings()) } });
		expect(await screen.findByRole("alert")).toHaveTextContent("Settings could not be read. Try again.");
		fail = false;
		await user.click(screen.getByRole("button", { name: "Try again" }));
		await ready();
		expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});

	it("lists workspace files that could not be read", async () => {
		const { container } = renderSettings({ edit: (s) => (s.problems = ["settings.json: is not valid JSON"]) });
		await ready();
		expect(screen.getByRole("group", { name: "A workspace file has a problem" })).toHaveTextContent("settings.json: is not valid JSON");
		expect(await axeViolations(container)).toEqual([]);
	});

	it("gives the server's reason when a save is refused", async () => {
		const user = userEvent.setup();
		const refuse = () => Promise.reject(new ApiError(409, "Nothing was saved, because settings.json has a problem."));
		renderSettings({ api: { ...createSampleApi({ courses: ONE_COURSE }), saveSettings: refuse } });
		await ready();
		await user.click(screen.getByRole("switch", { name: "Time estimates On" }));
		await user.click(screen.getByRole("button", { name: "Save to Workspace" }));
		expect(await screen.findByText("Could not save. Nothing was saved, because settings.json has a problem. Your changes are still here.")).toBeInTheDocument();
		expect(screen.getByRole("switch", { name: "Time estimates On" })).toBeChecked();
	});

	it("has no axe violations", async () => {
		const { container } = renderSettings({ url: "/settings?level=course" });
		await ready();
		expect(await axeViolations(container)).toEqual([]);
	});
});

describe("Focus and announcements", () => {
	const failing = (method: "saveSettings" | "applyPackUpdate") => ({ ...createSampleApi({ courses: ONE_COURSE }), [method]: () => Promise.reject(new Error("offline")) });

	it("keeps unsaved edits when the level changes, and moves focus to the new level", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		const input = () => screen.getByRole("spinbutton", { name: "Extension limit Per term" });
		await user.clear(input());
		await user.type(input(), "7");
		await user.click(screen.getByRole("link", { name: "CS 210" }));
		expect(screen.getByText("CS 210", { selector: "[aria-current]" })).toHaveFocus();
		expect(input()).toHaveValue(3);
		await user.click(screen.getByRole("link", { name: "Workspace" }));
		expect(input()).toHaveValue(7);
	});

	it("moves focus from the pen button to the field it opens", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		await user.click(screen.getByRole("button", { name: "Change private data folder" }));
		expect(screen.getByRole("textbox", { name: "Private data folder Folder" })).toHaveFocus();
	});

	it("moves focus to the row's control after an undo", async () => {
		const user = userEvent.setup();
		renderSettings({ url: "/settings?level=course" });
		await ready();
		await user.click(screen.getByRole("button", { name: "Use the inherited extension limit" }));
		await waitFor(() => expect(screen.getByRole("spinbutton", { name: "Extension limit Per term" })).toHaveFocus());
	});

	it("says so when an undo fails, and keeps focus", async () => {
		const user = userEvent.setup();
		renderSettings({ url: "/settings?level=course", api: failing("saveSettings") });
		await ready();
		const undo = screen.getByRole("button", { name: "Use the inherited extension limit" });
		await user.click(undo);
		expect(await screen.findByText(/^Could not reset Extension limit\./)).toHaveAttribute("role", "status");
		expect(undo).toHaveFocus();
	});

	it("keeps focus on Save while it saves", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		await user.type(screen.getByRole("textbox", { name: "Instructor file prefix Prefix" }), "X");
		const save = screen.getByRole("button", { name: "Save to Workspace" });
		await user.click(save);
		await screen.findByText("Saved to Workspace.");
		expect(save).toHaveFocus();
	});

	it("shows a row with an error even when the search leaves it out", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		const input = screen.getByRole("spinbutton", { name: "Extension limit Per term" });
		await user.clear(input);
		await user.type(input, "12");
		await user.type(screen.getByRole("searchbox"), "prefix");
		await screen.findByText("1 match");
		await user.click(screen.getByRole("button", { name: "Save to Workspace" }));
		await waitFor(() => expect(document.getElementById("setting-extensionLimit")).toBeInTheDocument());
		expect(screen.getByRole("group", { name: "1 value needs fixing" })).toHaveFocus();
	});

	it("moves focus to the institution name when it is empty", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		await user.clear(screen.getByLabelText("Name"));
		await user.click(screen.getByRole("button", { name: "Save institution" }));
		expect(screen.getByLabelText("Name")).toHaveFocus();
	});

	it("returns focus from the pack review, and to the pack after an update", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		const review = screen.getByRole("button", { name: "Review update" });
		await user.click(review);
		await user.click(screen.getByRole("button", { name: "Not now" }));
		expect(review).toHaveFocus();
		await user.click(review);
		await user.click(screen.getByRole("button", { name: "Update to version 4" }));
		await screen.findByText("Example College updated to version 4.");
		expect(screen.getByRole("rowheader", { name: "Example College" })).toHaveFocus();
	});

	it("says so when a pack update fails", async () => {
		const user = userEvent.setup();
		renderSettings({ api: failing("applyPackUpdate") });
		await ready();
		await user.click(screen.getByRole("button", { name: "Review update" }));
		await user.click(screen.getByRole("button", { name: "Update to version 4" }));
		expect(await screen.findByText(/^Could not update Example College\./)).toHaveAttribute("role", "status");
	});
});

describe("Top-bar save status", () => {
	const bar = () => within(screen.getByRole("banner")).getByRole("status");

	it("follows an edit from unsaved to saved, across levels", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		expect(bar()).toHaveTextContent("All changes saved");
		await user.click(screen.getByRole("switch", { name: "Time estimates On" }));
		expect(bar()).toHaveTextContent("Unsaved changes");
		await user.click(screen.getByRole("link", { name: "CS 210" }));
		expect(bar()).toHaveTextContent("Unsaved changes");
		await user.click(screen.getByRole("link", { name: "Workspace" }));
		await user.click(screen.getByRole("button", { name: "Save to Workspace" }));
		await waitFor(() => expect(bar()).toHaveTextContent("All changes saved"));
	});

	it("drops back to saved when an edit is reversed", async () => {
		const user = userEvent.setup();
		renderSettings();
		await ready();
		const name = screen.getByLabelText("Name");
		await user.type(name, "s");
		expect(bar()).toHaveTextContent("Unsaved changes");
		await user.type(name, "{Backspace}");
		expect(bar()).toHaveTextContent("All changes saved");
	});

	it("says a failed save is not saved", async () => {
		const user = userEvent.setup();
		renderSettings({ api: { ...createSampleApi(), saveSettings: () => Promise.reject(new Error("offline")) } });
		await ready();
		await user.click(screen.getByRole("switch", { name: "Time estimates On" }));
		await user.click(screen.getByRole("button", { name: "Save to Workspace" }));
		await waitFor(() => expect(bar()).toHaveTextContent("Not saved"));
	});

	it("shows Not set for an empty folder", async () => {
		renderSettings();
		await ready();
		expect(within(row("Backup folder")).getByText("Not set")).toBeInTheDocument();
	});
});

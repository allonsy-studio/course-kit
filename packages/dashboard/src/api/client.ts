/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { createContext, useContext } from "react";

import { createHttpSettingsApi } from "../pages/settings/api/http.js";
import type { SettingsApi } from "../pages/settings/api/types.js";
import { ValidationError } from "../pages/settings/api/types.js";
import type { Session } from "./session.js";

/** A course the instructor teaches, as the top-bar switcher lists it. */
export interface CourseSummary {
	/** Permanent course ID. */
	id: string;
	/** Short name shown in the switcher, such as "CS 210". */
	shortName: string;
}

/** The three first-run setup forms, in the order Welcome shows them. */
export type SetupStepKey = "details" | "institution" | "course";

/** How far one setup form has got. Done when `filled` reaches `total`. */
export interface SetupStep {
	key: SetupStepKey;
	/** Required fields with a saved value. */
	filled: number;
	/** Required fields in the form. */
	total: number;
}

/** A problem with the workspace that Welcome warns about. */
export interface WorkspaceWarning {
	/** `cloud-sync`: a folder is inside Dropbox, iCloud Drive, OneDrive or similar, which can corrupt the private database. */
	kind: "cloud-sync";
	/** Which folder it is. */
	what: "workspace" | "private-data";
	/** The sync service, such as "Dropbox". */
	service: string;
	/** The folder, as the instructor would recognise it. */
	folder: string;
}

/** What Welcome needs: which settings and course files exist, read by the local server. */
export interface SetupStatus {
	steps: SetupStep[];
	warnings: WorkspaceWarning[];
}

/** One of the instructor's own grade categories. */
export interface GradebookCategory {
	id: string;
	name: string;
	/** Weight in the running grade. */
	percent: number;
}

/** A letter and the lowest percentage that earns it. */
export interface GradeBand {
	letter: string;
	minPercent: number;
}

export interface GradebookStudent {
	/** Enrollment ID. */
	id: string;
	name: string;
	/** Percent earned per category ID. A category with nothing graded is left out; bonus points can take one past 100. */
	percents: Record<string, number>;
}

/** One course's confirmed grades, with the weights and scale in force. */
export interface Gradebook {
	/** In display order. */
	categories: GradebookCategory[];
	bands: GradeBand[];
	/** Students with a running grade under this percentage are flagged. */
	atRiskBelow: number;
	/** In display order. */
	students: GradebookStudent[];
}

/** A page a plugin adds. */
export interface PluginPage {
	/** Address in the app, such as `/plugins/grading/queue`. */
	route: string;
	title: string;
	/** Side-menu group that lists the page; without one, only the plugin links to it. */
	nav?: string;
	/** Address of the page's browser module. */
	module: string;
}

/** Plugins that are on, and their pages. */
export interface ActivePlugins {
	/** Short plugin IDs, such as `grading`. */
	on: string[];
	pages: PluginPage[];
}

/**
 * A plugin page's default export: draws the page in the element it is given, below the heading.
 * It may return a function that runs when the instructor leaves.
 */
export type MountPage = (element: HTMLElement) => void | (() => void);

/**
 * Everything the dashboard reads or writes goes through this interface, so pages never call `fetch` directly and tests and
 * the sample data can stand in for the local server.
 */
export interface DashboardApi extends SettingsApi {
	listCourses(): Promise<CourseSummary[]>;
	getSetupStatus(): Promise<SetupStatus>;
	getPlugins(): Promise<ActivePlugins>;
	/** Missing where there are no grades to read: only the sample data has them until the grading plugin does. */
	getGradebook?(courseId: string): Promise<Gradebook>;
	/** Loads a plugin page's code. */
	loadPluginPage(page: PluginPage): Promise<MountPage>;
}

/** Thrown when the local server refuses a request or does not answer (status 0). Its message is written for the instructor. */
export class ApiError extends Error {
	constructor(
		readonly status: number,
		message: string,
	) {
		super(message);
		this.name = "ApiError";
	}
}

/** What to say after "Could not save.": the server's own reason, or a plain "Try again." */
export const reason = (error: unknown) => (error instanceof ApiError ? error.message : "Try again.");

export interface HttpApiOptions {
	session: Session;
	/** Where the server's API lives. */
	baseUrl?: string;
	/** Injected for tests. */
	fetcher?: typeof fetch;
}

/** Reads and writes through the local dashboard server. */
export function createHttpApi({ session, baseUrl = "/api", fetcher = fetch }: HttpApiOptions): DashboardApi {
	/** Sends JSON; a 422 answer carries field messages and becomes a ValidationError. */
	async function request<T>(method: "GET" | "PUT" | "POST", path: string, body?: unknown): Promise<T> {
		const token = session.token();
		const headers = { Accept: "application/json", ...(token && { Authorization: `Bearer ${token}` }), ...(method !== "GET" && { "Content-Type": "application/json" }) };
		let res: Response;
		try {
			res = await fetcher(`${baseUrl}${path}`, { method, headers, ...(method !== "GET" && { body: JSON.stringify(body ?? {}) }) });
		} catch {
			throw new ApiError(0, "course-kit is not running. Start it again in your terminal, then try again.");
		}
		session.setSignedOut(res.status === 401);
		if (res.status === 204) return undefined as T;
		const answer = (await res.json().catch(() => ({}))) as { error?: string; fields?: Record<string, string> };
		if (res.status === 422 && answer.fields) throw new ValidationError(answer.fields);
		if (!res.ok) throw new ApiError(res.status, answer.error ?? "course-kit gave an answer this page does not understand.");
		return answer as T;
	}
	return {
		listCourses: () => request("GET", "/courses"),
		getSetupStatus: () => request("GET", "/setup"),
		getPlugins: () => request("GET", "/plugins"),
		async loadPluginPage({ module }) {
			const { default: mount } = (await import(/* @vite-ignore */ module)) as { default?: unknown };
			if (typeof mount !== "function") throw new Error(`${module} has no default export to draw the page with.`);
			return mount as MountPage;
		},
		...createHttpSettingsApi(request),
	};
}

export const ApiContext = createContext<DashboardApi | null>(null);

/** The API client for this app; throws outside an `ApiContext` provider. */
export function useApi(): DashboardApi {
	const api = useContext(ApiContext);
	if (!api) {
		throw new Error("useApi needs an ApiContext provider");
	}
	return api;
}

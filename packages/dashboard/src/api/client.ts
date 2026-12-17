/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { createContext, useContext } from "react";

import { createHttpSettingsApi } from "../pages/settings/api/http.js";
import type { SettingsApi } from "../pages/settings/api/types.js";
import { ValidationError } from "../pages/settings/api/types.js";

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
	/** `cloud-sync`: the workspace folder is inside Dropbox, iCloud Drive, OneDrive or similar, which can corrupt the private database. */
	kind: "cloud-sync";
	/** The folder, as the instructor would recognise it. */
	folder: string;
}

/** What Welcome needs: which settings and course files exist, read by the local server. */
export interface SetupStatus {
	steps: SetupStep[];
	warnings: WorkspaceWarning[];
}

/**
 * Everything the dashboard reads or writes goes through this interface, so pages never call `fetch` directly and tests and
 * the sample data can stand in for the local server.
 */
export interface DashboardApi extends SettingsApi {
	listCourses(): Promise<CourseSummary[]>;
	getSetupStatus(): Promise<SetupStatus>;
}

/** Thrown for any non-2xx answer from the local server. */
export class ApiError extends Error {
	constructor(
		readonly status: number,
		message: string,
	) {
		super(message);
		this.name = "ApiError";
	}
}

/**
 * Reads JSON from the local dashboard server.
 * @param baseUrl Where the server's API lives, such as `/api`.
 * @param fetcher Injected for tests.
 */
export function createHttpApi(baseUrl = "/api", fetcher: typeof fetch = fetch): DashboardApi {
	async function get<T>(path: string): Promise<T> {
		const res = await fetcher(`${baseUrl}${path}`, { headers: { Accept: "application/json" } });
		if (!res.ok) {
			throw new ApiError(res.status, `GET ${path} failed with ${res.status}`);
		}
		return (await res.json()) as T;
	}
	/** Sends JSON; a 422 answer carries field messages and becomes a ValidationError. */
	async function request<T>(method: "GET" | "PUT" | "POST", path: string, body?: unknown): Promise<T> {
		if (method === "GET") return get<T>(path);
		const res = await fetcher(`${baseUrl}${path}`, { method, headers: { Accept: "application/json", "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
		if (res.status === 422) throw new ValidationError(((await res.json()) as { fields: Record<string, string> }).fields);
		if (!res.ok) throw new ApiError(res.status, `${method} ${path} failed with ${res.status}`);
		return (res.status === 204 ? undefined : await res.json()) as T;
	}
	return {
		listCourses: () => get<CourseSummary[]>("/courses"),
		getSetupStatus: () => get<SetupStatus>("/setup"),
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

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Backup, SettingsApi, SettingsSnapshot } from "./types.js";

/** Sends a JSON request to the local server and returns the parsed answer. */
export type Request = <T>(method: "GET" | "PUT" | "POST", path: string, body?: unknown) => Promise<T>;

/**
 * Settings endpoints on the local server.
 * @param request The shared JSON request helper.
 */
export function createHttpSettingsApi(request: Request): SettingsApi {
	return {
		getSettings: () => request<SettingsSnapshot>("GET", "/settings"),
		saveSettings: (body) => request<void>("PUT", "/settings", body),
		saveInstitution: (body) => request<void>("PUT", "/settings/institution", body),
		setPluginEnabled: (id, enabled) => request<void>("PUT", `/plugins/${encodeURIComponent(id)}`, { enabled }),
		applyPackUpdate: (id) => request<void>("POST", `/packs/${encodeURIComponent(id)}/update`),
		backUpNow: () => request<Backup>("POST", "/backups"),
		restoreBackup: (id, recoveryKey) => request<{ folder: string }>("POST", `/backups/${encodeURIComponent(id)}/restore`, { recoveryKey }),
	};
}

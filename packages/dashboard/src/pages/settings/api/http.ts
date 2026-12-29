/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { SettingsApi } from "./types.js";

/** Sends a JSON request to the local server and returns the parsed answer. */
export type Request = <T>(method: "GET" | "PUT" | "POST", path: string, body?: unknown) => Promise<T>;

/**
 * Settings endpoints on the local server.
 * @param request The shared JSON request helper.
 */
export function createHttpSettingsApi(request: Request): SettingsApi {
	return {
		getSettings({ course, offering } = {}) {
			const query = new URLSearchParams({ ...(course && { course }), ...(offering && { offering }) }).toString();
			return request("GET", `/settings${query && `?${query}`}`);
		},
		saveSettings: (body) => request("PUT", "/settings", body),
		saveInstitution: (body) => request("PUT", "/settings/institution", body),
		setPluginEnabled: (id, enabled) => request("PUT", `/plugins/${encodeURIComponent(id)}`, { enabled }),
		// The server sends no pack updates until college packs arrive (plan branch 19).
		applyPackUpdate: (id) => request("POST", `/packs/${encodeURIComponent(id)}/update`),
		suggestPassphrase: async () => (await request<{ passphrase: string }>("POST", "/backups/passphrase")).passphrase,
		backUpNow: (passphrase) => request("POST", "/backups", { passphrase }),
		restoreBackup: (id, passphrase) => request("POST", `/backups/${encodeURIComponent(id)}/restore`, { passphrase }),
	};
}

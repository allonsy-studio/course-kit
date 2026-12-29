/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi, type DashboardApi } from "../../../api/client.js";
import type { InstitutionChange, SaveRequest, SettingsScope } from "./types.js";

/**
 * Settings for a course and offering. The last ones stay on the page while others load, so focus is kept.
 * @param scope undefined while the course is not known yet
 */
export function useSettings(scope: SettingsScope | undefined) {
	const api = useApi();
	return useQuery({ queryKey: ["settings", scope?.course, scope?.offering], queryFn: () => api.getSettings(scope), enabled: scope !== undefined, placeholderData: keepPreviousData });
}

/** Wraps a change so everything on screen is read again after it: a plugin changes the menu, and a name shows in several places. */
function useChange<TArgs, TResult>(run: (api: DashboardApi, args: TArgs) => Promise<TResult>) {
	const api = useApi();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (args: TArgs) => run(api, args),
		onSuccess: () => queryClient.invalidateQueries(),
	});
}

export const useSaveSettings = () => useChange((a, r: SaveRequest) => a.saveSettings(r));
export const useSaveInstitution = () => useChange((a, r: InstitutionChange) => a.saveInstitution(r));
export const useSetPluginEnabled = () => useChange((a, r: { id: string; enabled: boolean }) => a.setPluginEnabled(r.id, r.enabled));
export const useApplyPackUpdate = () => useChange((a, id: string) => a.applyPackUpdate(id));
export const useBackUpNow = () => useChange((a, passphrase: string) => a.backUpNow(passphrase));
export const useRestore = () => useChange((a, r: { id: string; passphrase: string }) => a.restoreBackup(r.id, r.passphrase));

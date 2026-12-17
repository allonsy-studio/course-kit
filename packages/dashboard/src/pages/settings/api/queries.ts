/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi, type DashboardApi } from "../../../api/client.js";
import type { Institution, SaveRequest } from "./types.js";

export const SETTINGS_KEY = ["settings"] as const;

export function useSettings() {
	const api = useApi();
	return useQuery({ queryKey: SETTINGS_KEY, queryFn: () => api.getSettings() });
}

/** Wraps an API call so the settings refetch after it succeeds. */
function useSettingsMutation<TArgs, TResult>(run: (api: DashboardApi, args: TArgs) => Promise<TResult>) {
	const api = useApi();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (args: TArgs) => run(api, args),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: SETTINGS_KEY }),
	});
}

export const useSaveSettings = () => useSettingsMutation((a, r: SaveRequest) => a.saveSettings(r));
export const useSaveInstitution = () => useSettingsMutation((a, r: Pick<Institution, "name" | "timezone">) => a.saveInstitution(r));
export const useSetPluginEnabled = () => useSettingsMutation((a, r: { id: string; enabled: boolean }) => a.setPluginEnabled(r.id, r.enabled));
export const useApplyPackUpdate = () => useSettingsMutation((a, id: string) => a.applyPackUpdate(id));
export const useBackUpNow = () => useSettingsMutation<void, Awaited<ReturnType<DashboardApi["backUpNow"]>>>((a) => a.backUpNow());
export const useRestore = () => useSettingsMutation((a, r: { id: string; recoveryKey: string }) => a.restoreBackup(r.id, r.recoveryKey));

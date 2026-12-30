/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { QueryClient, skipToken, useQuery } from "@tanstack/react-query";

import { useApi } from "./client.js";

/** Query client defaults: everything is local, so no retries on focus and one retry on failure. */
export function createQueryClient(): QueryClient {
	return new QueryClient({
		defaultOptions: {
			queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
		},
	});
}

export function useCourses() {
	const api = useApi();
	return useQuery({ queryKey: ["courses"], queryFn: () => api.listCourses() });
}

export function usePlugins() {
	const api = useApi();
	return useQuery({ queryKey: ["plugins"], queryFn: () => api.getPlugins() });
}

export function useSetupStatus() {
	const api = useApi();
	return useQuery({ queryKey: ["setup"], queryFn: () => api.getSetupStatus() });
}

export function useGradebook(courseId: string) {
	const api = useApi();
	return useQuery({ queryKey: ["gradebook", courseId], queryFn: api.getGradebook ? () => api.getGradebook!(courseId) : skipToken });
}

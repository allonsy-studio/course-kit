/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { RouterProvider, type createBrowserRouter } from "react-router";

import { ApiContext, type DashboardApi } from "./api/client.js";
import { CourseScopeProvider } from "./shell/CourseContext.js";
import { SaveStatusProvider } from "./shell/SaveStatus.js";

export interface AppProps {
	api: DashboardApi;
	queryClient: QueryClient;
	router: ReturnType<typeof createBrowserRouter>;
}

/** Providers shared by every page. `main.tsx` and the tests pass their own API, query client and router. */
export function App({ api, queryClient, router }: AppProps) {
	return (
		<ApiContext.Provider value={api}>
			<QueryClientProvider client={queryClient}>
				<CourseScopeProvider>
					<SaveStatusProvider>
						<RouterProvider router={router} />
					</SaveStatusProvider>
				</CourseScopeProvider>
			</QueryClientProvider>
		</ApiContext.Provider>
	);
}

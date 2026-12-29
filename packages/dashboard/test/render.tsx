/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { QueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { createMemoryRouter } from "react-router";

import type { DashboardApi } from "../src/api/client.js";
import { createSampleApi } from "../src/api/sample.js";
import type { Session } from "../src/api/session.js";
import { App } from "../src/App.js";
import { routes } from "../src/routes.js";

/** Renders the whole app at `path` with sample data, or the given API. */
export function renderApp(path = "/", api: DashboardApi = createSampleApi(), session?: Session) {
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	const router = createMemoryRouter(routes, { initialEntries: [path] });
	return { router, ...render(<App api={api} session={session} queryClient={queryClient} router={router} />) };
}

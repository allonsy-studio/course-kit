/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import "@fontsource-variable/instrument-sans";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter } from "react-router";

import { createHttpApi } from "./api/client.js";
import { createQueryClient } from "./api/queries.js";
import { createSampleApi, SAMPLE_SETUP, type SampleSetup } from "./api/sample.js";
import { App } from "./App.js";
import { routes } from "./routes.js";
import "./styles/tokens.css";
import "./styles/base.css";

// Sample data until the local server lands (plan branch 9); `VITE_API=http` reads the real API instead.
// `?sample=fresh|partial|done|cloud-sync` picks Welcome's state; `fresh` also starts with no courses.
const sample = new URLSearchParams(location.search).get("sample") ?? "partial";
const setup = SAMPLE_SETUP[sample as SampleSetup] ?? SAMPLE_SETUP.partial;
const api = import.meta.env.VITE_API === "http" ? createHttpApi() : createSampleApi({ setup, courses: sample === "fresh" ? [] : undefined, delay: 300 });

const root = document.getElementById("root");
if (!root) throw new Error("index.html needs a #root element");

createRoot(root).render(
	<StrictMode>
		<App api={api} queryClient={createQueryClient()} router={createBrowserRouter(routes)} />
	</StrictMode>,
);

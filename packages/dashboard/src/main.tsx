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
import { createSession } from "./api/session.js";
import { App } from "./App.js";
import { routes } from "./routes.js";
import "./styles/tokens.css";
import "./styles/base.css";

const queryClient = createQueryClient();
const session = createSession();

/** Uses the code in a sign-in link, then takes it out of the address and the history. */
async function signIn() {
	const { hash, pathname, search } = location;
	if (!hash.startsWith("#code=")) return;
	history.replaceState(history.state, "", pathname + search);
	if (await session.signIn(hash)) await queryClient.invalidateQueries();
}
// A link pasted into an open tab changes only the hash.
addEventListener("hashchange", () => void signIn());
await signIn();

// Made-up data on the dev server; `VITE_API=http` reads the real one. The build leaves this out.
const useSample = import.meta.env.DEV && import.meta.env.VITE_API !== "http";
const api = useSample ? (await import("./api/dev.js")).createDevApi(location.search) : createHttpApi({ session });

const root = document.getElementById("root");
if (!root) throw new Error("index.html needs a #root element");

createRoot(root).render(
	<StrictMode>
		<App api={api} session={session} queryClient={queryClient} router={createBrowserRouter(routes)} />
	</StrictMode>,
);

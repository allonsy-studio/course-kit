/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";

import { useApi, type PluginPage as Page } from "../../api/client.js";
import { usePlugins } from "../../api/queries.js";
import { LoadingStatus } from "../../shell/LoadingStatus.js";
import { PageHeading } from "../../shell/PageHeading.js";

/** The route for every page a plugin adds. */
export function PluginPage() {
	const { pathname } = useLocation();
	const plugins = usePlugins();
	const page = plugins.data?.pages.find((p) => p.route === pathname);
	if (page) return <MountedPage key={page.module} page={page} />;
	if (plugins.isPending) return <LoadingStatus text="Loading the page…" />;
	return (
		<>
			<PageHeading title="Page not found" lede="No plugin that is on has this page." />
			<p>
				<Link to="/settings">See your plugins in Settings</Link>
			</p>
		</>
	);
}

/** Hands an empty element to the plugin's code, which React then leaves alone. */
function MountedPage({ page }: { page: Page }) {
	const api = useApi();
	const ref = useRef<HTMLDivElement>(null);
	const [state, setState] = useState<"loading" | "shown" | "failed">("loading");

	useEffect(() => {
		// A fresh element each time, so a page that is mounted twice never draws over itself.
		const element = document.createElement("div");
		ref.current?.append(element);
		let left = false;
		let cleanUp: void | (() => void);
		api.loadPluginPage(page)
			.then((mount) => {
				if (left) return;
				cleanUp = mount(element);
				setState("shown");
			})
			.catch((error: unknown) => {
				console.error(error);
				element.remove();
				if (!left) setState("failed");
			});
		return () => {
			left = true;
			if (typeof cleanUp === "function") cleanUp();
			element.remove();
		};
	}, [api, page]);

	return (
		<>
			<PageHeading title={page.title} />
			{state === "loading" && <LoadingStatus text="Loading the page…" />}
			{state === "failed" && (
				<div role="alert" className="ck-callout ck-callout--error">
					<p>This page could not be shown, because its plugin has a problem. Reload to try again, or update the plugin. The rest of course-kit is not affected.</p>
				</div>
			)}
			<div ref={ref} />
		</>
	);
}

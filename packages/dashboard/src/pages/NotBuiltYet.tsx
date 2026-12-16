/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { Link } from "react-router";

import { PageHeading } from "../shell/PageHeading.js";

/** Stand-in for a page a later 1.x branch builds, so every menu entry and link already goes somewhere. */
export function NotBuiltYet({ title }: { title: string }) {
	return (
		<>
			<PageHeading title={title} lede="This page is not built yet. It arrives in a later 1.x branch." />
			<p>
				<Link to="/">Back to the start</Link>
			</p>
		</>
	);
}

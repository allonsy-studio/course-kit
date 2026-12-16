/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { usePageTitle } from "./page.js";

export interface PageHeadingProps {
	title: string;
	/** One line under the title saying what the page is for. */
	lede?: string;
}

/** The page's single h1, which also sets the document title. */
export function PageHeading({ title, lede }: PageHeadingProps) {
	usePageTitle(title);
	return (
		<div className="ck-page-heading">
			<h1>{title}</h1>
			{lede && <p>{lede}</p>}
		</div>
	);
}

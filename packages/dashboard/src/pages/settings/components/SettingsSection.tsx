/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { ReactNode } from "react";

interface SettingsSectionProps {
	id: string;
	title: string;
	summary: ReactNode;
	children: ReactNode;
}

/** One banded section of the Settings page; a landmark named by its heading. */
export function SettingsSection({ id, title, summary, children }: SettingsSectionProps) {
	return (
		<section id={id} aria-labelledby={`${id}-h`} className="ck-section">
			<h2 id={`${id}-h`} tabIndex={-1} className="ck-section__title">
				{title}
			</h2>
			<div className="ck-section__body">
				<p className="ck-hint">{summary}</p>
				{children}
			</div>
		</section>
	);
}

/** Placeholder rows while a section loads. */
export function SectionSkeleton() {
	return (
		<div className="ck-skeleton" aria-hidden="true">
			<span />
			<span />
			<span />
		</div>
	);
}

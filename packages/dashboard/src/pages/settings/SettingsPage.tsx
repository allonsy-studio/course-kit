/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useDeferredValue, useState } from "react";
import type { MouseEvent } from "react";
import { useSearchParams } from "react-router";
import { reason } from "../../api/client.js";
import { useCourses } from "../../api/queries.js";
import { useCourseScope } from "../../shell/CourseContext.js";
import { LoadingStatus } from "../../shell/LoadingStatus.js";
import { PageHeading } from "../../shell/PageHeading.js";
import { focusPageHeading } from "../../shell/RouteFocus.js";
import { useSettings } from "./api/queries.js";
import { Icon } from "./components/Icon.js";
import { ScopeBreadcrumbs } from "./components/ScopeBreadcrumbs.js";
import { SectionSkeleton, SettingsSection } from "./components/SettingsSection.js";
import { BackupsSection, backupsMatch, formatDateTime } from "./sections/BackupsSection.js";
import { GeneralSection, generalRows, hasEdits, NO_EDITS, rowMatches, type GeneralEdits } from "./sections/GeneralSection.js";
import { InstitutionSection, lmsMatches, nameMatches, termMatches, timezoneMatches } from "./sections/InstitutionSection.js";
import { PluginsSection, packMatches, pluginMatches } from "./sections/PluginsSection.js";
import type { SettingsSnapshot } from "./api/types.js";
import type { EditableLevel } from "./model/types.js";
import "./settings.css";

const SECTIONS = [
	{ id: "general", title: "General" },
	{ id: "institution", title: "Institution" },
	{ id: "plugins", title: "Plugins & college packs" },
	{ id: "backups", title: "Backups & restore" },
] as const;

const EDITABLE: EditableLevel[] = ["instructor", "course", "offering"];

/** Counts what the search shows across every section. */
export function countMatches(snapshot: SettingsSnapshot, level: EditableLevel, query: string): number {
	const { institution } = snapshot;
	return (
		generalRows(snapshot, level).filter((r) => rowMatches(query, r)).length +
		Number(nameMatches(query)) +
		Number(timezoneMatches(query)) +
		institution.lms.filter((l) => lmsMatches(query, l)).length +
		institution.terms.filter((t) => termMatches(query, t)).length +
		snapshot.plugins.filter((p) => pluginMatches(query, p)).length +
		snapshot.packs.filter((p) => packMatches(query, p)).length +
		(backupsMatch(query) ? 1 : 0)
	);
}

/** One long page for every configuration, reached from the gear in the top bar. */
export function SettingsPage() {
	const [params] = useSearchParams();
	const requested = params.get("level") as EditableLevel | null;
	const [query, setQuery] = useState("");
	/** By workspace, course or offering ID. */
	const [edits, setEdits] = useState<Record<string, GeneralEdits>>({});
	/** The term and section picked for each course; without one the server picks. */
	const [picked, setPicked] = useState<Record<string, string>>({});
	const deferred = useDeferredValue(query.trim());
	const courses = useCourses();
	const { scope } = useCourseScope();
	const course = scope === "all" ? (courses.data?.length === 1 ? courses.data[0]!.id : undefined) : scope;
	const { data, isPending, isError, error, refetch } = useSettings(courses.isPending ? undefined : { course, offering: course && picked[course] });
	// A level the chosen course does not have, such as an offering before the first one, falls back to the workspace.
	const target = data?.scope.find((s) => s.level === requested && EDITABLE.includes(s.level)) ?? data?.scope[0];
	const level = target?.level ?? "instructor";

	const jump = (id: string) => (event: MouseEvent<HTMLAnchorElement>) => {
		event.preventDefault();
		document.getElementById(`${id}-h`)?.focus();
	};

	const hrefFor = (l: EditableLevel) => (l === "instructor" ? "?" : `?level=${l}`);
	const count = data && deferred ? countMatches(data, level, deferred) : null;
	const lastBackup = data?.backups.recent[0];

	const body = (id: (typeof SECTIONS)[number]["id"]) => {
		if (!data || !target) return <SectionSkeleton />;
		switch (id) {
			case "general":
				return (
					<>
						<ScopeBreadcrumbs crumbs={data.scope} current={level} hrefFor={hrefFor} />
						{data.scope.length === 1 && (courses.data?.length ?? 0) > 1 && <p className="ck-hint">Choose a course in the top bar to see and change its own settings.</p>}
						{course && level === "offering" && data.offerings.length > 1 && (
							<div className="ck-field">
								<label htmlFor="settings-offering" className="ck-field__label">
									Term and section
								</label>
								<select id="settings-offering" className="ck-select" value={target.id} onChange={(e) => setPicked({ ...picked, [course]: e.currentTarget.value })}>
									{data.offerings.map((o) => (
										<option key={o.id} value={o.id}>
											{o.name}
										</option>
									))}
								</select>
							</div>
						)}
						<GeneralSection key={target.id} snapshot={data} target={target} query={deferred} edits={edits[target.id] ?? NO_EDITS} dirty={Object.values(edits).some(hasEdits)} onEdits={(update) => setEdits((all) => ({ ...all, [target.id]: update(all[target.id] ?? NO_EDITS) }))} />
					</>
				);
			case "institution":
				return <InstitutionSection institution={data.institution} count={data.institutionCount} timezones={data.timezones} query={deferred} />;
			case "plugins":
				return <PluginsSection plugins={data.plugins} packs={data.packs} query={deferred} />;
			case "backups":
				return backupsMatch(deferred) ? <BackupsSection backups={data.backups} timezone={data.institution.timezone} /> : <p className="ck-empty">Nothing in Backups matches “{deferred}”.</p>;
		}
	};

	const summaries: Record<(typeof SECTIONS)[number]["id"], string> = {
		general: "Every core and plugin setting, and where each value comes from.",
		institution: data?.institution.id ? `${data.institution.name}: details shared by every course you teach here.` : "Details shared by every course you teach here.",
		plugins: "What is installed and on, and where it came from.",
		backups: lastBackup && data ? `Your last backup was ${formatDateTime(lastBackup.takenAt, data.institution.timezone)}.` : "Encrypted copies of your private data. Your courses are kept by their own repos.",
	};

	// The error gives way to the skeletons at once, so focus moves before the button goes.
	const onRetry = () => {
		focusPageHeading();
		void refetch();
	};

	if (isError && !data)
		return (
			<div className="ck-settings">
				<PageHeading title="Settings" />
				<div role="alert" className="ck-callout ck-callout--error">
					<p>Settings could not be read. {reason(error)}</p>
					<button type="button" className="ck-button" onClick={onRetry}>
						Try again
					</button>
				</div>
			</div>
		);

	return (
		<div className="ck-settings">
			<PageHeading title="Settings" lede="Everything you can configure, one section each. Long by design: jump or search." />
			<div className="ck-settings__tools">
				<nav aria-label="On this page" className="ck-jump">
					<span className="ck-hint">On this page:</span>
					<ul>
						{SECTIONS.map((s) => (
							<li key={s.id}>
								<a href={`#${s.id}`} onClick={jump(s.id)}>
									{s.title}
								</a>
							</li>
						))}
					</ul>
				</nav>
				<div role="search" className="ck-search">
					<div className="ck-field">
						<label htmlFor="settings-search" className="ck-field__label">
							Search settings
						</label>
						<input id="settings-search" type="search" value={query} aria-describedby="settings-search-count" onChange={(e) => setQuery(e.currentTarget.value)} />
					</div>
					<p id="settings-search-count" className="ck-hint" role="status">
						{count === null ? "" : count === 1 ? "1 match" : `${count} matches`}
					</p>
				</div>
			</div>
			{isPending && <LoadingStatus text="Loading settings…" />}
			{data && data.problems.length > 0 && (
				<div className="ck-callout ck-callout--error" role="group" aria-labelledby="workspace-problems-h">
					<h2 id="workspace-problems-h">
						<Icon name="alert" /> {data.problems.length === 1 ? "A workspace file has a problem" : `Workspace files have ${data.problems.length} problems`}
					</h2>
					<p>Settings from these files may be missing below. Nothing is saved to a file until it can be read again.</p>
					<ul>
						{data.problems.map((problem) => (
							<li key={problem}>{problem}</li>
						))}
					</ul>
				</div>
			)}
			{SECTIONS.map((s) => (
				<SettingsSection key={s.id} id={s.id} title={s.title} summary={summaries[s.id]}>
					{body(s.id)}
				</SettingsSection>
			))}
		</div>
	);
}

export default SettingsPage;

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { BusyButton } from "../../../shell/BusyButton.js";
import { useReportSaveState } from "../../../shell/SaveStatus.js";
import { matches } from "../model/search.js";
import { ValidationError } from "../api/types.js";
import { reason } from "../../../api/client.js";
import { useSaveInstitution } from "../api/queries.js";
import { TableScroll } from "../../../shell/TableScroll.js";
import { Icon } from "../components/Icon.js";
import type { Institution, InstitutionLms, Term } from "../api/types.js";

/** Formats an ISO date as "11 Jan 2027". */
export const formatDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export const lmsMatches = (query: string, lms: InstitutionLms) => matches(query, "LMS learning management system", lms.name, lms.deprecated ? "deprecated" : "active");
export const termMatches = (query: string, term: Term) => matches(query, "term dates holidays", term.name);
export const nameMatches = (query: string) => matches(query, "institution name");
export const timezoneMatches = (query: string) => matches(query, "time zone timezone");

interface InstitutionSectionProps {
	institution: Institution;
	/** How many institutions the workspace has. */
	count: number;
	timezones: string[];
	query: string;
}

/** Unsaved edits to one institution. */
interface InstitutionEdits {
	name?: string;
	timezone?: string;
	errors?: Record<string, string>;
}

/** Key for the edits to an institution that is not added yet. */
const NEW = "new";

/** Details shared by every course taught at the institution. */
export function InstitutionSection({ institution, count, timezones, query }: InstitutionSectionProps) {
	// Kept per institution, so a course at another one does not take these edits.
	const [all, setAll] = useState<Record<string, InstitutionEdits>>({});
	const key = institution.id ?? NEW;
	const edits = all[key] ?? {};
	const edit = (change: InstitutionEdits) => setAll((e) => ({ ...e, [key]: { ...e[key], ...change } }));
	const { name = institution.name, timezone = institution.timezone, errors = {} } = edits;
	const [status, setStatus] = useState("");
	const nameRef = useRef<HTMLInputElement>(null);
	const zoneRef = useRef<HTMLSelectElement>(null);
	/** Shows the messages first, so they are read as the first field with one takes focus. */
	const showErrors = (found: Record<string, string>) => {
		flushSync(() => edit({ errors: found }));
		(found.name ? nameRef : zoneRef).current?.focus();
	};
	const save = useSaveInstitution();
	const dirty = name !== institution.name || timezone !== institution.timezone;
	const failed = save.isError && !(save.error instanceof ValidationError);
	useReportSaveState("institution", save.isPending ? "saving" : !dirty ? "saved" : failed ? "failed" : "unsaved");
	const lms = institution.lms.filter((l) => lmsMatches(query, l));
	const terms = institution.terms.filter((t) => termMatches(query, t));
	const showName = nameMatches(query);
	const showZone = timezoneMatches(query);

	const onSave = async () => {
		setStatus("");
		if (!name.trim()) {
			showErrors({ name: "Enter the institution name." });
			return;
		}
		edit({ errors: {} });
		try {
			await save.mutateAsync({ id: institution.id, name: name.trim(), timezone });
			setAll((e) => ({ ...e, [key]: {} }));
			setStatus(institution.id ? "Institution saved." : "Institution added.");
		} catch (error) {
			if (error instanceof ValidationError) showErrors(error.fields);
			else setStatus(`Could not save. ${reason(error)} Your changes are still here.`);
		}
	};

	const nothing = !showName && !showZone && !lms.length && !terms.length;
	return (
		<>
			{count > 1 && <p className="ck-hint">You teach at {count} institutions. Choose a course in the top bar to see the one it belongs to.</p>}
			{!institution.id && <p>No institution yet. Add the first one here.</p>}
			{(showName || showZone) && (
				<div className="ck-grid-2">
					{showName && (
						<div className="ck-field">
							<label htmlFor="inst-name" className="ck-field__label">
								Name
							</label>
							<input ref={nameRef} id="inst-name" type="text" value={name} autoComplete="organization" aria-invalid={errors.name ? true : undefined} aria-describedby={errors.name ? "inst-name-error" : undefined} onChange={(e) => edit({ name: e.currentTarget.value })} />
							{errors.name && (
								<p id="inst-name-error" className="ck-error">
									<Icon name="alert" size={16} /> {errors.name}
								</p>
							)}
						</div>
					)}
					{showZone && (
						<div className="ck-field">
							<label htmlFor="inst-tz" className="ck-field__label">
								Time zone
							</label>
							<select ref={zoneRef} id="inst-tz" className="ck-select" value={timezone} aria-invalid={errors.timezone ? true : undefined} aria-describedby={errors.timezone ? "inst-tz-error" : undefined} onChange={(e) => edit({ timezone: e.currentTarget.value })}>
								{timezones.map((tz) => (
									<option key={tz}>{tz}</option>
								))}
							</select>
							{errors.timezone && (
								<p id="inst-tz-error" className="ck-error">
									<Icon name="alert" size={16} /> {errors.timezone}
								</p>
							)}
						</div>
					)}
				</div>
			)}
			{lms.length > 0 && (
				<TableScroll label="Learning management systems">
					<table className="ck-table">
						<caption>Learning management systems</caption>
						<thead>
							<tr>
								<th scope="col">LMS</th>
								<th scope="col">Default</th>
								<th scope="col">Terms</th>
								<th scope="col">Status</th>
							</tr>
						</thead>
						<tbody>
							{lms.map((l) => (
								<tr key={l.id}>
									<th scope="row">{l.name}</th>
									<td>{l.isDefault ? "Yes" : "No"}</td>
									<td>{l.firstTerm ? `${l.firstTerm} onward` : l.lastTerm ? `To ${l.lastTerm}` : "All"}</td>
									<td>
										{l.deprecated ? (
											<span className="ck-inline">
												<Icon name="alert" size={16} /> Deprecated{l.deprecatedOn && ` ${formatDate(l.deprecatedOn)}`}
											</span>
										) : (
											"Active"
										)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</TableScroll>
			)}
			{terms.length > 0 && (
				<TableScroll label="Terms">
					<table className="ck-table">
						<caption>Terms</caption>
						<thead>
							<tr>
								<th scope="col">Term</th>
								<th scope="col">Starts</th>
								<th scope="col">Ends</th>
								<th scope="col">Holidays</th>
							</tr>
						</thead>
						<tbody>
							{terms.map((t) => (
								<tr key={t.id}>
									<th scope="row">{t.name}</th>
									<td>{formatDate(t.startsOn)}</td>
									<td>{formatDate(t.endsOn)}</td>
									<td>{t.holidays}</td>
								</tr>
							))}
						</tbody>
					</table>
				</TableScroll>
			)}
			{nothing && <p className="ck-empty">Nothing in Institution matches “{query}”.</p>}
			{institution.pack && (
				<p className="ck-hint">
					Installed from {institution.pack.name}. {institution.pack.locks.length > 0 && `Locked by the pack: ${institution.pack.locks.join(", ")}.`}
				</p>
			)}
			{(showName || showZone) && (
				<div className="ck-actions">
					<p className="ck-status" role="status">
						{status}
					</p>
					<BusyButton className="ck-button ck-button--primary" onClick={onSave} busy={save.isPending}>
						{save.isPending ? "Saving…" : institution.id ? "Save institution" : "Add institution"}
					</BusyButton>
				</div>
			)}
		</>
	);
}

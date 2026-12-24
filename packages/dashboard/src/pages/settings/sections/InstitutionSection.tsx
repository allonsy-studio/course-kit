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
import { useSaveInstitution } from "../api/queries.js";
import { TableScroll } from "../components/TableScroll.js";
import { Icon } from "../components/Icon.js";
import type { Institution, InstitutionLms, Term } from "../api/types.js";

/** Formats an ISO date as "11 Jan 2027". */
export const formatDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export const lmsMatches = (query: string, lms: InstitutionLms) => matches(query, "LMS learning management system", lms.name, lms.deprecatedOn ? "deprecated" : "active");
export const termMatches = (query: string, term: Term) => matches(query, "term dates holidays", term.name);
export const nameMatches = (query: string) => matches(query, "institution name");
export const timezoneMatches = (query: string) => matches(query, "time zone timezone");

interface InstitutionSectionProps {
	institution: Institution;
	timezones: string[];
	query: string;
}

/** Details shared by every course taught at the institution. */
export function InstitutionSection({ institution, timezones, query }: InstitutionSectionProps) {
	const [name, setName] = useState(institution.name);
	const [timezone, setTimezone] = useState(institution.timezone);
	const [error, setError] = useState("");
	const [status, setStatus] = useState("");
	const nameRef = useRef<HTMLInputElement>(null);
	/** Shows the message first, so it is read as the field takes focus. */
	const showError = (message: string) => {
		flushSync(() => setError(message));
		nameRef.current?.focus();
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
			showError("Enter the institution name.");
			return;
		}
		setError("");
		try {
			await save.mutateAsync({ name: name.trim(), timezone });
			setStatus("Institution saved.");
		} catch (e) {
			if (e instanceof ValidationError) showError(e.fields.name ?? e.message);
			else setStatus("Could not save. Your changes are still here; try again.");
		}
	};

	const nothing = !showName && !showZone && !lms.length && !terms.length;
	return (
		<>
			{(showName || showZone) && (
				<div className="ck-grid-2">
					{showName && (
						<div className="ck-field">
							<label htmlFor="inst-name" className="ck-field__label">
								Name
							</label>
							<input ref={nameRef} id="inst-name" type="text" value={name} autoComplete="organization" aria-invalid={error ? true : undefined} aria-describedby={error ? "inst-name-error" : undefined} onChange={(e) => setName(e.currentTarget.value)} />
							{error && (
								<p id="inst-name-error" className="ck-error">
									<Icon name="alert" size={16} /> {error}
								</p>
							)}
						</div>
					)}
					{showZone && (
						<div className="ck-field">
							<label htmlFor="inst-tz" className="ck-field__label">
								Time zone
							</label>
							<select id="inst-tz" className="ck-select" value={timezone} onChange={(e) => setTimezone(e.currentTarget.value)}>
								{timezones.map((tz) => (
									<option key={tz}>{tz}</option>
								))}
							</select>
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
										{l.deprecatedOn ? (
											<span className="ck-inline">
												<Icon name="alert" size={16} /> Deprecated {formatDate(l.deprecatedOn)}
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
					Installed from {institution.pack.name}. Locked by the pack: {institution.pack.locks.join(", ")}.
				</p>
			)}
			{(showName || showZone) && (
				<div className="ck-actions">
					<p className="ck-status" role="status">
						{status}
					</p>
					<BusyButton className="ck-button ck-button--primary" onClick={onSave} busy={save.isPending}>
						{save.isPending ? "Saving…" : "Save institution"}
					</BusyButton>
				</div>
			)}
		</>
	);
}

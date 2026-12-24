/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router";
import { BusyButton } from "../../../shell/BusyButton.js";
import { matches } from "../model/search.js";
import { ValidationError } from "../api/types.js";
import { useBackUpNow, useRestore } from "../api/queries.js";
import { TableScroll } from "../components/TableScroll.js";
import { Icon } from "../components/Icon.js";
import type { Backup, BackupState } from "../api/types.js";

/** Formats an ISO date-time as "16 Dec 2026, 08:00" in the given time zone. */
export const formatDateTime = (iso: string, timeZone: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });

export const backupsMatch = (query: string) => matches(query, "backups backup restore recovery key location");

interface BackupsSectionProps {
	backups: BackupState;
	timezone: string;
}

/** Backup status, Back up now, and restore beside newer data. */
export function BackupsSection({ backups, timezone }: BackupsSectionProps) {
	const backUp = useBackUpNow();
	const restore = useRestore();
	const [status, setStatus] = useState("");
	const [restoring, setRestoring] = useState<Backup | null>(null);
	const [key, setKey] = useState("");
	const [reveal, setReveal] = useState(false);
	const [keyError, setKeyError] = useState("");

	const keyRef = useRef<HTMLInputElement>(null);

	/** Shows the message first, so it is read as the field takes focus. */
	const showKeyError = (message: string) => {
		flushSync(() => setKeyError(message));
		keyRef.current?.focus();
	};

	/** Closes the restore panel and returns focus to the button that opened it. */
	const closeRestore = () => {
		if (restoring) document.getElementById(`restore-${restoring.id}`)?.focus();
		setRestoring(null);
	};

	const onBackUp = async () => {
		setStatus("Backing up…");
		try {
			const b = await backUp.mutateAsync();
			setStatus(`Backup finished at ${formatDateTime(b.takenAt, timezone)}.`);
		} catch {
			setStatus("Backup failed. Your data is unchanged; try again.");
		}
	};

	const onRestore = async () => {
		if (!restoring) return;
		if (!key.trim()) {
			showKeyError("Enter your recovery key.");
			return;
		}
		setKeyError("");
		try {
			const { folder } = await restore.mutateAsync({ id: restoring.id, recoveryKey: key });
			closeRestore();
			setKey("");
			setStatus(`Restored beside your current data, in ${folder}. Nothing was overwritten.`);
		} catch (e) {
			if (e instanceof ValidationError) showKeyError(e.fields.recoveryKey ?? e.message);
			else setStatus("Restore failed. Your current data is unchanged.");
		}
	};

	if (!backups.location) {
		return (
			<div className="ck-callout ck-callout--warn" role="group" aria-labelledby="bak-never-h">
				<h3 id="bak-never-h">
					<Icon name="alert" /> Never backed up
				</h3>
				<p>Choose a place away from your live data, ideally another drive.</p>
				<div className="ck-actions">
					<Link className="ck-button ck-button--primary" to="/workflows">
						Set up backups
					</Link>
				</div>
			</div>
		);
	}

	return (
		<>
			<div className="ck-box ck-inline ck-inline--spread">
				<div>
					<p className="ck-row__label">
						{backups.automatic ? (
							<>
								<Icon name="check" size={16} /> Automatic backups on
							</>
						) : (
							"Automatic backups off"
						)}
					</p>
					<p className="ck-hint">
						{backups.schedule}, encrypted, to <code>{backups.location}</code>. Keeps {backups.keep}.
					</p>
				</div>
				<BusyButton className="ck-button ck-button--primary" onClick={onBackUp} busy={backUp.isPending}>
					Back up now
				</BusyButton>
			</div>
			<TableScroll label="Recent backups">
				<table className="ck-table">
					<caption>Recent backups</caption>
					<thead>
						<tr>
							<th scope="col">Backup</th>
							<th scope="col">Size</th>
							<th scope="col">
								<span className="ck-visually-hidden">Actions</span>
							</th>
						</tr>
					</thead>
					<tbody>
						{backups.recent.map((b) => {
							const when = formatDateTime(b.takenAt, timezone);
							return (
								<tr key={b.id}>
									<th scope="row">{when}</th>
									<td>{b.sizeMb} MB</td>
									<td className="ck-cell-actions">
										<button type="button" id={`restore-${b.id}`} className="ck-button" aria-label={`Restore the backup from ${when}`} aria-expanded={restoring?.id === b.id} aria-controls="restore-panel" onClick={() => setRestoring(restoring?.id === b.id ? null : b)}>
											Restore
										</button>
									</td>
								</tr>
							);
						})}
					</tbody>
				</table>
			</TableScroll>
			{restoring && (
				<div id="restore-panel" className="ck-callout" role="group" aria-labelledby="restore-h">
					<h3 id="restore-h">Restore the backup from {formatDateTime(restoring.takenAt, timezone)}</h3>
					<p>The restored copy goes beside your current data so you can compare. Nothing is overwritten.</p>
					<div className="ck-field">
						<label htmlFor="recovery-key" className="ck-field__label">
							Recovery key
						</label>
						<span className="ck-inline">
							<input ref={keyRef} id="recovery-key" type={reveal ? "text" : "password"} autoComplete="off" spellCheck={false} value={key} aria-invalid={keyError ? true : undefined} aria-describedby={keyError ? "recovery-key-error" : undefined} onChange={(e) => setKey(e.currentTarget.value)} />
							<button type="button" className="ck-button" aria-pressed={reveal} onClick={() => setReveal(!reveal)}>
								<Icon name="eye" size={16} /> Show key
							</button>
						</span>
						{keyError && (
							<p id="recovery-key-error" className="ck-error">
								<Icon name="alert" size={16} /> {keyError}
							</p>
						)}
					</div>
					<div className="ck-actions">
						<button type="button" className="ck-button" onClick={closeRestore}>
							Cancel
						</button>
						<BusyButton className="ck-button ck-button--primary" onClick={onRestore} busy={restore.isPending}>
							Restore beside current data
						</BusyButton>
					</div>
				</div>
			)}
			<p className="ck-status" role="status">
				{status}
			</p>
		</>
	);
}

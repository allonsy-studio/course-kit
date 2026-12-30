/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { reason, useApi } from "../../../api/client.js";
import { BusyButton } from "../../../shell/BusyButton.js";
import { matches } from "../model/search.js";
import { ValidationError } from "../api/types.js";
import { useBackUpNow, useRestore } from "../api/queries.js";
import { PassphraseField } from "../components/PassphraseField.js";
import { TableScroll } from "../../../shell/TableScroll.js";
import { Icon } from "../components/Icon.js";
import type { Backup, BackupResult, BackupState, RestoreResult } from "../api/types.js";

/** Formats an ISO date-time as "16 Dec 2026, 08:00" in the given time zone. */
export const formatDateTime = (iso: string, timeZone: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });

/** Formats a file size as "42 MB" or "310 KB". */
export function formatBytes(bytes: number): string {
	const [size, unit] = bytes >= 1e9 ? [bytes / 1e9, "GB"] : bytes >= 1e6 ? [bytes / 1e6, "MB"] : [bytes / 1e3, "KB"];
	return `${size.toLocaleString("en-US", { maximumFractionDigits: size < 10 ? 1 : 0 })} ${unit}`;
}

export const backupsMatch = (query: string) => matches(query, "backups backup restore passphrase location");

/** What happened, and anything the instructor should look at. */
function backUpText({ backup, check, skipped }: BackupResult, timezone: string): string {
	return [
		`Backup finished at ${formatDateTime(backup.takenAt, timezone)}.`,
		backup.damaged && "Your private database is damaged, so only the student files in this backup can be restored. Restore an earlier backup to get the database back.",
		check?.errors && `The data check found ${check.errors === 1 ? "1 problem" : `${check.errors} problems`} in your private data.`,
		skipped.length > 0 && `Not copied, because they are links and not files: ${skipped.join(", ")}.`,
	]
		.filter(Boolean)
		.join(" ");
}

function restoreText({ folder, filesOnly, pluginsOff }: RestoreResult): string {
	return [
		`Restored beside your current data, in ${folder}. Nothing was overwritten.`,
		filesOnly && "This backup was made from a damaged database, so only its student files were restored.",
		pluginsOff.length > 0 && `It also holds data from plugins that are off: ${pluginsOff.join(", ")}.`,
	]
		.filter(Boolean)
		.join(" ");
}

interface BackupsSectionProps {
	backups: BackupState;
	timezone: string;
}

/** Back up now, and restore beside newer data. */
export function BackupsSection({ backups, timezone }: BackupsSectionProps) {
	const [status, setStatus] = useState("");
	const [open, setOpen] = useState<"new" | Backup | null>(null);
	const restoring = open === "new" ? null : open;

	/** Returns focus to the button that opened the panel, then closes it. */
	const close = () => {
		document.getElementById(restoring ? `restore-${restoring.id}` : "back-up-now")?.focus();
		setOpen(null);
	};
	const finish = (message: string) => {
		close();
		setStatus(message);
	};
	const toggle = (panel: "new" | Backup) => {
		setStatus("");
		setOpen(open === panel ? null : panel);
	};

	if (!backups.location)
		return (
			<div className="ck-callout ck-callout--warn" role="group" aria-labelledby="bak-off-h">
				<h3 id="bak-off-h">
					<Icon name="alert" /> Backups cannot be made yet
				</h3>
				<p>{backups.problem}</p>
			</div>
		);

	return (
		<>
			{backups.problem && (
				<div className="ck-callout ck-callout--warn" role="group" aria-labelledby="bak-problem-h">
					<h3 id="bak-problem-h">
						<Icon name="alert" /> The backup folder has a problem
					</h3>
					<p>{backups.problem}</p>
				</div>
			)}
			<div className="ck-box ck-inline ck-inline--spread">
				<div>
					<p className="ck-row__label">
						{backups.recent.length || backups.problem ? (
							"Back up when you like"
						) : (
							<>
								<Icon name="alert" size={16} /> Never backed up
							</>
						)}
					</p>
					<p className="ck-hint">
						Encrypted, to <code>{backups.location}</code>. Another drive is safest: set the backup folder in General.
					</p>
				</div>
				<button type="button" id="back-up-now" className="ck-button ck-button--primary" aria-expanded={open === "new"} aria-controls="backup-panel" onClick={() => toggle("new")}>
					Back up now
				</button>
			</div>
			{open === "new" && <BackUpPanel onClose={close} onDone={(result) => finish(backUpText(result, timezone))} onFail={setStatus} />}
			{backups.recent.length > 0 && (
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
								const note = b.problem ?? (b.damaged ? "Only its student files can be restored." : undefined);
								return (
									<tr key={b.id}>
										<th scope="row">
											{when}
											{note && (
												<p className="ck-error">
													<Icon name="alert" size={16} /> {note}
												</p>
											)}
										</th>
										<td>{formatBytes(b.bytes)}</td>
										<td className="ck-cell-actions">
											{!b.problem && (
												<button type="button" id={`restore-${b.id}`} className="ck-button" aria-label={`Restore the backup from ${when}`} aria-expanded={restoring?.id === b.id} aria-controls="restore-panel" onClick={() => toggle(restoring?.id === b.id ? restoring : b)}>
													Restore
												</button>
											)}
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</TableScroll>
			)}
			{restoring && <RestorePanel key={restoring.id} backup={restoring} when={formatDateTime(restoring.takenAt, timezone)} onClose={close} onDone={(result) => finish(restoreText(result))} onFail={setStatus} />}
			<p className="ck-status" role="status">
				{status}
			</p>
		</>
	);
}

interface PanelProps<TResult> {
	onClose: () => void;
	onDone: (result: TResult) => void;
	/** Reports a failure that is not about the passphrase. */
	onFail: (message: string) => void;
}

/** Asks for a passphrase, then backs up. */
function BackUpPanel({ onClose, onDone, onFail }: PanelProps<BackupResult>) {
	const api = useApi();
	const backUp = useBackUpNow();
	const [passphrase, setPassphrase] = useState("");
	const [again, setAgain] = useState("");
	const [reveal, setReveal] = useState(false);
	const [errors, setErrors] = useState<{ passphrase?: string; again?: string }>({});
	const firstRef = useRef<HTMLInputElement>(null);
	const againRef = useRef<HTMLInputElement>(null);

	/** Shows the message first, so it is read as the field takes focus. */
	const showErrors = (found: { passphrase?: string; again?: string }) => {
		flushSync(() => setErrors(found));
		(found.again ? againRef : firstRef).current?.focus();
	};

	const onSuggest = async () => {
		try {
			const suggested = await api.suggestPassphrase();
			setPassphrase(suggested);
			setAgain(suggested);
			setReveal(true);
			setErrors({});
			firstRef.current?.focus();
		} catch (error) {
			onFail(`Could not suggest a passphrase. ${reason(error)}`);
		}
	};

	const onBackUp = async () => {
		if (!passphrase) return showErrors({ passphrase: "Enter a passphrase." });
		if (passphrase !== again) return showErrors({ again: "The two passphrases are not the same." });
		setErrors({});
		onFail("");
		try {
			onDone(await backUp.mutateAsync(passphrase));
		} catch (error) {
			if (error instanceof ValidationError) showErrors({ passphrase: error.fields.passphrase ?? error.message });
			else onFail(`Backup failed. ${reason(error)} Your data is unchanged.`);
		}
	};

	return (
		<div id="backup-panel" className="ck-callout" role="group" aria-labelledby="backup-h">
			<h3 id="backup-h">Choose a passphrase for this backup</h3>
			<p>
				<strong>course-kit does not keep it.</strong> Without it, nobody can open this backup, including you. Save it in a password manager first.
			</p>
			<PassphraseField ref={firstRef} id="backup-passphrase" label="Passphrase" value={passphrase} onChange={setPassphrase} reveal={reveal} onReveal={setReveal} error={errors.passphrase} autoComplete="new-password" />
			<PassphraseField ref={againRef} id="backup-again" label="Passphrase again" value={again} onChange={setAgain} reveal={reveal} error={errors.again} autoComplete="new-password" />
			<div className="ck-actions">
				<button type="button" className="ck-button" onClick={onSuggest}>
					Suggest a passphrase
				</button>
				<button type="button" className="ck-button" onClick={onClose}>
					Cancel
				</button>
				<BusyButton className="ck-button ck-button--primary" onClick={onBackUp} busy={backUp.isPending}>
					{backUp.isPending ? "Backing up…" : "Back up"}
				</BusyButton>
			</div>
		</div>
	);
}

/** Asks for a backup's passphrase, then restores it beside the current data. */
function RestorePanel({ backup, when, onClose, onDone, onFail }: PanelProps<RestoreResult> & { backup: Backup; when: string }) {
	const restore = useRestore();
	const [passphrase, setPassphrase] = useState("");
	const [reveal, setReveal] = useState(false);
	const [error, setError] = useState("");
	const ref = useRef<HTMLInputElement>(null);

	/** Shows the message first, so it is read as the field takes focus. */
	const showError = (message: string) => {
		flushSync(() => setError(message));
		ref.current?.focus();
	};

	const onRestore = async () => {
		if (!passphrase) return showError("Enter the backup's passphrase.");
		setError("");
		onFail("");
		try {
			onDone(await restore.mutateAsync({ id: backup.id, passphrase }));
		} catch (e) {
			if (e instanceof ValidationError) showError(e.fields.passphrase ?? e.message);
			else onFail(`Restore failed. ${reason(e)} Your current data is unchanged.`);
		}
	};

	return (
		<div id="restore-panel" className="ck-callout" role="group" aria-labelledby="restore-h">
			<h3 id="restore-h">Restore the backup from {when}</h3>
			<p>The restored copy goes beside your current data so you can compare. Nothing is overwritten.</p>
			<PassphraseField ref={ref} id="restore-passphrase" label="Backup passphrase" value={passphrase} onChange={setPassphrase} reveal={reveal} onReveal={setReveal} error={error} autoComplete="current-password" />
			<div className="ck-actions">
				<button type="button" className="ck-button" onClick={onClose}>
					Cancel
				</button>
				<BusyButton className="ck-button ck-button--primary" onClick={onRestore} busy={restore.isPending}>
					{restore.isPending ? "Restoring…" : "Restore beside current data"}
				</BusyButton>
			</div>
		</div>
	);
}

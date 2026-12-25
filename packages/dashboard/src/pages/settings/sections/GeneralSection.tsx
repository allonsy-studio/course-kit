/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { BusyButton } from "../../../shell/BusyButton.js";
import { useReportSaveState } from "../../../shell/SaveStatus.js";
import { settingRows } from "../model/rows.js";
import { summarize } from "../model/schema.js";
import { matches } from "../model/search.js";
import { ValidationError } from "../api/types.js";
import { reason } from "../../../api/client.js";
import { useSaveSettings } from "../api/queries.js";
import { Icon } from "../components/Icon.js";
import { NumberField } from "../components/NumberField.js";
import { Switch } from "../components/Switch.js";
import type { SettingsSnapshot } from "../api/types.js";
import type { EditableLevel, ResolvedSetting, ScopeCrumb, SettingValue } from "../model/types.js";

/** Draft input per key: text for text and number fields, a boolean for switches. */
type Drafts = Record<string, string | boolean>;

/** Settings in force at a level, with rows hidden while the switch they depend on is off. */
export function generalRows(snapshot: SettingsSnapshot, level: EditableLevel, drafts: Drafts = {}): ResolvedSetting[] {
	// An offering keeps the values it was created under, so later changes above it do not show there.
	const resolved = settingRows({ ...snapshot, layers: level === "offering" ? snapshot.offeringLayers : snapshot.layers }, level);
	const isOn = (key: string) => {
		const draft = drafts[key];
		if (typeof draft === "boolean") return draft;
		return resolved.find((r) => r.definition.key === key)?.value === true;
	};
	return resolved.filter((r) => !r.definition.dependsOn || isOn(r.definition.dependsOn));
}

/** Search text for one row. */
export const rowMatches = (query: string, row: ResolvedSetting) => matches(query, row.definition.label, row.definition.description, row.definition.plugin, row.source, row.definition.ai ? "AI" : undefined);

const toDraft = (row: ResolvedSetting): string | boolean => (typeof row.value === "boolean" ? row.value : String(row.value));

function parse(row: ResolvedSetting, draft: string | boolean): SettingValue {
	if (row.definition.type === "number" && typeof draft === "string") return draft.trim() === "" ? Number.NaN : Number(draft);
	return draft;
}

/** Unsaved edits to one workspace, course or offering. The page keeps them, so switching does not lose them. */
export interface GeneralEdits {
	drafts: Drafts;
	/** Pasted keys, by environment variable. */
	secrets: Record<string, string>;
	/** Rows whose saved value is open for editing. */
	editing: Record<string, boolean>;
	errors: Record<string, string>;
}

export const NO_EDITS: GeneralEdits = { drafts: {}, secrets: {}, editing: {}, errors: {} };

export const hasEdits = ({ drafts, secrets }: GeneralEdits) => Object.keys(drafts).length + Object.keys(secrets).length > 0;

/** Copy of a record without one key. */
function without<T>(record: Record<string, T>, key: string): Record<string, T> {
	return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
}

interface GeneralSectionProps {
	snapshot: SettingsSnapshot;
	/** The workspace, course or offering being edited. */
	target: ScopeCrumb;
	query: string;
	edits: GeneralEdits;
	/** Whether anything on the page has unsaved edits. */
	dirty: boolean;
	onEdits: (update: (edits: GeneralEdits) => GeneralEdits) => void;
}

/** Every core and plugin setting at the chosen level, with where each value comes from. */
export function GeneralSection({ snapshot, target, query, edits, dirty, onEdits }: GeneralSectionProps) {
	const { level, id, name: levelName } = target;
	const { drafts, secrets, editing, errors } = edits;
	const setErrors = (found: Record<string, string>) => onEdits((e) => ({ ...e, errors: found }));
	const [status, setStatus] = useState("");
	const summaryRef = useRef<HTMLDivElement>(null);
	const save = useSaveSettings();
	const failed = save.isError && !(save.error instanceof ValidationError);
	useReportSaveState("general", save.isPending ? "saving" : !dirty ? "saved" : failed ? "failed" : "unsaved");
	const rows = generalRows(snapshot, level, drafts);
	const shown = rows.filter((row) => rowMatches(query, row) || errors[row.definition.key]);

	const setDraft = (row: ResolvedSetting, value: string | boolean) => {
		const { key } = row.definition;
		onEdits((e) => ({ ...e, drafts: value === toDraft(row) ? without(e.drafts, key) : { ...e.drafts, [key]: value } }));
		setStatus("");
	};

	const collect = () => {
		const set: Record<string, SettingValue> = {};
		const machine: Record<string, SettingValue> = {};
		for (const row of rows) {
			const draft = drafts[row.definition.key];
			if (draft === undefined || draft === toDraft(row)) continue;
			(row.definition.machineLocal ? machine : set)[row.definition.key] = parse(row, draft);
		}
		return { set, machine };
	};

	const onSave = async () => {
		const { set, machine } = collect();
		const pasted = Object.fromEntries(Object.entries(secrets).filter(([, v]) => v.trim()));
		if (!Object.keys(set).length && !Object.keys(machine).length && !Object.keys(pasted).length) {
			setErrors({});
			setStatus("Nothing to save.");
			return;
		}
		try {
			await save.mutateAsync({ level, id, set, clear: [], machine, secrets: pasted });
			onEdits(() => NO_EDITS);
			setStatus(`Saved to ${levelName}.`);
		} catch (error) {
			if (error instanceof ValidationError) {
				setStatus("");
				flushSync(() => setErrors(error.fields));
				summaryRef.current?.focus();
			} else setStatus(`Could not save. ${reason(error)} Your changes are still here.`);
		}
	};

	const onClear = async (row: ResolvedSetting) => {
		try {
			await save.mutateAsync({ level, id, set: {}, clear: [row.definition.key], machine: {}, secrets: {} });
		} catch (error) {
			setStatus(`Could not reset ${row.definition.label}. ${reason(error)}`);
			return false;
		}
		onEdits((e) => ({ ...e, drafts: without(e.drafts, row.definition.key) }));
		setStatus(`${row.definition.label} now uses the inherited value.`);
		return true;
	};

	const errorKeys = Object.keys(errors);
	return (
		<>
			{errorKeys.length > 0 && (
				<div ref={summaryRef} tabIndex={-1} className="ck-callout ck-callout--error" role="group" aria-labelledby="general-errors-h">
					<h3 id="general-errors-h">
						<Icon name="alert" /> {errorKeys.length === 1 ? "1 value needs fixing" : `${errorKeys.length} values need fixing`}
					</h3>
					<ul>
						{errorKeys.map((key) => (
							<li key={key}>
								<a href={`#setting-${key}`}>{snapshot.settings.find((s) => s.key === key)?.title ?? key}</a> {errors[key]}.
							</li>
						))}
					</ul>
				</div>
			)}
			{shown.length ? (
				<ul className="ck-rows" aria-label="General settings">
					{shown.map((row) => {
						const envVar = row.definition.type === "secret" ? String(row.value) : null;
						return (
							<SettingRow
								key={row.definition.key}
								row={row}
								draft={drafts[row.definition.key] ?? toDraft(row)}
								error={errors[row.definition.key] && `${row.definition.label} ${errors[row.definition.key]}.`}
								editing={!!editing[row.definition.key]}
								envSet={!!envVar && snapshot.envSet.includes(envVar)}
								secret={envVar ? (secrets[envVar] ?? "") : ""}
								onDraft={(v) => setDraft(row, v)}
								onSecret={(v) => envVar && onEdits((e) => ({ ...e, secrets: v ? { ...e.secrets, [envVar]: v } : without(e.secrets, envVar) }))}
								onEdit={() => onEdits((e) => ({ ...e, editing: { ...e.editing, [row.definition.key]: true } }))}
								onClear={() => onClear(row)}
							/>
						);
					})}
				</ul>
			) : (
				<p className="ck-empty">No general settings match “{query}”.</p>
			)}
			<div className="ck-actions">
				<p className="ck-status" role="status">
					{status}
				</p>
				<BusyButton className="ck-button ck-button--primary" onClick={onSave} busy={save.isPending}>
					{save.isPending ? "Saving…" : `Save to ${levelName}`}
				</BusyButton>
			</div>
		</>
	);
}

interface SettingRowProps {
	row: ResolvedSetting;
	draft: string | boolean;
	error?: string;
	editing: boolean;
	envSet: boolean;
	secret: string;
	onDraft: (value: string | boolean) => void;
	onSecret: (value: string) => void;
	onEdit: () => void;
	/** Resolves to false when the override could not be removed. */
	onClear: () => Promise<boolean>;
}

function SettingRow({ row, draft, error, editing, envSet, secret, onDraft, onSecret, onEdit, onClear }: SettingRowProps) {
	const { definition } = row;
	const fieldId = `setting-${definition.key}`;
	const labelId = `${fieldId}-label`;
	const descId = `${fieldId}-desc`;
	const errorId = `${fieldId}-error`;
	const described = [error ? errorId : null, descId].filter(Boolean).join(" ");

	const rowRef = useRef<HTMLLIElement>(null);
	// The setting's name comes first, since "Per term" or "Folder" alone does not say what the field is for.
	const fieldLabelId = `${fieldId}-field`;
	const labelledBy = `${labelId} ${fieldLabelId}`;

	/** Opens the field, then moves focus to it from the pen button it replaces. */
	const openField = () => {
		flushSync(onEdit);
		document.getElementById(fieldId)?.focus();
	};

	/** Removes the override, then moves focus to the row's control before the undo button goes. */
	const onUndo = async (event: MouseEvent<HTMLButtonElement>) => {
		const button = event.currentTarget;
		if (!(await onClear())) return;
		if (document.activeElement !== button && document.activeElement !== document.body) return;
		const target = rowRef.current?.querySelector<HTMLElement>(".ck-row__control :is(input, button):not([tabindex='-1'])");
		(target ?? rowRef.current)?.focus();
	};

	let control;
	if (row.lockedBy) {
		control = (
			<div className="ck-locked">
				<p>
					<Icon name="lock" size={16} /> Locked
				</p>
				{definition.type === "summary" && <p className="ck-hint">{summarize(definition.key, row.value)}</p>}
			</div>
		);
	} else if (definition.type === "boolean") {
		control = <Switch checked={draft === true} onChange={onDraft} labelledBy={labelId} describedBy={descId} />;
	} else if (definition.type === "number") {
		control = <NumberField id={fieldId} labelledBy={labelId} label={definition.unit} name={definition.label.toLowerCase()} value={String(draft)} min={definition.min} max={definition.max} onChange={onDraft} error={error} />;
	} else if (definition.type === "text") {
		control = (
			<div className="ck-field">
				<label id={fieldLabelId} htmlFor={fieldId} className="ck-field__label">
					{definition.field}
				</label>
				<input id={fieldId} aria-labelledby={labelledBy} type="text" value={String(draft)} maxLength={definition.maxLength} aria-describedby={described} aria-invalid={error ? true : undefined} onChange={(e) => onDraft(e.currentTarget.value)} spellCheck={false} />
				{error && <FieldError id={errorId} message={error} />}
			</div>
		);
	} else if (definition.type === "secret") {
		control =
			envSet && !editing ? (
				<p className="ck-inline">
					<span>
						Saved as <code>{String(row.value)}</code> in .env
					</span>
					<button type="button" className="ck-icon-button" aria-label={`Replace ${definition.label.toLowerCase()}`} title="Replace" onClick={openField}>
						<Icon name="pen" />
					</button>
				</p>
			) : (
				<div className="ck-field">
					<label id={fieldLabelId} htmlFor={fieldId} className="ck-field__label">
						Paste key
					</label>
					<input id={fieldId} aria-labelledby={labelledBy} type="password" autoComplete="off" value={secret} aria-describedby={described} aria-invalid={error ? true : undefined} onChange={(e) => onSecret(e.currentTarget.value)} />
					{error && <FieldError id={errorId} message={error} />}
				</div>
			);
	} else if (definition.type === "path") {
		control = editing ? (
			<div className="ck-field">
				<label id={fieldLabelId} htmlFor={fieldId} className="ck-field__label">
					Folder
				</label>
				<input id={fieldId} aria-labelledby={labelledBy} type="text" value={String(draft)} aria-describedby={described} aria-invalid={error ? true : undefined} onChange={(e) => onDraft(e.currentTarget.value)} spellCheck={false} />
				{error && <FieldError id={errorId} message={error} />}
			</div>
		) : (
			<p className="ck-inline">
				{row.value ? <code>{String(row.value)}</code> : <span>Not set</span>}
				<button type="button" className="ck-icon-button" aria-label={`Change ${definition.label.toLowerCase()}`} title="Edit" onClick={openField}>
					<Icon name="pen" />
				</button>
			</p>
		);
	} else {
		control = <p>{summarize(definition.key, row.value)}</p>;
	}

	return (
		<li ref={rowRef} tabIndex={-1} className="ck-row" id={definition.type === "boolean" || row.lockedBy || definition.type === "summary" ? fieldId : undefined}>
			<div className="ck-row__text">
				<p className="ck-row__label">
					<span id={labelId}>{definition.label}</span>
					{definition.ai && <span className="ck-badge-ai">AI</span>}
				</p>
				<p id={descId} className="ck-hint">
					{definition.description}
				</p>
				{definition.ai && !definition.dependsOn && <p className="ck-hint">Suggestions come from an AI model. You decide.</p>}
			</div>
			<div className="ck-row__control">{control}</div>
			<div className="ck-row__source">
				<p className="ck-hint">
					From: {row.source}
				</p>
				{row.overridden && (
					<button type="button" className="ck-icon-button" aria-label={`Use the inherited ${definition.label.toLowerCase()}`} title="Use inherited value" onClick={onUndo}>
						<Icon name="undo" />
					</button>
				)}
			</div>
		</li>
	);
}

function FieldError({ id, message }: { id: string; message: string }) {
	return (
		<p id={id} className="ck-error">
			<Icon name="alert" size={16} /> {message}
		</p>
	);
}

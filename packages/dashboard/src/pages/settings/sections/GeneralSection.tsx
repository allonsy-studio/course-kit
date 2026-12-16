/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useRef, useState } from "react";
import { layersFor, resolveSettings } from "../model/cascade.js";
import { matches } from "../model/search.js";
import { validateChanges } from "../model/validate.js";
import { ValidationError } from "../api/types.js";
import { useSaveSettings } from "../api/queries.js";
import { Icon } from "../components/Icon.js";
import { NumberField } from "../components/NumberField.js";
import { Switch } from "../components/Switch.js";
import type { SettingsSnapshot } from "../api/types.js";
import type { EditableLevel, ResolvedSetting, SettingValue } from "../model/types.js";

/** Draft input per key: text for text and number fields, a boolean for switches. */
type Drafts = Record<string, string | boolean>;

/** Settings in force at a level, with rows hidden while the switch they depend on is off. */
export function generalRows(snapshot: SettingsSnapshot, level: EditableLevel, drafts: Drafts = {}): ResolvedSetting[] {
	const resolved = resolveSettings(snapshot.definitions, layersFor(snapshot.layers, level), snapshot.machine, level);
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

interface GeneralSectionProps {
	snapshot: SettingsSnapshot;
	level: EditableLevel;
	query: string;
}

/** Every core and plugin setting at the chosen level, with where each value comes from. */
export function GeneralSection({ snapshot, level, query }: GeneralSectionProps) {
	const [drafts, setDrafts] = useState<Drafts>({});
	const [secrets, setSecrets] = useState<Record<string, string>>({});
	const [editing, setEditing] = useState<Record<string, boolean>>({});
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [status, setStatus] = useState("");
	const summaryRef = useRef<HTMLDivElement>(null);
	const save = useSaveSettings();
	const levelName = snapshot.scope.find((s) => s.level === level)?.name ?? level;
	const rows = generalRows(snapshot, level, drafts);
	const shown = rows.filter((row) => rowMatches(query, row));

	const setDraft = (key: string, value: string | boolean) => {
		setDrafts((d) => ({ ...d, [key]: value }));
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
		const found = validateChanges(snapshot.definitions, { ...set, ...machine });
		setErrors(found);
		if (Object.keys(found).length) {
			setStatus("");
			requestAnimationFrame(() => summaryRef.current?.focus());
			return;
		}
		const pasted = Object.fromEntries(Object.entries(secrets).filter(([, v]) => v.trim()));
		if (!Object.keys(set).length && !Object.keys(machine).length && !Object.keys(pasted).length) {
			setStatus("Nothing to save.");
			return;
		}
		try {
			await save.mutateAsync({ level, set, clear: [], machine, secrets: pasted });
			setDrafts({});
			setSecrets({});
			setEditing({});
			setStatus(`Saved to ${levelName}.`);
		} catch (error) {
			if (error instanceof ValidationError) {
				setErrors(error.fields);
				requestAnimationFrame(() => summaryRef.current?.focus());
			} else setStatus("Could not save. Your changes are still here; try again.");
		}
	};

	const onClear = async (row: ResolvedSetting) => {
		await save.mutateAsync({ level, set: {}, clear: [row.definition.key], machine: {}, secrets: {} });
		setDrafts((d) => {
			const rest = { ...d };
			delete rest[row.definition.key];
			return rest;
		});
		setStatus(`${row.definition.label} now uses the inherited value.`);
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
								<a href={`#setting-${key}`}>{snapshot.definitions.find((d) => d.key === key)?.label ?? key}</a>: {errors[key]}
							</li>
						))}
					</ul>
				</div>
			)}
			{shown.length ? (
				<ul className="ck-rows" aria-label="General settings">
					{shown.map((row) => {
						const envVar = row.definition.type === "secret" ? row.definition.envVar : null;
						return (
							<SettingRow
								key={row.definition.key}
								row={row}
								draft={drafts[row.definition.key] ?? toDraft(row)}
								error={errors[row.definition.key]}
								editing={!!editing[row.definition.key]}
								envSet={!!envVar && snapshot.envSet.includes(envVar)}
								secret={envVar ? (secrets[envVar] ?? "") : ""}
								onDraft={(v) => setDraft(row.definition.key, v)}
								onSecret={(v) => envVar && setSecrets((s) => ({ ...s, [envVar]: v }))}
								onEdit={() => setEditing((e) => ({ ...e, [row.definition.key]: true }))}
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
				<button type="button" className="ck-button ck-button--primary" onClick={onSave} disabled={save.isPending}>
					{save.isPending ? "Saving…" : `Save to ${levelName}`}
				</button>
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
	onClear: () => void;
}

function SettingRow({ row, draft, error, editing, envSet, secret, onDraft, onSecret, onEdit, onClear }: SettingRowProps) {
	const { definition } = row;
	const fieldId = `setting-${definition.key}`;
	const labelId = `${fieldId}-label`;
	const descId = `${fieldId}-desc`;
	const errorId = `${fieldId}-error`;
	const described = [error ? errorId : null, descId].filter(Boolean).join(" ");

	let control;
	if (row.lockedBy) {
		control = (
			<div className="ck-locked">
				<p>
					<Icon name="lock" size={16} /> Locked
				</p>
				{definition.type === "summary" && <p className="ck-hint">{String(row.value)}</p>}
			</div>
		);
	} else if (definition.type === "boolean") {
		control = <Switch checked={draft === true} onChange={onDraft} labelledBy={labelId} describedBy={descId} />;
	} else if (definition.type === "number") {
		control = <NumberField id={fieldId} label={definition.unit} name={definition.label.toLowerCase()} value={String(draft)} min={definition.min} max={definition.max} onChange={onDraft} error={error} />;
	} else if (definition.type === "text") {
		control = (
			<div className="ck-field">
				<label htmlFor={fieldId} className="ck-field__label">
					{definition.field}
				</label>
				<input id={fieldId} type="text" value={String(draft)} maxLength={definition.maxLength} aria-describedby={described} aria-invalid={error ? true : undefined} onChange={(e) => onDraft(e.currentTarget.value)} spellCheck={false} />
				{error && <FieldError id={errorId} message={error} />}
			</div>
		);
	} else if (definition.type === "secret") {
		control =
			envSet && !editing ? (
				<p className="ck-inline">
					<span>
						Saved as <code>{definition.envVar}</code> in .env
					</span>
					<button type="button" className="ck-icon-button" aria-label={`Replace ${definition.label.toLowerCase()}`} title="Replace" onClick={onEdit}>
						<Icon name="pen" />
					</button>
				</p>
			) : (
				<div className="ck-field">
					<label htmlFor={fieldId} className="ck-field__label">
						Paste key
					</label>
					<input id={fieldId} type="password" autoComplete="off" value={secret} aria-describedby={descId} onChange={(e) => onSecret(e.currentTarget.value)} />
				</div>
			);
	} else if (definition.type === "path") {
		control = editing ? (
			<div className="ck-field">
				<label htmlFor={fieldId} className="ck-field__label">
					Folder
				</label>
				<input id={fieldId} type="text" value={String(draft)} aria-describedby={described} aria-invalid={error ? true : undefined} onChange={(e) => onDraft(e.currentTarget.value)} spellCheck={false} />
				{error && <FieldError id={errorId} message={error} />}
			</div>
		) : (
			<p className="ck-inline">
				<code>{String(row.value)}</code>
				<button type="button" className="ck-icon-button" aria-label={`Change ${definition.label.toLowerCase()}`} title="Edit" onClick={onEdit}>
					<Icon name="pen" />
				</button>
			</p>
		);
	} else {
		control = <p>{String(row.value)}</p>;
	}

	return (
		<li className="ck-row" id={definition.type === "boolean" || row.lockedBy || definition.type === "summary" ? fieldId : undefined}>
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
					<button type="button" className="ck-icon-button" aria-label={`Use the inherited ${definition.label.toLowerCase()}`} title="Use inherited value" onClick={onClear}>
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

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { Icon } from "./Icon.js";

interface NumberFieldProps {
	id: string;
	/** Id of the setting's name, read before the field label. */
	labelledBy: string;
	/** Visible field label, such as "Per term". */
	label: string;
	/** What the number is, for the stepper names, such as "extension limit". */
	name: string;
	/** Raw text, so a half-typed or out-of-range value can be shown and corrected. */
	value: string;
	min: number;
	max: number;
	onChange: (value: string) => void;
	error?: string;
}

/**
 * Number input with stacked up and down steppers at its right.
 * The steppers skip the tab order: typing and the arrow keys do the same job.
 */
export function NumberField({ id, labelledBy, label, name, value, min, max, onChange, error }: NumberFieldProps) {
	const hintId = `${id}-hint`;
	const errorId = `${id}-error`;
	const step = (by: number) => {
		const current = Number.parseInt(value, 10);
		const base = Number.isNaN(current) ? min : current;
		onChange(String(Math.min(max, Math.max(min, base + by))));
	};
	const current = Number.parseInt(value, 10);
	return (
		<div className="ck-field">
			<label id={`${id}-field`} htmlFor={id} className="ck-field__label">
				{label}
			</label>
			<span className="ck-number">
				<input id={id} type="number" inputMode="numeric" min={min} max={max} step={1} value={value} aria-labelledby={`${labelledBy} ${id}-field`} aria-describedby={error ? `${errorId} ${hintId}` : hintId} aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.currentTarget.value)} />
				<span className="ck-number__steppers">
					<button type="button" tabIndex={-1} aria-label={`Increase ${name}`} title="Increase" disabled={current >= max} onClick={() => step(1)}>
						<Icon name="chevronUp" size={16} />
					</button>
					<button type="button" tabIndex={-1} aria-label={`Decrease ${name}`} title="Decrease" disabled={current <= min} onClick={() => step(-1)}>
						<Icon name="chevronDown" size={16} />
					</button>
				</span>
			</span>
			{error && (
				<p id={errorId} className="ck-error">
					<Icon name="alert" size={16} /> {error}
				</p>
			)}
			<p id={hintId} className="ck-hint">
				Whole number, {min} to {max}.
			</p>
		</div>
	);
}

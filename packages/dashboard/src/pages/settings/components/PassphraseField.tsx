/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Ref } from "react";
import { Icon } from "./Icon.js";

interface PassphraseFieldProps {
	ref?: Ref<HTMLInputElement>;
	id: string;
	label: string;
	value: string;
	onChange: (value: string) => void;
	reveal: boolean;
	/** Adds the "Show passphrase" button. */
	onReveal?: (reveal: boolean) => void;
	error?: string;
	/** Tells a password manager whether to save or fill it. */
	autoComplete: "new-password" | "current-password";
}

/** A passphrase input that can be shown as text. */
export function PassphraseField({ ref, id, label, value, onChange, reveal, onReveal, error, autoComplete }: PassphraseFieldProps) {
	return (
		<div className="ck-field">
			<label htmlFor={id} className="ck-field__label">
				{label}
			</label>
			<span className="ck-inline">
				<input ref={ref} id={id} type={reveal ? "text" : "password"} autoComplete={autoComplete} spellCheck={false} value={value} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={(e) => onChange(e.currentTarget.value)} />
				{onReveal && (
					<button type="button" className="ck-button" aria-pressed={reveal} onClick={() => onReveal(!reveal)}>
						<Icon name="eye" size={16} /> Show passphrase
					</button>
				)}
			</span>
			{error && (
				<p id={`${id}-error`} className="ck-error">
					<Icon name="alert" size={16} /> {error}
				</p>
			)}
		</div>
	);
}

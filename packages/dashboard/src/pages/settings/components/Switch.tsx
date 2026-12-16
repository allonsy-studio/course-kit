/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useId } from "react";

interface SwitchProps {
	checked: boolean;
	onChange: (checked: boolean) => void;
	/** Id of the element naming what the switch controls; read before "On". */
	labelledBy?: string;
	disabled?: boolean;
	describedBy?: string;
}

/** Checkbox with `role="switch"`, visibly labelled "On"; off is unchecked. */
export function Switch({ checked, onChange, labelledBy, disabled, describedBy }: SwitchProps) {
	const id = useId();
	return (
		<label className="ck-switch" htmlFor={id}>
			<input id={id} type="checkbox" role="switch" checked={checked} disabled={disabled} aria-labelledby={labelledBy ? `${labelledBy} ${id}-on` : undefined} aria-describedby={describedBy} onChange={(e) => onChange(e.currentTarget.checked)} />
			<span className="ck-switch__track" aria-hidden="true">
				<span className="ck-switch__thumb" />
			</span>
			<span id={`${id}-on`}>On</span>
		</label>
	);
}

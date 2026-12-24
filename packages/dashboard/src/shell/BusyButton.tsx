/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { ComponentProps } from "react";

interface BusyButtonProps extends Omit<ComponentProps<"button">, "disabled" | "type"> {
	busy: boolean;
}

/** Button that ignores clicks while busy but keeps focus, which `disabled` would drop (WCAG 2.4.3). */
export function BusyButton({ busy, onClick, className = "ck-button", ...rest }: BusyButtonProps) {
	return <button {...rest} type="button" className={className} aria-disabled={busy || undefined} onClick={busy ? undefined : onClick} />;
}

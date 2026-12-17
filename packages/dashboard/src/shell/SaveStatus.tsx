/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

import { Icon } from "./icons.js";

export type SaveState = "saved" | "saving" | "failed";

interface SaveStatusValue {
	state: SaveState;
	setState: (state: SaveState) => void;
}

const SaveStatusContext = createContext<SaveStatusValue>({ state: "saved", setState: () => {} });

export function SaveStatusProvider({ children }: { children: ReactNode }) {
	const [state, setState] = useState<SaveState>("saved");
	const value = useMemo(() => ({ state, setState }), [state]);
	return <SaveStatusContext.Provider value={value}>{children}</SaveStatusContext.Provider>;
}

/** Pages call `setState` while they save; the top bar shows the result. */
export function useSaveStatus(): SaveStatusValue {
	return useContext(SaveStatusContext);
}

/** Top-bar save status: a polite live region that never takes focus. */
export function SaveStatus() {
	const { state } = useSaveStatus();
	return (
		<p role="status" className="ck-muted ck-save-status">
			{state === "saved" && (
				<>
					<Icon name="check" /> All changes saved
				</>
			)}
			{state === "saving" && "Saving…"}
			{state === "failed" && (
				<>
					<Icon name="warning" label="Warning" /> Not saved, retrying
				</>
			)}
		</p>
	);
}

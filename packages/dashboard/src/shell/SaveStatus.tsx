/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { Icon } from "./icons.js";

export type SaveState = "saved" | "unsaved" | "saving" | "failed";

/** Most pressing first: the top bar shows the first state any part of the page reports. */
const PRIORITY: SaveState[] = ["failed", "saving", "unsaved"];

type Report = (part: string, state: SaveState) => void;

const SaveStateContext = createContext<SaveState>("saved");
const ReportContext = createContext<Report>(() => {});

export function SaveStatusProvider({ children }: { children: ReactNode }) {
	const [parts, setParts] = useState<Record<string, SaveState>>({});
	const report = useMemo<Report>(() => (part, state) => setParts((all) => ({ ...all, [part]: state })), []);
	const state = PRIORITY.find((s) => Object.values(parts).includes(s)) ?? "saved";
	return (
		<ReportContext.Provider value={report}>
			<SaveStateContext.Provider value={state}>{children}</SaveStateContext.Provider>
		</ReportContext.Provider>
	);
}

/** Reports one part of a page to the top bar's save status, and clears it when that part goes away. */
export function useReportSaveState(part: string, state: SaveState): void {
	const report = useContext(ReportContext);
	useEffect(() => {
		report(part, state);
		return () => report(part, "saved");
	}, [report, part, state]);
}

/** Top-bar save status: a polite live region that never takes focus. */
export function SaveStatus() {
	const state = useContext(SaveStateContext);
	return (
		<p role="status" className="ck-muted ck-save-status">
			{state === "saved" && (
				<>
					<Icon name="check" /> All changes saved
				</>
			)}
			{state === "unsaved" && "Unsaved changes"}
			{state === "saving" && "Saving…"}
			{state === "failed" && (
				<>
					<Icon name="warning" label="Warning" /> Not saved
				</>
			)}
		</p>
	);
}

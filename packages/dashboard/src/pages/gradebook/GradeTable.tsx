/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";

import type { GradebookCategory } from "../../api/client.js";
import { Icon } from "../../shell/icons.js";
import { TableScroll } from "../../shell/TableScroll.js";
import { formatPercent, parsePercent, type Grade, type GradeRow } from "./model.js";

interface GradeTableProps {
	caption: string;
	categories: GradebookCategory[];
	rows: GradeRow[];
	/** Turns the table into an editable grid. */
	editable: boolean;
	/** ID of the text that explains the keys. */
	describedBy?: string;
	onEdit: (row: GradeRow, category: GradebookCategory, value: number | null) => void;
	/** Called when a score that can't be read is dropped because focus left it. */
	onDiscard: (row: GradeRow, category: GradebookCategory) => void;
	/** Shown under the headings when there are no rows. */
	empty: string;
}

interface Position {
	row: number;
	col: number;
}

/** Rows that Page Up and Page Down move by. */
const PAGE = 10;

const features = tableFeatures({});
const helper = createColumnHelper<typeof features, GradeRow>();

function Score({ value }: { value: number | null }) {
	if (value !== null) return <>{formatPercent(value)}</>;
	return (
		<>
			<span aria-hidden="true">–</span>
			<span className="ck-visually-hidden">Not graded</span>
		</>
	);
}

function Changed({ row, category }: { row: GradeRow; category: string }) {
	const was = row.student.percents[category] ?? null;
	if ((row.percents[category] ?? null) === was) return null;
	return (
		<span className="ck-grade__was">
			<span className="ck-visually-hidden">changed,</span> was {was === null ? "not graded" : formatPercent(was)}
		</span>
	);
}

function Letter({ grade }: { grade: Grade }) {
	return (
		<span className="ck-grade__letter">
			{grade.letter ?? <Score value={null} />}
			{grade.atRisk && (
				<span className="ck-grade__risk">
					<Icon name="warning" /> At risk
				</span>
			)}
		</span>
	);
}

/** Scores by category with the running grade: a plain table to read, and an ARIA grid with one tab stop to edit. */
export function GradeTable({ caption, categories, rows, editable, describedBy, onEdit, onDiscard, empty }: GradeTableProps) {
	const columns = useMemo(
		() =>
			helper.columns([
				helper.accessor((row) => row.student.name, { id: "student", header: "Student" }),
				...categories.map(({ id, name, percent }) =>
					helper.accessor((row) => row.percents[id] ?? null, {
						id: `score:${id}`,
						header: () => (
							<>
								{name} <span className="ck-grade__weight">{formatPercent(percent)}</span>
							</>
						),
						cell: ({ row, getValue }) => (
							<>
								<Score value={getValue()} />
								<Changed row={row.original} category={id} />
							</>
						),
					}),
				),
				helper.accessor((row) => row.grade.percent, {
					id: "running",
					header: "Running",
					cell: ({ row: { original }, getValue }) => (
						<>
							<Score value={getValue()} />
							{original.grade.percent !== original.recorded.percent && <span className="ck-grade__was"> was {original.recorded.percent === null ? "not graded" : formatPercent(original.recorded.percent)}</span>}
						</>
					),
				}),
				helper.accessor((row) => row.grade.letter, { id: "letter", header: "Letter", cell: ({ row }) => <Letter grade={row.original.grade} /> }),
			]),
		[categories],
	);
	const table = useTable({ features, columns, data: rows, getRowId: (row) => row.student.id });

	const ref = useRef<HTMLTableElement>(null);
	const [active, setActive] = useState<Position>({ row: 0, col: 1 });
	const [draft, setDraft] = useState<{ text: string; replaced: boolean; error?: string } | null>(null);
	const lastCol = categories.length + 2;
	// Filtering can leave fewer rows than the last position.
	const at: Position = { row: Math.min(active.row, Math.max(rows.length - 1, 0)), col: Math.min(active.col, lastCol) };
	const errorId = `${describedBy}-error`;

	const categoryAt = (col: number): GradebookCategory | undefined => categories[col - 1];

	const focusCell = ({ row, col }: Position) => {
		const cell = ref.current?.tBodies[0]?.rows[row]?.cells[col];
		cell?.focus();
		// Focus alone can leave the cell partly behind the fixed names; this keeps to the scroll padding.
		cell?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
	};

	const move = (row: number, col: number) => {
		const next = { row: Math.min(Math.max(row, 0), rows.length - 1), col: Math.min(Math.max(col, 0), lastCol) };
		flushSync(() => setActive(next));
		focusCell(next);
	};

	const open = (position: Position, typed?: string) => {
		const category = categoryAt(position.col);
		if (!category) return;
		setActive(position);
		setDraft({ text: typed ?? String(rows[position.row].percents[category.id] ?? ""), replaced: typed !== undefined });
	};

	/** Ends editing and puts focus back on the cell, which then reads its new value. */
	const close = (save?: () => void) => {
		flushSync(() => {
			save?.();
			setDraft(null);
		});
		focusCell(at);
	};

	const onCellKey = (event: KeyboardEvent) => {
		if (draft || event.altKey || event.metaKey) return;
		const { row, col } = at;
		const category = categoryAt(col);
		const moves: Record<string, [number, number]> = {
			ArrowUp: [row - 1, col],
			ArrowDown: [row + 1, col],
			ArrowLeft: [row, col - 1],
			ArrowRight: [row, col + 1],
			PageUp: [row - PAGE, col],
			PageDown: [row + PAGE, col],
			Home: [event.ctrlKey ? 0 : row, 0],
			End: [event.ctrlKey ? rows.length - 1 : row, lastCol],
		};
		if (moves[event.key]) move(...moves[event.key]);
		else if (!category || event.ctrlKey) return;
		else if (event.key === "Enter" || event.key === "F2") open(at);
		else if (event.key === "Delete" || event.key === "Backspace") onEdit(rows[row], category, null);
		else if (/^[\d.]$/.test(event.key)) open(at, event.key);
		else return;
		event.preventDefault();
	};

	const editor = (row: GradeRow, category: GradebookCategory) => (
		<input
			className="ck-grade__input"
			size={1}
			inputMode="decimal"
			autoComplete="off"
			aria-label={`${category.name}, ${row.student.name}, percent`}
			aria-invalid={draft?.error ? true : undefined}
			aria-describedby={draft?.error ? errorId : undefined}
			value={draft?.text}
			ref={(input) => {
				if (!input || document.activeElement === input) return;
				input.focus();
				if (!draft?.replaced) input.select();
			}}
			onChange={(event) => setDraft({ text: event.currentTarget.value, replaced: true })}
			onKeyDown={(event) => {
				if (event.key === "Escape") close();
				else if (event.key === "Enter") {
					const parsed = parsePercent(event.currentTarget.value);
					if ("error" in parsed) setDraft({ text: event.currentTarget.value, replaced: true, error: parsed.error });
					else close(() => onEdit(row, category, parsed.value));
				} else return;
				event.preventDefault();
				event.stopPropagation();
			}}
			onBlur={(event) => {
				// Enter and Escape have already closed the editor.
				if (!event.currentTarget.isConnected) return;
				const parsed = parsePercent(event.currentTarget.value);
				if ("error" in parsed) onDiscard(row, category);
				else onEdit(row, category, parsed.value);
				setDraft(null);
			}}
		/>
	);

	const cellProps = (position: Position) => {
		if (!editable) return {};
		const category = categoryAt(position.col);
		const isActive = position.row === at.row && position.col === at.col;
		return {
			role: position.col === 0 ? "rowheader" : "gridcell",
			tabIndex: isActive && !draft ? 0 : -1,
			"aria-readonly": category ? undefined : true,
			onFocus: () => {
				if (!isActive) setActive(position);
			},
			onClick: () => {
				if (category && !(isActive && draft)) open(position);
			},
		};
	};

	return (
		<>
			<TableScroll label={caption}>
				<table ref={ref} className="ck-table ck-grade" {...(editable && { role: "grid", "aria-describedby": describedBy, onKeyDown: onCellKey })}>
					<caption>{caption}</caption>
					<thead>
						{table.getHeaderGroups().map((group) => (
							<tr key={group.id}>
								{group.headers.map((header) => (
									<th key={header.id} scope="col">
										<table.FlexRender header={header} />
									</th>
								))}
							</tr>
						))}
					</thead>
					<tbody>
						{table.getRowModel().rows.map((row, r) => (
							<tr key={row.id}>
								{row.getAllCells().map((cell, c): ReactNode => {
									const category = categoryAt(c);
									const props = cellProps({ row: r, col: c });
									if (c === 0)
										return (
											<th key={cell.id} scope="row" {...props}>
												<table.FlexRender cell={cell} />
											</th>
										);
									const editing = editable && draft !== null && category && r === at.row && c === at.col;
									return (
										<td key={cell.id} className={editable && category ? "ck-grade__editable" : undefined} {...props}>
											{editing ? editor(row.original, category) : <table.FlexRender cell={cell} />}
											{editing && (
												<div role="alert">
													{draft.error && (
														<p id={errorId} className="ck-error ck-grade__error">
															{draft.error}
														</p>
													)}
												</div>
											)}
										</td>
									);
								})}
							</tr>
						))}
					</tbody>
				</table>
			</TableScroll>
			{rows.length === 0 && <p className="ck-empty">{empty}</p>}
		</>
	);
}

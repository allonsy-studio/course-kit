/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router";

import { reason, type CourseSummary, type Gradebook, type GradebookCategory } from "../../api/client.js";
import { useGradebook } from "../../api/queries.js";
import { BusyButton } from "../../shell/BusyButton.js";
import { Icon } from "../../shell/icons.js";
import { LoadingStatus } from "../../shell/LoadingStatus.js";
import { GradeTable } from "./GradeTable.js";
import { formatPercent, gradeRows, MAX_PERCENT, setWhatIf, totalWeight, type Grade, type GradeRow, type WhatIf } from "./model.js";

const describe = ({ percent, letter }: Grade) => (percent === null ? "not graded" : `${formatPercent(percent)}${letter ? `, ${letter}` : ""}`);

/** One course's gradebook, with its loading and error states. */
export function CourseGradebook({ course }: { course: CourseSummary }) {
	const headingId = useId();
	const query = useGradebook(course.id);
	return (
		<section className="ck-gradebook" aria-labelledby={headingId}>
			<h2 id={headingId} tabIndex={-1}>
				{course.shortName}
			</h2>
			{query.data ? (
				<Book course={course} book={query.data} />
			) : query.isError ? (
				<div className="ck-callout ck-callout--error" role="alert">
					<h3>
						<Icon name="warning" /> Could not load the {course.shortName} gradebook
					</h3>
					<p>{reason(query.error)}</p>
					<BusyButton
						className="ck-button"
						busy={query.isFetching}
						onClick={async () => {
							// The button goes away once the table loads.
							if ((await query.refetch()).isSuccess) document.getElementById(headingId)?.focus();
						}}
					>
						Try again
					</BusyButton>
				</div>
			) : (
				<>
					<LoadingStatus text={`Loading the ${course.shortName} gradebook…`} />
					<div className="ck-skeleton" aria-hidden="true">
						<span />
						<span />
						<span />
					</div>
				</>
			)}
		</section>
	);
}

function Book({ course, book }: { course: CourseSummary; book: Gradebook }) {
	const helpId = useId();
	const toggleRef = useRef<HTMLButtonElement>(null);
	const [whatIf, setScores] = useState<WhatIf | null>(null);
	const [atRiskOnly, setAtRiskOnly] = useState(false);
	const [message, setMessage] = useState("");

	const all = useMemo(() => gradeRows(book, whatIf ?? {}), [book, whatIf]);
	// Confirmed grades decide who is listed, so a row never vanishes while its scores are being changed.
	const atRisk = useMemo(() => all.filter((row) => row.recorded.atRisk), [all]);
	const rows = atRiskOnly ? atRisk : all;
	const weight = totalWeight(book.categories);
	const nothingGraded = book.students.length > 0 && all.every((row) => row.recorded.percent === null);

	const toggle = (on: boolean) => {
		setScores(on ? {} : null);
		setMessage(on ? "What-if mode is on. Nothing you change is saved." : "What-if mode is off. The table shows confirmed grades.");
		toggleRef.current?.focus();
	};

	const onEdit = (row: GradeRow, category: GradebookCategory, value: number | null) => {
		if (value === (row.percents[category.id] ?? null)) return;
		const next = setWhatIf(whatIf ?? {}, row.student, category.id, value);
		setScores(next);
		const { grade } = gradeRows({ ...book, students: [row.student] }, next)[0];
		setMessage(`${row.student.name}: running grade ${describe(grade)}. Confirmed grade: ${describe(row.recorded)}.`);
	};

	return (
		<>
			{weight !== 100 && (
				<div className="ck-callout ck-callout--warning">
					<h3>
						<Icon name="warning" /> Weights total {formatPercent(weight)}, not 100%
					</h3>
					<p>Running grades may be wrong until the weights total 100%.</p>
					<p>
						<Link to="/course-rules">Fix the weights in Course rules</Link>
					</p>
				</div>
			)}
			{nothingGraded && <p>Grades appear here after the first confirmed score.</p>}
			<div className="ck-gradebook__tools">
				<button ref={toggleRef} type="button" className="ck-button ck-toggle" aria-pressed={whatIf !== null} onClick={() => toggle(whatIf === null)}>
					What-if mode<span className="ck-visually-hidden">, {course.shortName}</span>
				</button>
				<button type="button" className="ck-button ck-toggle" aria-pressed={atRiskOnly} onClick={() => setAtRiskOnly(!atRiskOnly)}>
					At-risk only ({atRisk.length})<span className="ck-visually-hidden">, {course.shortName}</span>
				</button>
				<p className="ck-status" role="status">
					{message}
				</p>
			</div>
			{whatIf && (
				<div className="ck-callout ck-callout--warn">
					<h3>What-if: not saved</h3>
					<p id={helpId}>Select a score to change it. With a keyboard, arrow keys move between cells, Enter edits and accepts, Escape cancels, and Delete clears a score.</p>
					<button type="button" className="ck-button" onClick={() => toggle(false)}>
						Exit <span className="ck-visually-hidden">what-if mode, {course.shortName}</span>
					</button>
				</div>
			)}
			<GradeTable
				key={whatIf ? "grid" : "table"}
				caption={`Running grades, ${course.shortName}`}
				categories={book.categories}
				rows={rows}
				editable={whatIf !== null}
				describedBy={helpId}
				onEdit={onEdit}
				onDiscard={(row, category) => setMessage(`${category.name} for ${row.student.name} was not changed, because the score was not a number from 0 to ${MAX_PERCENT}.`)}
				empty={atRiskOnly ? "No students are at risk." : "No students on the roster yet."}
			/>
		</>
	);
}

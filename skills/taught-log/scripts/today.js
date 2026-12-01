#!/usr/bin/env node
/**
 * Whether a course met on a date, from its own lesson calendar, plus its next meeting.
 * Run from the course repo root: `node <kit>/skills/taught-log/scripts/today.js [--timezone America/New_York]`.
 * The course's `institution.timezone` wins; `--timezone` is the fallback.
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { buildLessons, DEFAULT_DAYS, readCourseData, resolveTerm } from "../../../lib/data/index.js";
import { configTimezone } from "../../class-brief/scripts/context.js";

/**
 * @param {Date} now
 * @param {string} timeZone IANA name
 * @returns {{ date: string, weekday: string }} the local date and weekday in that zone
 */
export function localDay(now, timeZone) {
	const date = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
	const weekday = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long" }).format(now);
	return { date, weekday };
}

/** @param {object} lesson */
const brief = ({ outline: _outline, ...lesson }) => lesson;

/**
 * @param {{ data: object, date: string, weekday: string }} input course data from readCourseData, and the local day
 * @returns {{ date: string, weekday: string, status: "met" | "no-class" | "not-meeting-day" | "outside-term" | "missing", reason?: string, lesson?: object, next?: object, dueBy?: object[] }}
 */
export function classOn({ data, date, weekday }) {
	const term = resolveTerm(data);
	const lessons = buildLessons({ ...data, term });
	const meetingDays = data.schedule.meetings?.days ?? DEFAULT_DAYS;
	const meets = (lesson) => !lesson.noClass && (!lesson.substitution || meetingDays.includes(lesson.substitution));

	const next = lessons.find((lesson) => lesson.date > date && meets(lesson));
	const upcoming = next
		? { next: brief(next), dueBy: lessons.filter((lesson) => lesson.date > date && lesson.date <= next.date).flatMap((lesson) => lesson.due) }
		: {};
	const result = (status, extra = {}) => ({ date, weekday, status, ...extra, ...upcoming });

	const lesson = lessons.find((entry) => entry.date === date);
	if (lesson?.noClass) return result("no-class", { reason: lesson.noClass });
	if (lesson && !meets(lesson)) return result("no-class", { reason: `runs a ${lesson.substitution} schedule` });
	if (lesson) return result("met", { lesson: brief(lesson) });
	if (date < term.calendar.start || date > term.calendar.end) return result("outside-term");
	if (!meetingDays.includes(weekday)) return result("not-meeting-day");
	const holiday = term.calendar.holidays.find((entry) => (typeof entry === "string" ? entry === date : entry.start <= date && date <= entry.end));
	if (holiday) return result("no-class", { reason: data.dates.LABELS?.[holiday.start ?? holiday] ?? "holiday" });
	return result("missing");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	const { values } = parseArgs({
		options: {
			data: { type: "string", default: "_data" },
			timezone: { type: "string" },
			date: { type: "string" },
		},
	});
	try {
		const timeZone = configTimezone(process.cwd()) || values.timezone;
		if (!values.date && !timeZone) throw new Error("No time zone: set institution.timezone in eleventy.config.js, or timezone in the teaching config.");
		const day = localDay(values.date ? new Date(`${values.date}T12:00:00Z`) : new Date(), values.date ? "UTC" : timeZone);
		const data = readCourseData(path.resolve(values.data));
		console.log(JSON.stringify(classOn({ data, ...day }), null, 1));
	} catch (error) {
		console.error(error.message);
		process.exitCode = 1;
	}
}

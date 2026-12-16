#!/usr/bin/env node
/**
 * Everything the class brief needs from a course repo, as JSON: tomorrow's meeting in the course's time zone,
 * its decks, the meetings either side, and the deadlines in the window.
 * `node context.js --repo path/to/course [--timezone America/New_York] [--days 21]`
 * With no time zone anywhere, it uses UTC and warns on stderr.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { NO_TIMEZONE } from "../../../lib/check.js";
import { buildLessons, readCourseData, resolveTerm } from "../../../lib/data/index.js";

const DAY_MS = 86_400_000;
/** Runs before this hour count as the evening before. */
const LATE_HOUR = 4;

/**
 * The calendar date and hour at `now` in `timeZone`.
 * @param {Date} now
 * @param {string} timeZone
 * @returns {{ date: string, hour: number }}
 */
export function localClock(now, timeZone) {
	const parts = Object.fromEntries(
		new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
			.formatToParts(now)
			.map(({ type, value }) => [type, value]),
	);
	return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

/** @param {string} iso @param {number} days @returns {string} */
const addDays = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** @param {string} iso @returns {string} */
const weekdayOf = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });

/**
 * Today and tomorrow for a run at `now`. A run before 4 AM was delayed past midnight, so today is the day before.
 * @param {Date} now
 * @param {string} timeZone
 * @returns {{ today: { date: string, weekday: string }, tomorrow: { date: string, weekday: string }, lateRun: boolean }}
 */
export function briefDates(now, timeZone) {
	const { date, hour } = localClock(now, timeZone);
	const lateRun = hour < LATE_HOUR;
	const today = lateRun ? addDays(date, -1) : date;
	const tomorrow = addDays(today, 1);
	return { today: { date: today, weekday: weekdayOf(today) }, tomorrow: { date: tomorrow, weekday: weekdayOf(tomorrow) }, lateRun };
}

/**
 * `institution.timezone` from the course's Eleventy config.
 * @param {string} repo
 * @returns {string} "" when no config sets one
 */
export function configTimezone(repo) {
	for (const name of ["eleventy.config.js", "eleventy.config.mjs", "eleventy.config.cjs", ".eleventy.js"]) {
		const file = path.join(repo, name);
		if (!existsSync(file)) continue;
		const match = readFileSync(file, "utf8").match(/timezone:\s*["']([^"']+)["']/);
		if (match) return match[1];
	}
	return "";
}

/**
 * The time zone a run judges dates in: `institution.timezone`, then `fallback`, then UTC with a warning.
 * @param {string} repo
 * @param {string} [fallback] the teaching config's `timezone`
 * @returns {{ timeZone: string, warning?: string }}
 */
export function resolveTimezone(repo, fallback) {
	const timeZone = configTimezone(repo) || fallback;
	return timeZone ? { timeZone } : { timeZone: "UTC", warning: NO_TIMEZONE };
}

/**
 * The GitHub Pages address of the repo's origin remote, or "".
 * @param {string} repo
 * @returns {string} no trailing slash
 */
export function pagesSite(repo) {
	let remote;
	try {
		remote = execFileSync("git", ["-C", repo, "remote", "get-url", "origin"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
	} catch {
		return "";
	}
	const [owner, name] = remote.replace(/\.git$/, "").split(/[:/]/).slice(-2);
	if (!owner || !name) return "";
	const domain = `${owner.toLowerCase()}.github.io`;
	return name.toLowerCase() === domain ? `https://${domain}` : `https://${domain}/${name}`;
}

/**
 * A deck's title and draft flag from its front matter.
 * @param {string} file
 * @returns {{ title: string, draft: boolean } | null} null when the file is missing
 */
export function deckFacts(file) {
	if (!existsSync(file)) return null;
	const front = readFileSync(file, "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
	const title = front.match(/^title:\s*(.+)$/m)?.[1].trim().replace(/^(["'])(.*)\1$/, "$2") ?? "";
	return { title, draft: /^draft:\s*true\s*$/m.test(front) };
}

/**
 * @param {{ repo?: string, timezone?: string, now?: Date, days?: number, siteUrl?: string }} options
 * @returns {object} the brief's context; `status` is `class`, `no-meeting`, `no-class` or `no-entry`
 */
export function briefContext({ repo = ".", timezone, now = new Date(), days = 21, siteUrl } = {}) {
	const { timeZone, warning } = timezone ? { timeZone: timezone } : resolveTimezone(repo);
	if (warning) console.warn(warning);

	const data = readCourseData(path.join(repo, "_data"));
	const lessons = buildLessons({ ...data, term: resolveTerm(data) }).map(({ outline, ...lesson }) => lesson);
	const { today, tomorrow, lateRun } = briefDates(now, timeZone);
	const meetingDays = data.schedule.meetings?.days ?? [];
	const base = {
		course: { code: data.course.code, name: data.course.name },
		timezone: timeZone,
		meetings: data.schedule.meetings ?? null,
		today,
		tomorrow,
		lateRun,
	};

	const lesson = lessons.find((entry) => entry.date === tomorrow.date);
	if (!lesson) return { ...base, status: meetingDays.includes(tomorrow.weekday) ? "no-entry" : "no-meeting" };
	if (lesson.noClass) return { ...base, status: "no-class", lesson };

	const site = (siteUrl ?? pagesSite(repo)).replace(/\/+$/, "");
	const slides = path.join(repo, "content", "slides");
	const deck = (entry) => {
		if (!entry) return null;
		const slug = `week-${entry.week}-day-${entry.day}`;
		const file = path.join(slides, `${slug}.md`);
		const addendum = path.join(slides, `${slug}-addendum.md`);
		return {
			week: entry.week,
			day: entry.day,
			date: entry.date,
			topics: entry.topics,
			path: path.relative(repo, file),
			addendum: existsSync(addendum) ? path.relative(repo, addendum) : null,
			url: site ? `${site}/slides/${slug}/` : "",
			...(deckFacts(file) ?? { title: "", draft: false, missing: true }),
		};
	};
	const meetings = lessons.filter((entry) => !entry.noClass);
	const index = meetings.indexOf(lesson);
	const end = addDays(today.date, days);
	const calendar = data.dates[data.course.term.year][data.course.term.season];

	return {
		...base,
		status: "class",
		lesson,
		deck: deck(lesson),
		previous: deck(meetings[index - 1]),
		next: deck(meetings[index + 1]),
		window: lessons.filter((entry) => entry.date >= today.date && entry.date <= end),
		deadlines: {
			students: Object.values(calendar.deadlines ?? {})
				.filter((deadline) => deadline.audience === "students" && deadline.date >= today.date && deadline.date <= end)
				.map(({ date, label }) => ({ date, label })),
			finalExam: data.schedule.finalExam ?? null,
		},
	};
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	const { values } = parseArgs({
		options: { repo: { type: "string", default: "." }, timezone: { type: "string" }, days: { type: "string", default: "21" }, now: { type: "string" }, "site-url": { type: "string" } },
	});
	try {
		const context = briefContext({
			repo: path.resolve(values.repo),
			timezone: values.timezone,
			days: Number(values.days),
			now: values.now ? new Date(values.now) : new Date(),
			siteUrl: values["site-url"],
		});
		console.log(JSON.stringify(context, null, 1));
	} catch (error) {
		console.error(error.message);
		process.exitCode = 1;
	}
}

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { createId } from "./ids.js";

/** @typedef {import("./types.js").Meeting} Meeting */
/** @typedef {import("./types.js").MeetingTime} MeetingTime */
/** @typedef {import("./types.js").Term} Term */
/** @typedef {import("./types.js").Weekday} Weekday */

/** Weekdays in `Date#getUTCDay` order. */
const WEEKDAYS = /** @type {const} */ (["sun", "mon", "tue", "wed", "thu", "fri", "sat"]);

const DAY = 86_400_000;

/**
 * Days since the epoch for a YYYY-MM-DD date. Plain calendar days, so time zones and
 * daylight saving never shift a class to another date.
 * @param {string} date
 */
const dayNumber = (date) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / DAY;

/** @param {number} day */
const isoDate = (day) => new Date(day * DAY).toISOString().slice(0, 10);

/**
 * The weekday of a YYYY-MM-DD date.
 * @param {string} date
 * @returns {Weekday}
 */
export const weekdayOf = (date) => WEEKDAYS[new Date(dayNumber(date) * DAY).getUTCDay()];

/**
 * Minutes after midnight for an HH:MM time.
 * @param {string} time
 */
export const minutesOf = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/**
 * Days on which a term has no classes: holidays and breaks.
 * @param {Term} term
 * @returns {Set<number>} day numbers
 */
function daysOff(term) {
	const off = new Set();
	for (const entry of term.dates ?? []) {
		if (entry.kind !== "holiday" && entry.kind !== "break") continue;
		const last = dayNumber(entry.endDate ?? entry.date);
		for (let day = dayNumber(entry.date); day <= last; day++) off.add(day);
	}
	return off;
}

/**
 * @typedef {object} MeetingPlan
 * @property {Meeting[]} meetings every class date, by date then start time
 * @property {Meeting[]} dropped earlier meetings that no longer fall on a class day; check these for lesson plans before removing them
 */

/**
 * Lays out an offering's class meetings: each meeting time on each of its days in the term,
 * skipping holidays and breaks. A meeting that already exists for the same meeting time
 * and date keeps its ID, lesson plan and cancelled flag.
 * @param {readonly MeetingTime[]} meetingTimes
 * @param {Term} term
 * @param {object} [options]
 * @param {readonly Meeting[]} [options.existing] the offering's current meetings
 * @param {(id: string) => boolean} [options.taken] true for an ID already used in the workspace
 * @returns {MeetingPlan}
 */
export function planMeetings(meetingTimes, term, { existing = [], taken = () => false } = {}) {
	const byKey = new Map(existing.map((m) => [`${m.meetingTimeId} ${m.date}`, m]));
	const used = new Set(existing.map((m) => m.id));
	const isTaken = (/** @type {string} */ id) => used.has(id) || taken(id);
	const off = daysOff(term);
	const ordered = [...meetingTimes].sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime));
	/** @type {Meeting[]} */
	const meetings = [];
	const last = dayNumber(term.endDate);
	for (let day = dayNumber(term.startDate); day <= last; day++) {
		if (off.has(day)) continue;
		const weekday = WEEKDAYS[new Date(day * DAY).getUTCDay()];
		const date = isoDate(day);
		for (const time of ordered) {
			if (!time.days.includes(weekday)) continue;
			const key = `${time.id} ${date}`;
			const kept = byKey.get(key);
			if (kept) {
				meetings.push(kept);
				byKey.delete(key);
				continue;
			}
			const id = createId("", isTaken);
			used.add(id);
			meetings.push({ id, meetingTimeId: time.id, date });
		}
	}
	return { meetings, dropped: [...byKey.values()] };
}

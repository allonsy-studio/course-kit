const MONTH_DAY = { month: "long", day: "numeric" };

/** The date formats a course can change: a locale and the two named formats, as `Intl.DateTimeFormat` options. */
export const DATE_FORMAT_DEFAULTS = Object.freeze({
	locale: "en-US",
	full: Object.freeze({ weekday: "long", month: "long", day: "numeric", year: "numeric" }),
	short: Object.freeze({ weekday: "short", month: "short", day: "numeric" }),
});

let formats = DATE_FORMAT_DEFAULTS;

/**
 * Set the course's date formats; anything left out keeps its default, and no argument restores the defaults.
 * Every helper below reads the same formats, wherever it is imported.
 * @param {{ locale?: string, full?: Intl.DateTimeFormatOptions, short?: Intl.DateTimeFormatOptions }} [options]
 */
export const setDateFormats = (options = {}) => {
	formats = { ...DATE_FORMAT_DEFAULTS, ...options };
};

/**
 * Format an ISO date in the course's locale. Every date the kit writes goes through here.
 * A date with no time is midnight UTC, so it is formatted in UTC unless `options` names a zone.
 * @param {string | number | Date} value
 * @param {Intl.DateTimeFormatOptions} [options]
 * @returns {string | number | Date} the formatted text, or `value` itself when it is empty or not a date
 */
export const formatDate = (value, options) => {
	const date = value ? new Date(value) : null;
	if (!date || Number.isNaN(date.getTime())) return value;
	return date.toLocaleDateString(formats.locale, { timeZone: "UTC", ...options });
};

/** The long form, for prose and for places with room: "Monday, August 19, 2026". */
export const fullDate = (iso) => formatDate(iso, formats.full);

/** The short form, for a narrow table column or a chip: "Wed, Aug 19". The year is left out; a term sits inside one. */
export const compactDate = (iso) => formatDate(iso, formats.short);

/** A date in the long form, or the short one when `style` is `"short"`. Anything else is the long form. */
export const dateIn = (iso, style) => (style === "short" ? compactDate(iso) : fullDate(iso));

/**
 * Format an ISO date span: "October 17–20, 2026" within one month,
 * "November 30 – December 4, 2026" with both months spelled out otherwise.
 */
export const dateRange = (start, end) =>
	start.slice(0, 7) === end.slice(0, 7)
		? `${formatDate(start, MONTH_DAY)}–${Number(end.slice(8, 10))}, ${end.slice(0, 4)}`
		: `${formatDate(start, MONTH_DAY)} – ${formatDate(end, MONTH_DAY)}, ${end.slice(0, 4)}`;

/** Said when `institution.timezone` is unset, by the site build and the instructor skills. */
export const NO_TIMEZONE = 'institution.timezone is not set, so "today" is judged in UTC, which is the wrong day for a campus in the evening. Set it in eleventy.config.js, such as "America/New_York".';

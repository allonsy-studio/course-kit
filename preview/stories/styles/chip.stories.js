export default {
	title: "Shared styles/chip",
	name: ".chip",
	section: "Chip",
	summary:
		"A small pill naming a kind or a status. The parent sets the color with `--context` or `--tone`, read by style queries. The schedule's due chips, `<assigned-list chips>`, the glossary's tags and filter chips and the worksheet's results use it.",
	attributes: [
		{ name: 'class="chip"', text: "On a `<span>` (or a `<button>`) inside the element that sets its color." },
		{ name: "--context", text: "On the parent: `test`, `reading` or `meeting` tints the chip with that tag hue; `practice` dashes it. Anything else is neutral." },
		{ name: "--tone", text: "On the parent: `success`, `error`, `warning` or `muted` colors a status; warning and muted are dashed." },
	],
};

const row = (items) => `<ul role="list" style="display: flex; flex-wrap: wrap; gap: 0.5em; padding: 0; list-style: none">${items.map(([prop, value, label]) => `<li style="--${prop}: ${value}"><span class="chip">${label}</span></li>`).join("")}</ul>`;

export const Context = {
	markup: row([
		["context", "test", "Test"],
		["context", "reading", "Reading"],
		["context", "meeting", "Week 3, Tuesday"],
		["context", "graded", "Graded"],
		["context", "practice", "Practice"],
	]),
};

export const Tone = {
	markup: row([
		["tone", "success", "Right"],
		["tone", "error", "Wrong"],
		["tone", "warning", "Partly right"],
		["tone", "muted", "Not answered"],
	]),
};

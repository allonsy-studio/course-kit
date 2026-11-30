/**
 * Assemble a whole test, its key or its scan key from sections.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { esc } from "./items.js";

const here = dirname(fileURLToPath(import.meta.url));

/** @returns {string} the shared stylesheet */
export const baseCss = () => readFileSync(join(here, "styles.css"), "utf8");

/**
 * @typedef {object} Meta
 * @property {string} course e.g. "CS 101 · Intro to Programming"
 * @property {string} school e.g. "Example College · Fall 2026"
 * @property {string} title e.g. "Test 2: Loops"
 * @property {string} [subtitle] date, length and points, e.g. "Friday, Oct 2 · 50 minutes · 100 points"
 * @property {string} footer printed in every page footer of the keys, e.g. "CS 101 · Test 2"
 * @property {string} file output file stem, e.g. "cs101-test2"
 * @property {string[]} [instructions] paragraphs for the cover's "Before you start"
 * @property {number} [total] points the sections must add up to (default 100)
 * @property {number} [minutes] the time allowed, shown against the sections' minutes in the marking guide
 * @property {{ heading: string, items: string[] }[]} [guide] lists for the key's marking guide page (rules, checks before printing)
 */

/**
 * @typedef {object} Section
 * @property {number} n
 * @property {string} title
 * @property {number} points
 * @property {number} [bonus] extra points the section's bonus questions add, outside the total
 * @property {string} [type] what the section asks, for the marking guide
 * @property {number} [minutes] the time it should take, for the marking guide
 * @property {string} [taught] where it was taught, for the marking guide
 */

/**
 * Check that the sections add up. A test that does not total its points is a printing error.
 * @param {Section[]} sections
 * @param {number} [expected]
 * @returns {number} the total
 */
export function checkPoints(sections, expected = 100) {
	const total = sections.reduce((sum, s) => sum + s.points, 0);
	if (total !== expected) throw new Error(`Points total ${total}, expected ${expected}: ${sections.map((s) => `${s.n}=${s.points}`).join(", ")}`);
	return total;
}

/** @param {Section[]} sections @returns {number} the bonus points, outside the total */
const bonusOf = (sections) => sections.reduce((sum, s) => sum + (s.bonus ?? 0), 0);

const defaultInstructions = [
	"<b>Closed book. No notes, no computer, no phone.</b> Write all answers on this paper.",
	"There are no trick questions. Read each one once and answer it.",
	"<b>Showing your work can earn partial credit.</b> If you are not sure of a final answer, write your reasoning next to it.",
];

/**
 * The cover page: masthead, name line, points table, then the instructions centred in the space left.
 * @param {Meta} meta
 * @param {Section[]} sections
 * @param {boolean} key
 */
export function cover(meta, sections, key) {
	const total = checkPoints(sections, meta.total);
	const extra = bonusOf(sections);
	const rows = sections.map((s) => `<tr><td>${s.n} · ${esc(s.title)}</td><td>${s.points}</td><td></td></tr>`).join("");
	const paras = (meta.instructions ?? defaultInstructions).map((p) => `<p>${p}</p>`).join("");
	return `<section class="cover">
		<div class="masthead"><span>${esc(meta.course)}</span><span>${esc(meta.school)}</span></div>
		<h1>${esc(meta.title)}${key ? ' <span class="keytag">Answer key</span>' : ""}</h1>
		${meta.subtitle ? `<p class="sub">${esc(meta.subtitle)}</p>` : ""}
		<p class="name">Name: <span class="name-line"></span></p>
		<table class="points">
			<thead><tr><th>Section</th><th>Points</th><th>Score</th></tr></thead>
			<tbody>${rows}</tbody>
			<tfoot><tr><td>Total</td><td>${total}</td><td></td></tr>${extra ? `<tr class="extra"><td>Bonus (extra)</td><td>${extra}</td><td></td></tr>` : ""}</tfoot>
		</table>
		<div class="cover-rules">
			<h2 class="plain">Before you start</h2>
			${paras}
		</div>
	</section>`;
}

/**
 * The key's last page, for the instructor: each section's type, points, minutes and sources, then the guide's lists.
 * Empty when the test gives none of them.
 * @param {Meta} meta
 * @param {Section[]} sections
 */
export function guide(meta, sections) {
	const has = (field) => sections.some((s) => s[field] !== undefined);
	if (!meta.guide?.length && !has("minutes") && !has("taught") && !has("type")) return "";
	const cols = [["type", "Type"], ["minutes", "Minutes"], ["taught", "Taught in"]].filter(([field]) => has(field));
	const total = sections.reduce((sum, s) => sum + s.points, 0);
	const minutes = sections.reduce((sum, s) => sum + (s.minutes ?? 0), 0);
	const extra = bonusOf(sections);
	const foot = (field) => (field === "minutes" ? `${minutes}${meta.minutes ? ` of ${meta.minutes}` : ""}` : "");
	const table = `<table class="bp"><thead><tr><th>Section</th>${cols.map(([, h]) => `<th>${h}</th>`).join("")}<th>Points</th></tr></thead>
		<tbody>${sections.map((s) => `<tr><td>${s.n} · ${esc(s.title)}</td>${cols.map(([field]) => `<td>${s[field] ?? ""}</td>`).join("")}<td>${s.points}</td></tr>`).join("")}</tbody>
		<tfoot><tr><td>Total</td>${cols.map(([field]) => `<td>${foot(field)}</td>`).join("")}<td>${total}</td></tr>${extra ? `<tr><td>Bonus (extra)</td>${cols.map(() => "<td></td>").join("")}<td>${extra}</td></tr>` : ""}</tfoot></table>`;
	const lists = (meta.guide ?? []).map((g) => `<h3>${esc(g.heading)}</h3><ul>${g.items.map((i) => `<li>${i}</li>`).join("")}</ul>`).join("");
	return `<section class="sec guide">
		<h2><span>Marking guide · instructor only</span><span class="pts">not for students</span></h2>
		${table}
		${lists}
	</section>`;
}

/**
 * Wrap sections in a complete HTML document.
 * @param {Meta} meta
 * @param {(Section & { html: string })[]} sections `html` comes from `section()`
 * @param {{ key: boolean, extraCss?: string }} opts
 * @returns {string}
 */
export function buildDocument(meta, sections, { key, extraCss = "" }) {
	return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(meta.title)}${key ? " · Key" : ""}</title>
<style>${baseCss()}${extraCss}</style></head>
<body class="${key ? "key" : ""}">
${cover(meta, sections, key)}
${sections.map((s) => s.html).join("\n")}
${key ? guide(meta, sections) : ""}
</body></html>`;
}

/**
 * The scan key: answers only, one compact table per section, for grading at speed.
 * @param {Meta} meta
 * @param {(Section & { answers: import("./items.js").Answer[] })[]} sections
 * @param {{ extraCss?: string }} [opts]
 * @returns {string}
 */
export function buildScanKey(meta, sections, { extraCss = "" } = {}) {
	const total = checkPoints(sections, meta.total);
	const row = (a) => `<tr><td class="q">${a.n}</td><td class="a">${a.answer}</td><td class="p">${a.points}</td></tr>`;
	const body = sections
		.map((s) => `<section class="qs"><h2><span>${s.n} · ${esc(s.title)}</span><span>${s.points} pts</span></h2><table class="qk"><tbody>${s.answers.map(row).join("")}</tbody></table></section>`)
		.join("\n");
	return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(meta.title)} · Scan key</title>
<style>${baseCss()}${extraCss}</style></head>
<body class="key scan">
<header class="qh"><h1>${esc(meta.title)} <span class="keytag">Scan key</span></h1><p>${meta.subtitle ? `${esc(meta.subtitle.split(" · ")[0])} · ` : ""}<b>Total ${total}</b></p></header>
${body}
</body></html>`;
}

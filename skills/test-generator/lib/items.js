/**
 * Question and layout helpers for printed tests.
 * Every helper takes `key`: false builds the student copy, true the answer key.
 * Each returns an HTML string; nothing here touches the disk.
 */

/**
 * @param {unknown} s
 * @returns {string} `s` with HTML special characters escaped
 */
export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** @param {string} s @returns {string} `s` as inline code */
export const code = (s) => `<code>${esc(s)}</code>`;

/** @param {string} s @returns {string} `s` in monospace with its line breaks kept, for printed output */
export const mono = (s) => `<span class="mono">${esc(s).replace(/\n/g, "<br>")}</span>`;

const stems = [];

/** Remember a question's wording, so the practice worksheet can be checked against it. */
const note = (text) => {
	const plain = String(text).replace(/<[^>]*>/g, " ").replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim();
	if (plain) stems.push(plain);
};

/** @returns {string[]} the wording of every question built since the last reset */
export const recordedStems = () => [...stems];

/** Forget the recorded wording. Build the test and the key from a clean slate. */
export const resetStems = () => void (stems.length = 0);

/**
 * @typedef {object} Answer
 * @property {string} n the item number, or a range such as "1–6"
 * @property {string} answer HTML
 * @property {string} [points] e.g. "2" or "+1"
 */

const answers = [];

/** Record an answer for the scan key. */
const record = (n, answer, points = "") => void answers.push({ n: String(n), answer: String(answer), points: String(points) });

/** @returns {Answer[]} the answers recorded since the last call, and forget them */
export const takeAnswers = () => answers.splice(0);

export const letters = "abcdefghijkl";
export const LETTERS = "ABCDEFGHIJKL";

/**
 * Build a syntax highlighter backed by Prism.
 * @param {object} Prism the loaded prismjs module
 * @param {string} lang a Prism language id, e.g. `markup`, `css`, `python`
 */
export function highlighter(Prism, lang) {
	const grammar = Prism.languages[lang];
	if (!grammar) throw new Error(`Prism has no "${lang}" grammar. Load it with require("prismjs/components/index.js")(["${lang}"]).`);
	/** @param {string} src @returns {string} highlighted HTML */
	const hl = (src) => Prism.highlight(src, grammar, lang);
	const lines = (src) => (Array.isArray(src) ? src : src.split("\n"));
	/**
	 * A code block.
	 * @param {string | string[]} src
	 * @param {{ numbered?: boolean, bad?: number[], key?: boolean }} [opts] `bad` lists 0-based lines the key marks
	 */
	const pre = (src, { numbered = false, bad = [], key = false } = {}) => {
		const body = lines(src)
			.map((line, i) => {
				const mark = key && bad.includes(i) ? " badline" : "";
				const gutter = numbered ? `<span class="ln">${i + 1}</span>` : "";
				return `<span class="cl${mark}">${gutter}${hl(line) || " "}</span>`;
			})
			.join("");
		return `<pre class="language-${lang}">${body}</pre>`;
	};
	/**
	 * Code with ruled gaps to fill: `____` is one gap, `{1}`, `{2}`… are numbered gaps.
	 * @param {string | string[]} src
	 * @param {string | Record<string, string>} fills the answer for `____`, or for each number
	 * @param {boolean} key
	 * @param {{ numbered?: boolean }} [opts]
	 */
	const gapped = (src, fills, key, { numbered = false } = {}) => {
		const fill = (n) => esc(typeof fills === "string" ? fills : fills[n]);
		const body = lines(src)
			.map((line, i) => {
				const marked = hl(line.replace(/\{(\d+)\}/g, "QGAP$1Q").replace(/_{4,}/g, "QGAP0Q"));
				const html = marked.replace(/QGAP(\d+)Q/g, (_, n) => `<span class="gap${key ? " key" : ""}">${n === "0" ? "" : `<span class="gn">${n}</span>`}${key ? fill(n === "0" ? "" : n) : ""}</span>`);
				return `<span class="cl">${numbered ? `<span class="ln">${i + 1}</span>` : ""}${html || " "}</span>`;
			})
			.join("");
		return `<pre class="language-${lang} gapped">${body}</pre>`;
	};
	return { hl, pre, gapped };
}

/**
 * The box a student writes a letter in.
 * @param {string} answer the letter the key shows
 * @param {boolean} key
 */
export const letterBox = (answer, key) => `<span class="lbox">${key ? `<span class="ans">${answer}</span>` : ""}</span>`;

/**
 * A bordered box to write in, with a small caption inside; the key fills it.
 * @param {{ answer: string, key: boolean, caption?: string, height?: string }} p `answer` is HTML; `height` is a CSS length
 */
export const answerBox = ({ answer, key, caption = "Answer", height }) =>
	`<div class="abox"${height ? ` style="--h: ${height}"` : ""}>${caption ? `<span class="cap">${caption}</span>` : ""}${key ? `<div class="ans">${answer}</div>` : ""}</div>`;

/** A box in a table cell that shows its answer in the key. `w` is a width class: "wide" or "". */
export const box = (answer, key, w = "") => `<td class="box ${w}">${key ? `<span class="ans">${answer}</span>` : ""}</td>`;

/** A note that exists only in the key (marking guidance, partial credit). */
export const mark = (text, key) => (key ? `<p class="mark"><b>Marking:</b> ${text}</p>` : "");

/** An instruction line under a section heading, e.g. the points per item. */
export const how = (text) => `<p class="how">${text}</p>`;

/** A sub-question prompt inside a section. */
export const rubric = (text) => {
	note(text);
	return `<p class="rubric">${text}</p>`;
};

/** Lettered choices; the key marks the right one. Short choices sit in 2 columns. */
const choiceList = (choices, answer, key) => {
	const cols = choices.every((c) => String(c).replace(/<[^>]*>/g, "").length <= 28) && choices.length > 2 ? 2 : 1;
	const items = choices.map((c, i) => `<li${key && i === answer ? ' class="hit"' : ""}><b class="l">${LETTERS[i]}</b><span>${c}</span></li>`).join("");
	return `<ol class="choices" style="--cols: ${cols}">${items}</ol>`;
};

/**
 * Multiple choice: the letter box starts the row. `answer` is the 0-based index of the right choice.
 * @param {number|string} n
 * @param {string} stem
 * @param {string[]} choices
 * @param {number} answer
 * @param {boolean} key
 * @param {{ aside?: string, points?: number }} [opts] `aside` puts a code block beside the choices
 */
export function mc(n, stem, choices, answer, key, { aside = "", points } = {}) {
	note(stem);
	record(n, `<b>${LETTERS[answer]}</b> ${choices[answer]}`, points);
	const list = choiceList(choices, answer, key);
	return `<div class="item mc">
		${letterBox(LETTERS[answer], key)}
		<div class="body"><p class="stem"><b>${n}.</b> ${stem}</p>${aside ? `<div class="aside-grid">${list}<div class="aside">${aside}</div></div>` : list}</div>
	</div>`;
}

/**
 * Choose the missing line: code with one gap (from `gapped`), then the letter box and the choices.
 * @param {{ n: number|string, stem: string, code: string, choices: string[], answer: number, key: boolean, points?: number }} p
 */
export function completeLine({ n, stem, code: codeHtml, choices, answer, key, points }) {
	note(stem);
	record(n, `<b>${LETTERS[answer]}</b> ${choices[answer]}`, points);
	return `<div class="item cline">
		<p class="stem"><b>${n}.</b> ${stem}</p>
		<div class="indent">${codeHtml}</div>
		<div class="cl-choices">${letterBox(LETTERS[answer], key)}${choiceList(choices, answer, key)}</div>
	</div>`;
}

/**
 * Short answer with writing lines. The key prints `answer` in red.
 * @param {{ lines?: number, aside?: string, points?: number }} [opts] `aside` is a code block above the lines
 */
export function fill(n, stem, answer, key, { lines = 1, aside = "", points } = {}) {
	note(stem);
	record(n, answer, points);
	const rule = key ? `<p class="ans line">${answer}</p>` : Array.from({ length: lines }, () => '<p class="rule"></p>').join("");
	return `<div class="item fill"><p class="stem"><b>${n}.</b> ${stem}</p>${aside}${rule}</div>`;
}

/**
 * Labelled short rules, e.g. "Term: ____". A third value gives a row that many full-width lines.
 * @param {[string, string, number?][]} rows `[label, answer, lines]`
 */
export function labeledLines(rows, key) {
	for (const [label, answer] of rows) record(label.replace(/<[^>]*>/g, ""), answer);
	return `<div class="labeled-lines">${rows
		.map(([label, answer, n = 1]) =>
			n > 1
				? `<div class="tall"><span>${label}</span>${key ? `<span class="ans">${answer}</span>` : Array.from({ length: n }, () => '<span class="full-rule"></span>').join("")}</div>`
				: `<div><span>${label}</span>${key ? `<span class="ans">${answer}</span>` : '<span class="short-rule"></span>'}</div>`,
		)
		.join("")}</div>`;
}

/**
 * A term bank as a stacked list, 1 per line.
 * @param {string[]} terms HTML
 * @param {{ lettered?: boolean }} [opts] false for a word bank, where students write the word itself
 */
export const bankList = (terms, { lettered = true } = {}) =>
	`<div class="bank-stack">${terms.map((t, i) => `<div class="bs-row">${lettered ? `<b>${LETTERS[i]}</b>` : ""}<span>${t}</span></div>`).join("")}</div>`;

/**
 * Check a bank against its answers: every answer is in the bank, none twice (unless `repeats`), and exactly `unused` are left over.
 * @param {string} name for the error message
 * @param {string[]} bank
 * @param {string[]} picks the answer for each row
 * @param {{ unused?: string[], repeats?: boolean }} [opts]
 * @returns {string} one result line
 */
export function checkBank(name, bank, picks, { unused = [], repeats = false } = {}) {
	const missing = picks.filter((a) => !bank.includes(a));
	if (missing.length) throw new Error(`${name}: not in the bank: ${missing.join(", ")}`);
	if (!repeats && new Set(picks).size !== picks.length) throw new Error(`${name}: an answer is used twice`);
	const left = bank.filter((b) => !picks.includes(b));
	if (left.join("\n") !== unused.join("\n")) throw new Error(`${name}: unused ${left.join(", ") || "none"}, expected ${unused.join(", ") || "none"}`);
	return `${name}: ${picks.length} answers, unused ${left.length ? left.join(", ") : "none"}`;
}

/** One scan-key row for a run of lettered answers. */
const recordRun = (start, picks, points) => record(picks.length > 1 ? `${start}–${start + picks.length - 1}` : start, picks.map((p, i) => `${start + i} <b>${p}</b>`).join(" · "), points ?? picks.length);

/**
 * Matching from a shared lettered bank: a letter box and a row per item, the bank stacked in a rail on the right.
 * @param {{ bank: string[], rows: [string, number][], key: boolean, title?: string, start?: number, exact?: boolean }} p
 *   `rows` are `[label, bankIndex]`; `exact` refuses a bank with a term left over or used twice
 */
export function matching({ bank, rows, key, title = "", start = 1, exact = false }) {
	for (const [label] of rows) note(label);
	if (exact) checkBank(title || "matching", bank, rows.map(([, a]) => bank[a]));
	recordRun(start, rows.map(([, a]) => LETTERS[a]));
	const body = rows
		.map(
			([label, a], i) =>
				`<tr><td class="lcell">${letterBox(LETTERS[a], key)}</td><td class="num">${start + i}.</td><td class="def">${label}</td>${i === 0 ? `<td class="rail" rowspan="${rows.length}">${bankList(bank)}</td>` : ""}</tr>`,
		)
		.join("");
	return `<div class="match-block">${title ? `<p class="bank-title">${title}</p>` : ""}<table class="match-rows"><tbody>${body}</tbody></table></div>`;
}

/**
 * Term to definition matching: term and box on the left, lettered definitions on the right.
 * @param {{ terms: [string, number][], defs: string[], key: boolean, start?: number }} p `terms` are `[term, defIndex]`
 */
export function termMatch({ terms, defs, key, start = 1 }) {
	for (const def of defs) note(def);
	recordRun(start, terms.map(([, a]) => LETTERS[a]));
	const rows = terms.map(
		([term, a], i) => `<tr><td class="lcell">${letterBox(LETTERS[a], key)}</td><td class="term"><b>${start + i}.</b> ${term}</td><td class="def"><b>${LETTERS[i]}.</b> ${defs[i]}</td></tr>`,
	);
	return `<table class="term-table"><tbody>${rows.join("")}</tbody></table>`;
}

/**
 * Name the part: numbered code, then a row per part with its line, the code it points at, and a letter box; the bank sits in the rail.
 * @param {{ code: string, bank: string[], rows: [number, string, number][], key: boolean, start?: number, exact?: boolean }} p
 *   `code` is a numbered `pre`; `rows` are `[line, the code shown, bankIndex]`
 */
export function partMatch({ code: codeHtml, bank, rows, key, start = 1, exact = false }) {
	if (exact) checkBank("parts", bank, rows.map(([, , a]) => bank[a]));
	record(rows.length > 1 ? `${start}–${start + rows.length - 1}` : start, rows.map(([line, bit, a]) => `L${line} ${code(bit)} <b>${LETTERS[a]}</b>`).join(" · "), rows.length);
	const body = rows
		.map(
			([line, bit, a], i) =>
				`<tr><td class="lcell">${letterBox(LETTERS[a], key)}</td><td class="lineno">Line ${line}</td><td class="part"><span class="pchip">${code(bit)}</span>${key ? ` <span class="kt">${bank[a]}</span>` : ""}</td>${i === 0 ? `<td class="rail" rowspan="${rows.length}">${bankList(bank)}</td>` : ""}</tr>`,
		)
		.join("");
	return `<div class="indent">${codeHtml}</div><table class="match-rows parts indent"><tbody>${body}</tbody></table>`;
}

/**
 * A row of circled options per statement; the key marks the right one.
 * @param {[string, number][]} rows `[statement, optionIndex]`
 * @param {string[]} options e.g. `["Works", "Doesn't work"]`
 */
export function circleTable(rows, options, key, { start = 1 } = {}) {
	for (const [label] of rows) note(label);
	recordRun(start, rows.map(([, a]) => options[a]));
	return `<table class="works"><tbody>${rows
		.map(([label, a]) => `<tr><td>${label}</td>${options.map((o, i) => `<td class="opt ${key && i === a ? "hit" : ""}">${o}</td>`).join("")}</tr>`)
		.join("")}</tbody></table>`;
}

/**
 * A snippet per row: pick a letter from the legend in the rail. The key names the answer and marks the offending line.
 * @param {{ legend: string[], rows: { pre: (key: boolean) => string, answer: number, context?: string }[], key: boolean, start?: number, rail?: string }} p
 *   `context` is a short line above the snippet; `rail` adds a figure under the legend (a folder listing, a data file)
 */
export function judgeTable({ legend, rows, key, start = 1, rail = "" }) {
	recordRun(start, rows.map((r) => LETTERS[r.answer]));
	const body = rows
		.map(
			(r, i) =>
				`<tr><td class="num">${start + i}.</td><td class="lcell">${letterBox(LETTERS[r.answer], key)}</td><td class="snip">${r.context ? `<p class="ctx">${r.context}</p>` : ""}${r.pre(key)}${key ? `<p class="kt">${legend[r.answer]}</p>` : ""}</td>${i === 0 ? `<td class="rail" rowspan="${rows.length}">${bankList(legend)}${rail}</td>` : ""}</tr>`,
		)
		.join("");
	return `<table class="judge-table"><tbody>${body}</tbody></table>`;
}

/**
 * Table with blank cells to complete; the key fills them in. Plain strings are given cells.
 * @param {{ head: string[], rows: (string | { answer: string })[][], key: boolean, n?: number|string, points?: number }} p
 */
export function blankTable({ head, rows, key, n, points }) {
	if (n !== undefined) record(n, rows.map((row) => row.filter((c) => typeof c !== "string").map((c) => c.answer).join(" · ")).join("<br>"), points);
	const th = head.map((h) => `<th>${h}</th>`).join("");
	const tr = rows
		.map((row) => `<tr>${row.map((cell) => (typeof cell === "string" ? `<td class="given">${cell}</td>` : `<td class="cell">${key ? `<span class="ans">${cell.answer}</span>` : ""}</td>`)).join("")}</tr>`)
		.join("");
	return `<table class="grid blank-table"><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table>`;
}

/**
 * Trace a loop: the code, then a trace table with a "before" row and a row per pass, then the last line's output.
 * @param {object} p
 * @param {number|string} p.n
 * @param {string} p.stem what to trace, e.g. "this loop"
 * @param {string} p.code a numbered `pre`
 * @param {string[]} p.cols the variables, as headings
 * @param {string[]} p.before the starting values (not scored; blank on the student copy)
 * @param {string[][]} p.rows the values at the end of each pass
 * @param {string} p.output what the last line prints
 * @param {boolean} p.key
 * @param {number} [p.spare] blank rows after the last pass, so the row count does not give the answer away
 * @param {string} [p.points] e.g. "6 points" or "4 bonus points"
 * @param {string} [p.outputPoints] e.g. "2 points"
 * @param {boolean} [p.bonus] draw it as a bonus
 */
export function traceTable({ n, stem, code: codeHtml, cols, before, rows, output, key, spare = 1, points = "", outputPoints = "", bonus = false }) {
	note(stem);
	record(bonus ? "Bonus" : n, `${rows.map((r) => r.map(esc).join(" · ")).join(" | ")}<br>prints ${mono(output)}`, points && `${bonus ? "+" : ""}${parseInt(points, 10)}`);
	const head = `<tr><th>Pass</th>${cols.map((c) => `<th>${code(c)}</th>`).join("")}</tr>`;
	const first = `<tr class="given"><td class="n">before</td>${before.map((v) => `<td class="cell">${key ? `<span class="ans mono">${esc(v)}</span>` : ""}</td>`).join("")}</tr>`;
	const passes = [...rows, ...Array.from({ length: spare }, () => null)]
		.map((r, i) => `<tr><td class="n">${i + 1}</td>${cols.map((_, j) => `<td class="cell">${key && r ? `<span class="ans mono">${esc(r[j])}</span>` : ""}</td>`).join("")}</tr>`)
		.join("");
	return `<div class="item trace${bonus ? " bonusq" : ""}">
		<p class="stem"><b>${bonus ? "Bonus" : n}.</b> Trace ${stem}. Fill in 1 row for each pass, with the values <b>at the end of that pass</b>. You may not need every row.${points ? ` <i>${points}</i>` : ""}</p>
		<div class="indent">${codeHtml}<table class="grid trace-table"><thead>${head}</thead><tbody>${first}${passes}</tbody></table></div>
		<div class="out-line"><span>What does the last line print?${outputPoints ? ` <i>${outputPoints}</i>` : ""}</span><span class="wline">${key ? mono(output) : ""}</span></div>
	</div>`;
}

/**
 * @typedef {object} OutputItem
 * @property {number|string} n
 * @property {string} code a `pre`
 * @property {string} answer the output, as plain text
 * @property {boolean} [wide] give it the whole row (for long lines)
 * @property {string} [height] the output box's height, a CSS length
 * @property {string} [stem] a line above the code
 * @property {number} [points]
 */

/**
 * Predict the output: short programs 2 to a row, each with an output box under it.
 * A wide item takes the whole row; a half-width item left alone on its row puts its box beside the code.
 * @param {OutputItem[]} items
 * @param {boolean} key
 */
export function outputGrid(items, key) {
	let col = 0;
	const cells = items.map((item, i) => {
		if (item.stem) note(item.stem);
		record(item.n, mono(item.answer), item.points);
		const alone = !item.wide && col === 0 && (i + 1 === items.length || items[i + 1].wide);
		col = item.wide ? 0 : (col + 1) % 2;
		const style = item.wide ? "--span: 2" : alone ? "--span: 2; --layout: side" : "--span: 1";
		return `<div class="pcell" style="${style}"><b class="pn">${item.n}.</b><div class="pbody">${item.stem ? `<p class="stem">${item.stem}</p>` : ""}<div class="pwork">${item.code}${answerBox({ answer: mono(item.answer), key, caption: "Output", height: item.height })}</div></div></div>`;
	});
	return `<div class="pgrid">${cells.join("")}</div>`;
}

/**
 * An open-ended bonus in a dashed box, with a large box to write in.
 * @param {string} stem
 * @param {string} sample the model answer the key shows
 * @param {boolean} key
 * @param {{ points?: number, height?: string, label?: string }} [opts]
 */
export function bonus(stem, sample, key, { points = 1, height = "1.3in", label = "Bonus" } = {}) {
	note(stem);
	record(label, sample, `+${points}`);
	return `<div class="item bonusq"><p class="stem"><b>${label}.</b> ${stem} <i>${points} bonus point${points === 1 ? "" : "s"}</i></p>${answerBox({ answer: sample, key, caption: "", height })}</div>`;
}

/**
 * A data table printed on the paper; `keys` are underlined as primary keys.
 * @param {{ caption: string, head: string[], rows: string[][], keys?: string[] }} p
 */
export const dataTable = ({ caption, head, rows, keys = [] }) =>
	`<table class="data"><caption>${caption}</caption><thead><tr>${head.map((h) => `<th>${keys.includes(h) ? `<u>${h}</u>` : h}</th>`).join("")}</tr></thead><tbody>${rows
		.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`)
		.join("")}</tbody></table>`;

/**
 * An empty result grid for a query; the key fills it.
 * @param {{ head: string[], rows: string[][], blanks: number, key: boolean, n?: number|string, points?: number }} p `blanks` rows are drawn, at least as many as `rows`
 */
export function resultGrid({ head, rows, blanks, key, n, points }) {
	if (n !== undefined) record(n, rows.map((r) => r.map(esc).join(" ")).join(" / "), points);
	const body = Array.from({ length: Math.max(blanks, rows.length) }, (_, i) => `<tr>${head.map((_, j) => `<td class="cell">${key && rows[i] ? `<span class="ans">${esc(rows[i][j])}</span>` : ""}</td>`).join("")}</tr>`);
	return `<table class="grid result"><thead><tr>${head.map((h) => `<th>${code(h)}</th>`).join("")}</tr></thead><tbody>${body.join("")}</tbody></table>`;
}

/** A data file shown as it sits in the folder, with its name above. */
export const fileFig = (name, text) => `<figure class="datafile"><figcaption>${code(name)}</figcaption><pre class="file">${esc(text.replace(/\n$/, ""))}</pre></figure>`;

/**
 * A folder listing: which files sit beside the program.
 * @param {string} root the folder's name, e.g. "project/"
 * @param {string[]} names
 */
export function folderFig(root, names) {
	const sorted = [...names].sort();
	const tree = [root, ...sorted.map((n, i) => `${i === sorted.length - 1 ? "└── " : "├── "}${n}`)].map(esc).join("\n");
	return `<figure class="datafile"><figcaption>Files in the folder</figcaption><pre class="file">${tree}</pre></figure>`;
}

/** Put a figure (a data file) beside a code block. */
export const besideFile = (html, fig) => `<div class="with-file">${html}${fig}</div>`;

/**
 * One test section. Set `flow` to let it share a page with the section before.
 * @param {{ n: number, title: string, points: number, blurb?: string, body: string, flow?: boolean }} s
 */
export function section({ n, title, points, blurb, body, flow }) {
	return `<section class="sec${flow ? " flow" : ""}">
		<h2><span>Section ${n} · ${esc(title)}</span><span class="pts">${points} points</span></h2>
		${blurb ? `<p class="blurb">${blurb}</p>` : ""}
		${body}
	</section>`;
}

/**
 * A write-in box inside an SVG figure; shows its answer in the key.
 * @param {{ size?: number }} [opts] answer font size
 */
export function svgBox(x, y, w, h, answer, key, { size = 12 } = {}) {
	const text = key ? `<text x="${x + w / 2}" y="${y + h / 2 + size * 0.36}" text-anchor="middle" font-size="${size}" class="svg-ans">${esc(answer)}</text>` : "";
	return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" class="write"/>${text}`;
}

/** A numbered dot for pointing at part of a figure. */
export const callout = (x, y, n) => `<g class="callout"><circle cx="${x}" cy="${y}" r="10"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" font-weight="700">${n}</text></g>`;

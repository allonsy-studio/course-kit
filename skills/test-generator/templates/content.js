// test-generator:private
/**
 * __COURSE__ · __TEST__ content. `node __FILE__.js` writes the test, its key and its scan key next to this file.
 * KEY=1 builds only the keys. HTML=1 also writes the HTML. VERIFY_ONLY=1 stops after the checks.
 */
import { buildTest } from "../lib/build.js";
import { bonus, checkBank, code, circleTable, fill, how, highlighter, mark, matching, mc, outputGrid, termMatch } from "../lib/items.js";
import { load } from "../lib/render.js";

const Prism = load("prismjs");
const { pre } = highlighter(Prism, "markup");

const meta = {
	slug: "__SLUG__",
	file: "__FILE__",
	course: "__COURSE__",
	school: "__SCHOOL__",
	title: "__TEST__",
	subtitle: "__DATE__ · __MINUTES__ minutes · 100 points",
	footer: "__COURSE__ · __TEST__",
	minutes: __MINUTES__,
	guide: [{ heading: "General rules", items: ["No credit for margin work: score the answers only."] }],
};

/** Banks: every term is used once, checked before anything is built. */
const termBank = ["A page region with a role", "An element with no closing tag", "The set of children an element may have"];
const termRows = [["landmark", 0], ["void element", 1], ["content model", 2]];

/** One function per section; each takes `key` (true builds the answer key). */
const sections = [
	(key) => ({
		n: 1,
		title: "Multiple Choice",
		points: 40,
		minutes: 15,
		taught: "Weeks 1–2",
		blurb: "What the first weeks covered.",
		body: `
		${how("Multiple choice · 4 points each · Write the letter of the one best answer in the box.")}
		${mc(1, "Which element holds the page's main content?", ["The " + code("<div>"), "The " + code("<main>"), "The " + code("<section>"), "The " + code("<body>")], 1, key, { points: 4 })}
		${mc(2, "What does the browser build from the page's tags?", ["A screenshot", "The DOM tree", "A CSS file", "A server"], 1, key, { aside: pre(["<ul>", "  <li>One</li>", "</ul>"]), points: 4 })}
		${mark("2 points for naming the tree without the word DOM.", key)}
		`,
	}),
	(key) => ({
		n: 2,
		title: "What Does It Show?",
		points: 30,
		minutes: 15,
		bonus: 1,
		blurb: "Every snippet here works. Write exactly what the browser shows.",
		body: `
		${outputGrid([
			{ n: 1, code: pre(["<p>Hi <b>there</b></p>"]), answer: "Hi there", points: 5 },
			{ n: 2, code: pre(["<ol>", "  <li>One</li>", "  <li>Two</li>", "</ol>"]), answer: "1. One\n2. Two", points: 5 },
		], key)}
		${fill(3, "Name the one attribute that links a " + code("<label>") + " to its input. <i>10 points</i>", code("for"), key, { lines: 2, points: 10 })}
		${circleTable([["It works with the keyboard", 0], ["It is announced as a button", 1]], ["Works", "Doesn't work"], key, { start: 4 })}
		${bonus("In a sentence, why does a page need exactly one " + code("<main>") + "?", "It marks the content unique to this page, so assistive tech can jump straight to it.", key)}
		`,
	}),
	(key) => ({
		n: 3,
		title: "Match the Term",
		points: 30,
		minutes: 10,
		blurb: "3 points each. Every term in a bank is used once. Write the letter in the box.",
		body:
			matching({ key, title: "HTML", bank: termBank, rows: termRows, exact: true }) +
			termMatch({ key, start: 4, terms: [["DOM", 0], ["ARIA", 1]], defs: ["The browser's tree of the page.", "Attributes that change what a screen reader says."] }),
	}),
];

const { files } = await buildTest({
	meta,
	sections,
	verify: () => [checkBank("3 · HTML", termBank, termRows.map(([, i]) => termBank[i]))],
	outDir: import.meta.dirname,
});
console.log(files.map((file) => `wrote ${file}`).join("\n"));

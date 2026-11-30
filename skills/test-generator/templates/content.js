// test-generator:private
/**
 * __COURSE__ · __TEST__ content. `node __FILE__.js` writes the test, its key and its scan key next to this file.
 * KEY=1 builds only the keys. HTML=1 also writes the HTML. VERIFY_ONLY=1 stops after the checks.
 */
import { buildTest } from "../lib/build.js";
import { bonus, checkBank, code, circleTable, fill, how, highlighter, mark, matching, mc, outputGrid, termMatch } from "../lib/items.js";
import { load } from "../lib/render.js";

const Prism = load("prismjs");
load("prismjs/components/index.js")?.(["python"]);
const { pre } = highlighter(Prism, "python");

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
const termBank = ["The part that carries out instructions", "A named place that holds a value", "A list of steps that solves a problem"];
const termRows = [["processor", 0], ["variable", 1], ["algorithm", 2]];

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
		${mc(1, "How many different values can one bit hold?", ["One", "Two", "Eight", "Ten"], 1, key, { points: 4 })}
		${mc(2, "What does this program print?", ["2", "4", code("x + 2"), "Nothing"], 1, key, { aside: pre(["x = 2", "x = x + 2", "print(x)"]), points: 4 })}
		${mark("2 points for 4 written outside the box.", key)}
		`,
	}),
	(key) => ({
		n: 2,
		title: "What Does It Print?",
		points: 30,
		minutes: 15,
		bonus: 1,
		blurb: "Every snippet here runs. Write exactly what Python prints.",
		body: `
		${outputGrid([
			{ n: 1, code: pre(['print("Hi " + "there")']), answer: "Hi there", points: 5 },
			{ n: 2, code: pre(["for n in range(3):", "    print(n)"]), answer: "0\n1\n2", points: 5 },
		], key)}
		${fill(3, "Write the number 5 in binary. <i>10 points</i>", code("101"), key, { lines: 2, points: 10 })}
		${circleTable([[code("print(2 + 2)"), 0], [code("print(2 +)"), 1]], ["Runs", "Error"], key, { start: 4 })}
		${bonus("In a sentence, why do computers store everything in binary?", "Their circuits have two states, on and off, so two digits can describe every value.", key)}
		`,
	}),
	(key) => ({
		n: 3,
		title: "Match the Term",
		points: 30,
		minutes: 10,
		blurb: "3 points each. Every term in a bank is used once. Write the letter in the box.",
		body:
			matching({ key, title: "Vocabulary", bank: termBank, rows: termRows, exact: true }) +
			termMatch({ key, start: 4, terms: [["CPU", 0], ["RAM", 1]], defs: ["The chip that carries out instructions.", "Memory that holds what a running program is using."] }),
	}),
];

const { files } = await buildTest({
	meta,
	sections,
	verify: () => [checkBank("3 · Vocabulary", termBank, termRows.map(([, i]) => termBank[i]))],
	outDir: import.meta.dirname,
});
console.log(files.map((file) => `wrote ${file}`).join("\n"));

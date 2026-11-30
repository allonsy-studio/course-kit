# Question types

Every helper is in `lib/items.js` and takes `key`. `key` false builds the student copy; true builds the answer key. A helper returns HTML; join them in a section's `body`.

Students write letters in one kind of box everywhere (`letterBox`), and choices are lettered `A`, `B`, `C`. A bank sits in a grey rail beside the rows it serves.

| Helper | Use for | Call |
|---|---|---|
| `mc` | Multiple choice, letter box first | `mc(n, stem, choices, answerIndex, key, { aside, points })` |
| `completeLine` | Choose the missing line of a program | `completeLine({ n, stem, code: gapped(src, fill, key), choices, answer, key })` |
| `fill` | Short answer on writing lines | `fill(n, stem, answer, key, { lines, aside, points })` |
| `labeledLines` | `Term: ____` rows; a third value gives that many full lines | `labeledLines([[label, answer, lines], …], key)` |
| `matching` | Rows matched to a lettered bank in the rail | `matching({ title, bank, rows: [[label, bankIndex], …], key, start, exact })` |
| `termMatch` | Terms on the left, lettered definitions on the right | `termMatch({ terms: [[term, defIndex], …], defs, key, start })` |
| `partMatch` | Name the part of a numbered program from a bank | `partMatch({ code, bank, rows: [[line, "the code", bankIndex], …], key, start })` |
| `circleTable` | Circle one option per statement | `circleTable([[statement, optionIndex], …], ["Works", "Doesn't work"], key, { start })` |
| `judgeTable` | A snippet per row, pick its letter from the legend (errors, valid or not) | `judgeTable({ legend, rows: [{ pre: (key) => html, answer, context }], key, rail })` |
| `outputGrid` | Predict the output, 2 to a row | `outputGrid([{ n, code, answer, wide, height }], key)` |
| `traceTable` | Trace a loop pass by pass, then its output | `traceTable({ n, stem, code, cols, before, rows, output, key, points, outputPoints })` |
| `blankTable` | A table with cells to complete (truth tables too) | `blankTable({ head, rows: [["x", { answer: "3" }]], key, n })` |
| `resultGrid` | The rows a query returns | `resultGrid({ head, rows, blanks, key, n })` |
| `bonus` | An open-ended bonus in a dashed box | `bonus(stem, sample, key, { points, height })` |
| `highlighter` | Code: `const { pre, gapped } = highlighter(Prism, "python")` | `pre(src, { numbered, bad, key })`, `gapped(src, fills, key)` |
| `dataTable`, `fileFig`, `folderFig`, `besideFile` | Data a program reads: a table, a file, the folder listing | `besideFile(pre(src), fileFig("pets.txt", text))` |
| `answerBox`, `letterBox`, `bankList` | The pieces, for a layout of your own | `bankList(terms, { lettered: false })` is a word bank |
| `svgBox`, `callout` | Write-in boxes and numbered dots inside an SVG figure | `svgBox(x, y, w, h, answer, key)` |
| `mark` | Marking note, key only | `mark("2 for …", key)` |
| `how`, `rubric` | The how-to-answer line, and a sub-question prompt | `how("2 points each")` |

`n` is the item number, printed bold. `start` numbers a block that follows another. Choices, stems and answers are HTML, so use `code("<li>")` for inline code; `esc` escapes text and `mono` shows printed output.

In `gapped`, `____` is one gap and `{1}`, `{2}`… are numbered gaps; `fills` is the one answer, or an object of answers by number.

## A section

```js
(key) => ({
	n: 3,
	title: "Loops",
	points: 20,
	bonus: 1,
	minutes: 15,
	taught: "Week 6",
	blurb: "What a loop repeats.",
	body: `
		${how("Multiple choice · 2 points each")}
		${mc(1, "How many times does " + code("range(3)") + " run the loop body?", ["2", "3", "4"], 1, key, { points: 2 })}
		${bonus("Why does " + code("range(3)") + " stop before 3?", "The stop value is excluded.", key)}
	`,
});
```

Points across sections must total `meta.total` (default 100); the build stops otherwise. `bonus` is the section's extra points, outside the total, and adds a "Bonus (extra)" row to the cover. `type`, `minutes` and `taught` fill the marking guide at the end of the key; `meta.minutes` is the time allowed and `meta.guide` adds lists under it (`[{ heading, items }]`).

## The scan key

Every helper records its answer, so the build also writes `<file>-scan-key.pdf`: one compact table per section, answers only, for grading at speed. A run of letters (a matching block, a judge table) is one row. Pass `points` to show an item's points. A section can return `scan: [{ n, answer, points }]` to replace what its items recorded.

## Checks before building

Give `buildTest` a `verify` function that returns one line per check. It runs before anything is rendered, writes `<file>-verify.txt` beside the test, and `VERIFY_ONLY=1` stops there.

- `checkBank(name, bank, answers, { unused, repeats })`: every answer is in the bank, none twice, and exactly `unused` are left over. `matching` and `partMatch` run it themselves with `exact: true`.
- `checkSnippets(snippets, { files })` from `lib/python-check.js`, for a Python course.

## Checked Python

Give every snippet an id, its source and the exact output. `files` are written beside each snippet, for programs that open them.

```js
import { checkSnippets, choiceSnippets } from "../lib/python-check.js";

const files = { "pets.txt": "cat|3\ndog|5\n" };
const line = { id: "7.1", src: ['f = open("pets.txt")', "____", "print(len(lines))"], choices: ["lines = f.readlines()", "lines = f.read"], answer: 0, expect: "2" };
const snippets = [{ id: "3.1", src: "for i in range(3):\n    print(i)", expect: "0\n1\n2" }, { id: "2.1", src: ["d = {}", "d['x']"], expect: "", mode: "error", error: "KeyError", line: 2 }, ...choiceSnippets(line)];
await buildTest({ meta, sections, verify: () => checkSnippets(snippets, { files }) });
```

Modes: `run` (exact output), `syntax` (must fail to compile), `hang` (must still be running, for infinite loops), `error` (must stop with `error` on `line`, after printing `expect`), `wrong` (a wrong choice: must not print `expect` cleanly). `choiceSnippets` makes the right choice a `run` and every other a `wrong`. `stdin` feeds `input()`.

## Layout

The stylesheet is `lib/styles.css`. A test adds its own CSS with `css` in `buildTest`. Letter paper, 0.75-inch margins, a page-numbered footer; the keys' footers also name the test. Variants are custom properties: `--cols` on `ol.choices`, `--h` on `.abox`, `--span` and `--layout: side` on an output cell.

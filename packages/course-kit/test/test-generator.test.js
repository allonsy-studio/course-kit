/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "vitest";

import { checkPoints } from "../skills/test-generator/lib/document.js";
import { assertPrivate, overlap, resolveOutDir, scan } from "../skills/test-generator/lib/guard.js";
import { checkBank, code, highlighter, mc, outputGrid, recordedStems, resetStems, takeAnswers, termMatch } from "../skills/test-generator/lib/items.js";
import { checkSnippet, choiceSnippets } from "../skills/test-generator/lib/python-check.js";
import { load } from "../skills/test-generator/lib/render.js";
import { scaffold } from "../skills/test-generator/scripts/start.js";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "test-generator-"));

/** A git repository with one committed file. */
const repo = () => {
	const dir = tmp();
	for (const args of [["init", "-q"], ["config", "user.email", "t@example.com"], ["config", "user.name", "T"]]) execFileSync("git", ["-C", dir, ...args]);
	fs.writeFileSync(path.join(dir, "README.md"), "# course\n");
	execFileSync("git", ["-C", dir, "add", "."]);
	execFileSync("git", ["-C", dir, "commit", "-q", "-m", "init"]);
	return dir;
};

test("a multiple-choice item shows its answer only in the key", () => {
	const student = mc(1, `Pick ${code("<b>")}`, ["a", "b"], 1, false);
	const key = mc(1, `Pick ${code("<b>")}`, ["a", "b"], 1, true);
	expect(student).not.toMatch(/class="ans"|class="hit"/);
	expect(key).toMatch(/class="ans">B</);
	expect(key).toMatch(/class="hit"/);
});

test("items remember their wording, for the worksheet check", () => {
	resetStems();
	mc(1, "Which <b>part</b> runs a program's instructions?", ["x"], 0, false);
	termMatch({ terms: [["CPU", 0]], defs: ["The part that carries out each instruction."], key: false });
	expect(recordedStems()).toStrictEqual(["Which part runs a program's instructions?", "The part that carries out each instruction."]);
	resetStems();
	expect(recordedStems()).toStrictEqual([]);
});

test("sections must add up to the test's points", () => {
	expect(checkPoints([{ n: 1, title: "A", points: 60 }, { n: 2, title: "B", points: 40 }])).toBe(100);
	expect(() => checkPoints([{ n: 1, title: "A", points: 60 }])).toThrow(/Points total 60, expected 100/);
});

test("tests are refused inside a repository, and allowed outside or in an ignored folder", () => {
	const dir = repo();
	expect(() => assertPrivate(path.join(dir, "tests"))).toThrow(/inside the repository/);
	fs.writeFileSync(path.join(dir, ".gitignore"), "private/\n");
	expect(() => assertPrivate(path.join(dir, "private"))).not.toThrow();
	expect(() => assertPrivate(path.join(tmp(), "cs101"))).not.toThrow();
	expect(resolveOutDir("cs101", "/somewhere")).toBe("/somewhere");
});

test("the scan finds a test, a key or a content file in the repository, and passes a clean one", () => {
	const dir = repo();
	expect(scan(dir)).toStrictEqual([]);
	fs.writeFileSync(path.join(dir, "test-2-key.pdf"), "x");
	fs.writeFileSync(path.join(dir, "notes.html"), "<!-- test-generator:private -->");
	fs.writeFileSync(path.join(dir, "ok.md"), "# fine\n");
	expect(scan(dir).sort()).toStrictEqual(["notes.html", "test-2-key.pdf"]);
});

test("the overlap check flags a copied question and passes a new one", () => {
	const stems = ["Which part of a computer carries out the instructions in a program?"];
	expect(overlap(stems, "Which part of a computer carries out the instructions in a program? processor").length).toBe(1);
	expect(overlap(stems, "Name the component that follows each step of the code you write.").length).toBe(0);
});

test("a new test builds into the private folder, with a marker, a key, and its question list", async () => {
	const out = tmp();
	const made = scaffold({ course: "cs101", name: "test-1", title: "Test 1: Binary", out });
	expect(fs.existsSync(made.content) && fs.existsSync(made.draft)).toBeTruthy();
	expect(() => scaffold({ course: "cs101", name: "test-1", title: "Again", out })).toThrow(/exists/);

	const run = spawnSync(process.execPath, [made.content], { env: { ...process.env, HTML_ONLY: "1" }, encoding: "utf8" });
	expect(run.status, run.stderr).toBe(0);
	const html = fs.readFileSync(path.join(out, "test-1.html"), "utf8");
	const key = fs.readFileSync(path.join(out, "test-1-key.html"), "utf8");
	expect(html).toMatch(/test-generator:private/);
	expect(html).not.toMatch(/class="ans"|Answer key/);
	expect(key).toMatch(/Answer key/);
	expect(key).toMatch(/class="ans"/);
	expect(key).toMatch(/Marking guide/);
	expect(html).not.toMatch(/Marking guide/);
	expect(html).toMatch(/Bonus \(extra\)/);
	const scanKey = fs.readFileSync(path.join(out, "test-1-scan-key.html"), "utf8");
	expect(scanKey).toMatch(/test-generator:private/);
	expect(scanKey).toMatch(/<td class="q">1–3<\/td><td class="a">1 <b>A<\/b> · 2 <b>B<\/b> · 3 <b>C<\/b><\/td>/);
	expect(scanKey).toMatch(/<td class="q">Bonus<\/td>.*<td class="p">\+1<\/td>/);
	expect(fs.readFileSync(path.join(out, "test-1-verify.txt"), "utf8")).toMatch(/^test-generator:private/);
	const stems = JSON.parse(fs.readFileSync(path.join(out, "test-1-stems.json"), "utf8"));
	expect(stems.some((stem) => /one bit hold/.test(stem))).toBeTruthy();
});

test("a build into a repository is refused", () => {
	const dir = repo();
	expect(() => scaffold({ course: "cs101", name: "test-1", title: "T", out: path.join(dir, "tests") })).toThrow(/inside the repository/);
});

test("the Python check agrees with Python, and catches a wrong key", ({ skip }) => {
	skip(Boolean(spawnSync("python3", ["--version"]).error), "python3 is not installed");
	expect(checkSnippet({ id: "1", src: "for i in range(2):\n    print(i)", expect: "0\n1" })).toMatch(/^1:/);
	expect(() => checkSnippet({ id: "2", src: "print(1)", expect: "2" })).toThrow(/Python check failed for 2/);
	expect(checkSnippet({ id: "3", src: "if True print(1)", expect: "", mode: "syntax" })).toMatch(/SyntaxError/);
	expect(checkSnippet({ id: "4", src: ["print(1)", "d = {}", "d['x']"], expect: "1", mode: "error", error: "KeyError", line: 3 })).toMatch(/KeyError on line 3/);
	expect(() => checkSnippet({ id: "5", src: ["d = {}", "d['x']"], expect: "", mode: "error", error: "KeyError", line: 1 })).toThrow(/on line 1, got line 2/);
	expect(checkSnippet({ id: "6", src: "print(open('a.txt').read())", expect: "hi" }, { files: { "a.txt": "hi" } })).toMatch(/"hi"/);
	const lines = choiceSnippets({ id: "7", src: ["x = 2", "____"], choices: ["print(x)", "print(y)", "print(x + 1)"], answer: 0, expect: "2" });
	expect(lines.map((s) => checkSnippet(s).replace(/ \(.*/, ""))).toStrictEqual(['7a: "2"', "7b: fails as intended", "7c: fails as intended"]);
	expect(() => checkSnippet({ id: "8", src: "print(2)", expect: "2", mode: "wrong" })).toThrow(/a wrong choice also works/);
});

test("the content file stops after its checks with VERIFY_ONLY", () => {
	const out = tmp();
	const made = scaffold({ course: "cs101", name: "test-1", title: "Test 1", out });
	const run = spawnSync(process.execPath, [made.content], { env: { ...process.env, VERIFY_ONLY: "1" }, encoding: "utf8" });
	expect(run.status, run.stderr).toBe(0);
	expect(fs.readdirSync(out).filter((f) => f.startsWith("test-1-"))).toStrictEqual(["test-1-verify.txt"]);
});

test("a bank check refuses a term used twice or left over", () => {
	expect(checkBank("b", ["x", "y"], ["y", "x"])).toMatch(/2 answers, unused none/);
	expect(() => checkBank("b", ["x", "y"], ["x", "x"])).toThrow(/used twice/);
	expect(() => checkBank("b", ["x", "y", "z"], ["x", "y"])).toThrow(/unused z, expected none/);
	expect(() => checkBank("b", ["x", "y", "z"], ["x", "y"], { unused: ["z"] })).not.toThrow();
	expect(() => checkBank("b", ["x"], ["q"])).toThrow(/not in the bank: q/);
});

test("items record their answers for the scan key, one row per run of letters", () => {
	takeAnswers();
	termMatch({ terms: [["DOM", 1], ["ARIA", 0]], defs: ["a", "b"], key: false, start: 3 });
	mc(5, "Pick", ["a", "b"], 0, false, { points: 2 });
	expect(takeAnswers()).toStrictEqual([
		{ n: "3–4", answer: "3 <b>B</b> · 4 <b>A</b>", points: "2" },
		{ n: "5", answer: "<b>A</b> a", points: "2" },
	]);
	expect(takeAnswers()).toStrictEqual([]);
});

test("a half-width output item left alone on its row puts its box beside the code", () => {
	const item = (n, wide = false) => ({ n, code: "<pre></pre>", answer: "x", wide });
	const html = outputGrid([item(1), item(2), item(3), item(4, true), item(5)], false);
	expect([...html.matchAll(/class="pcell" style="([^"]+)"/g)].map((m) => m[1])).toStrictEqual(["--span: 1", "--span: 1", "--span: 2; --layout: side", "--span: 2", "--span: 2; --layout: side"]);
});

test("gapped code numbers its gaps and fills them only in the key", ({ skip }) => {
	skip(!load("prismjs"), "prismjs is not installed");
	const { gapped } = highlighter(load("prismjs"), "markup");
	const student = gapped(["<{1} href=x>{2}</a>"], { 1: "a", 2: "Home" }, false);
	expect([...student.matchAll(/class="gn">(\d)</g)].map((m) => m[1]).join()).toBe("1,2");
	expect(student).not.toMatch(/Home/);
	expect(gapped(["<p>____</p>"], "Hi", true)).toMatch(/<span class="gap key">Hi<\/span>/);
});

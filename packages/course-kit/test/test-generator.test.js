/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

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
	assert.doesNotMatch(student, /class="ans"|class="hit"/);
	assert.match(key, /class="ans">B</);
	assert.match(key, /class="hit"/);
});

test("items remember their wording, for the worksheet check", () => {
	resetStems();
	mc(1, "Which <b>part</b> runs a program's instructions?", ["x"], 0, false);
	termMatch({ terms: [["CPU", 0]], defs: ["The part that carries out each instruction."], key: false });
	assert.deepEqual(recordedStems(), ["Which part runs a program's instructions?", "The part that carries out each instruction."]);
	resetStems();
	assert.deepEqual(recordedStems(), []);
});

test("sections must add up to the test's points", () => {
	assert.equal(checkPoints([{ n: 1, title: "A", points: 60 }, { n: 2, title: "B", points: 40 }]), 100);
	assert.throws(() => checkPoints([{ n: 1, title: "A", points: 60 }]), /Points total 60, expected 100/);
});

test("tests are refused inside a repository, and allowed outside or in an ignored folder", () => {
	const dir = repo();
	assert.throws(() => assertPrivate(path.join(dir, "tests")), /inside the repository/);
	fs.writeFileSync(path.join(dir, ".gitignore"), "private/\n");
	assert.doesNotThrow(() => assertPrivate(path.join(dir, "private")));
	assert.doesNotThrow(() => assertPrivate(path.join(tmp(), "cs101")));
	assert.equal(resolveOutDir("cs101", "/somewhere"), "/somewhere");
});

test("the scan finds a test, a key or a content file in the repository, and passes a clean one", () => {
	const dir = repo();
	assert.deepEqual(scan(dir), []);
	fs.writeFileSync(path.join(dir, "test-2-key.pdf"), "x");
	fs.writeFileSync(path.join(dir, "notes.html"), "<!-- test-generator:private -->");
	fs.writeFileSync(path.join(dir, "ok.md"), "# fine\n");
	assert.deepEqual(scan(dir).sort(), ["notes.html", "test-2-key.pdf"]);
});

test("the overlap check flags a copied question and passes a new one", () => {
	const stems = ["Which part of a computer carries out the instructions in a program?"];
	assert.equal(overlap(stems, "Which part of a computer carries out the instructions in a program? processor").length, 1);
	assert.equal(overlap(stems, "Name the component that follows each step of the code you write.").length, 0);
});

test("a new test builds into the private folder, with a marker, a key, and its question list", async () => {
	const out = tmp();
	const made = scaffold({ course: "cs101", name: "test-1", title: "Test 1: Binary", out });
	assert.ok(fs.existsSync(made.content) && fs.existsSync(made.draft));
	assert.throws(() => scaffold({ course: "cs101", name: "test-1", title: "Again", out }), /exists/);

	const run = spawnSync(process.execPath, [made.content], { env: { ...process.env, HTML_ONLY: "1" }, encoding: "utf8" });
	assert.equal(run.status, 0, run.stderr);
	const html = fs.readFileSync(path.join(out, "test-1.html"), "utf8");
	const key = fs.readFileSync(path.join(out, "test-1-key.html"), "utf8");
	assert.match(html, /test-generator:private/);
	assert.doesNotMatch(html, /class="ans"|Answer key/);
	assert.match(key, /Answer key/);
	assert.match(key, /class="ans"/);
	assert.match(key, /Marking guide/);
	assert.doesNotMatch(html, /Marking guide/);
	assert.match(html, /Bonus \(extra\)/);
	const scanKey = fs.readFileSync(path.join(out, "test-1-scan-key.html"), "utf8");
	assert.match(scanKey, /test-generator:private/);
	assert.match(scanKey, /<td class="q">1–3<\/td><td class="a">1 <b>A<\/b> · 2 <b>B<\/b> · 3 <b>C<\/b><\/td>/);
	assert.match(scanKey, /<td class="q">Bonus<\/td>.*<td class="p">\+1<\/td>/);
	assert.match(fs.readFileSync(path.join(out, "test-1-verify.txt"), "utf8"), /^test-generator:private/);
	const stems = JSON.parse(fs.readFileSync(path.join(out, "test-1-stems.json"), "utf8"));
	assert.ok(stems.some((stem) => /one bit hold/.test(stem)));
});

test("a build into a repository is refused", () => {
	const dir = repo();
	assert.throws(() => scaffold({ course: "cs101", name: "test-1", title: "T", out: path.join(dir, "tests") }), /inside the repository/);
});

test("the Python check agrees with Python, and catches a wrong key", { skip: spawnSync("python3", ["--version"]).error ? "python3 is not installed" : false }, () => {
	assert.match(checkSnippet({ id: "1", src: "for i in range(2):\n    print(i)", expect: "0\n1" }), /^1:/);
	assert.throws(() => checkSnippet({ id: "2", src: "print(1)", expect: "2" }), /Python check failed for 2/);
	assert.match(checkSnippet({ id: "3", src: "if True print(1)", expect: "", mode: "syntax" }), /SyntaxError/);
	assert.match(checkSnippet({ id: "4", src: ["print(1)", "d = {}", "d['x']"], expect: "1", mode: "error", error: "KeyError", line: 3 }), /KeyError on line 3/);
	assert.throws(() => checkSnippet({ id: "5", src: ["d = {}", "d['x']"], expect: "", mode: "error", error: "KeyError", line: 1 }), /on line 1, got line 2/);
	assert.match(checkSnippet({ id: "6", src: "print(open('a.txt').read())", expect: "hi" }, { files: { "a.txt": "hi" } }), /"hi"/);
	const lines = choiceSnippets({ id: "7", src: ["x = 2", "____"], choices: ["print(x)", "print(y)", "print(x + 1)"], answer: 0, expect: "2" });
	assert.deepEqual(lines.map((s) => checkSnippet(s).replace(/ \(.*/, "")), ['7a: "2"', "7b: fails as intended", "7c: fails as intended"]);
	assert.throws(() => checkSnippet({ id: "8", src: "print(2)", expect: "2", mode: "wrong" }), /a wrong choice also works/);
});

test("the content file stops after its checks with VERIFY_ONLY", () => {
	const out = tmp();
	const made = scaffold({ course: "cs101", name: "test-1", title: "Test 1", out });
	const run = spawnSync(process.execPath, [made.content], { env: { ...process.env, VERIFY_ONLY: "1" }, encoding: "utf8" });
	assert.equal(run.status, 0, run.stderr);
	assert.deepEqual(fs.readdirSync(out).filter((f) => f.startsWith("test-1-")), ["test-1-verify.txt"]);
});

test("a bank check refuses a term used twice or left over", () => {
	assert.match(checkBank("b", ["x", "y"], ["y", "x"]), /2 answers, unused none/);
	assert.throws(() => checkBank("b", ["x", "y"], ["x", "x"]), /used twice/);
	assert.throws(() => checkBank("b", ["x", "y", "z"], ["x", "y"]), /unused z, expected none/);
	assert.doesNotThrow(() => checkBank("b", ["x", "y", "z"], ["x", "y"], { unused: ["z"] }));
	assert.throws(() => checkBank("b", ["x"], ["q"]), /not in the bank: q/);
});

test("items record their answers for the scan key, one row per run of letters", () => {
	takeAnswers();
	termMatch({ terms: [["DOM", 1], ["ARIA", 0]], defs: ["a", "b"], key: false, start: 3 });
	mc(5, "Pick", ["a", "b"], 0, false, { points: 2 });
	assert.deepEqual(takeAnswers(), [
		{ n: "3–4", answer: "3 <b>B</b> · 4 <b>A</b>", points: "2" },
		{ n: "5", answer: "<b>A</b> a", points: "2" },
	]);
	assert.deepEqual(takeAnswers(), []);
});

test("a half-width output item left alone on its row puts its box beside the code", () => {
	const item = (n, wide = false) => ({ n, code: "<pre></pre>", answer: "x", wide });
	const html = outputGrid([item(1), item(2), item(3), item(4, true), item(5)], false);
	assert.deepEqual([...html.matchAll(/class="pcell" style="([^"]+)"/g)].map((m) => m[1]), ["--span: 1", "--span: 1", "--span: 2; --layout: side", "--span: 2", "--span: 2; --layout: side"]);
});

test("gapped code numbers its gaps and fills them only in the key", { skip: load("prismjs") ? false : "prismjs is not installed" }, () => {
	const { gapped } = highlighter(load("prismjs"), "markup");
	const student = gapped(["<{1} href=x>{2}</a>"], { 1: "a", 2: "Home" }, false);
	assert.equal([...student.matchAll(/class="gn">(\d)</g)].map((m) => m[1]).join(), "1,2");
	assert.doesNotMatch(student, /Home/);
	assert.match(gapped(["<p>____</p>"], "Hi", true), /<span class="gap key">Hi<\/span>/);
});

/**
 * Run every Python snippet on the paper, so the key prints what Python prints.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * @typedef {object} Snippet
 * @property {string} id e.g. "2.3"
 * @property {string | string[]} src the program, as text or one string per line
 * @property {string} expect the exact output the key shows (for `error`, what prints before the error)
 * @property {string} [stdin] what `input()` reads, one line per call
 * @property {"run" | "syntax" | "hang" | "error" | "wrong"} [mode]
 *   `syntax` must fail to compile; `hang` must still be running after the timeout;
 *   `error` must stop with `error` on `line`; `wrong` (a wrong choice) must not print `expect` cleanly
 * @property {string} [error] for `error`: the exception name, e.g. "KeyError"
 * @property {number} [line] for `error`: the line it is raised on, counting from 1
 */

/** Make `input()` read stdin without echoing the prompt. */
const HARNESS = ["import builtins, sys", 'builtins.input = lambda prompt="": sys.stdin.readline().rstrip("\\n")', "src = open(sys.argv[1]).read()", "exec(compile(src, 'item.py', 'exec'))"].join("\n");

/**
 * @param {Snippet} snippet
 * @param {{ files?: Record<string, string> }} [opts] `files` are written beside the program, for snippets that open them
 * @returns {string} one result line
 * @throws {Error} when Python disagrees with the key
 */
export function checkSnippet({ id, src, expect, stdin = "", mode = "run", error = "", line = 0 }, { files = {} } = {}) {
	const dir = mkdtempSync(path.join(tmpdir(), "test-check-"));
	for (const [name, text] of Object.entries(files)) writeFileSync(path.join(dir, name), text);
	writeFileSync(path.join(dir, "item.py"), `${Array.isArray(src) ? src.join("\n") : src}\n`);
	const result = spawnSync("python3", ["-I", "-u", "-c", HARNESS, "item.py"], {
		cwd: dir,
		input: stdin,
		encoding: "utf8",
		timeout: mode === "hang" ? 700 : 5000,
		maxBuffer: 64 * 1024 * 1024,
		// Python 3.13+ colours tracebacks; keep stderr plain so the error name matches.
		env: { ...process.env, PYTHON_COLORS: "0", NO_COLOR: "1" },
	});
	rmSync(dir, { recursive: true, force: true });
	const out = (result.stdout ?? "").replace(/\n$/, "");
	const fail = (why) => {
		throw new Error(`Python check failed for ${id}: ${why}\n--- stdout ---\n${out.slice(0, 400)}\n--- stderr ---\n${result.stderr}`);
	};
	if (mode === "syntax") {
		if (!/SyntaxError/.test(result.stderr) || out) fail("expected a SyntaxError before any output");
		return `${id}: SyntaxError, nothing printed`;
	}
	if (mode === "hang") {
		if (!(result.error && ["ETIMEDOUT", "ENOBUFS"].includes(result.error.code))) fail("expected the loop to still be running at the timeout");
		if (!out.startsWith(expect)) fail(`expected output to start with ${JSON.stringify(expect)}`);
		return `${id}: still running after 0.7s`;
	}
	if (mode === "error") {
		if (result.status === 0 || !new RegExp(`\\b${error}\\b`).test(result.stderr)) fail(`expected a ${error}`);
		const at = [...result.stderr.matchAll(/File "item\.py", line (\d+)/g)].map((m) => Number(m[1])).at(-1);
		if (line && at !== line) fail(`expected the ${error} on line ${line}, got line ${at}`);
		if (out !== (expect ?? "")) fail(`expected ${JSON.stringify(expect)} before the ${error}, got ${JSON.stringify(out)}`);
		return `${id}: ${error} on line ${at}`;
	}
	if (mode === "wrong") {
		if (result.status === 0 && out === expect) fail("a wrong choice also works");
		const why = result.status === 0 ? `prints ${JSON.stringify(out)}` : (result.stderr.trim().split("\n").at(-1) ?? "").split(":")[0];
		return `${id}: fails as intended (${why})`;
	}
	if (result.status !== 0) fail(`exit status ${result.status}`);
	if (expect && out !== expect) fail(`expected ${JSON.stringify(expect)}, got ${JSON.stringify(out)}`);
	return `${id}: ${JSON.stringify(out)}`;
}

/**
 * @param {Snippet[]} snippets
 * @param {{ files?: Record<string, string> }} [opts] written beside every snippet
 * @returns {string[]} one result line per snippet, with Python's version first
 */
export const checkSnippets = (snippets, opts) => [spawnSync("python3", ["--version"], { encoding: "utf8" }).stdout.trim(), ...snippets.map((s) => checkSnippet(s, opts))];

/**
 * The snippets for a "choose the missing line" item: the right line must print `expect`, and every other choice must not.
 * @param {{ id: string, src: string[], choices: string[], answer: number, expect: string }} item `src` holds one `____`, which keeps its line's indentation
 * @returns {Snippet[]}
 */
export const choiceSnippets = ({ id, src, choices, answer, expect }) =>
	choices.map((choice, i) => ({ id: `${id}${"abcdefgh"[i]}`, src: src.map((l) => l.replace(/_{4,}/, choice)), expect, mode: i === answer ? "run" : "wrong" }));

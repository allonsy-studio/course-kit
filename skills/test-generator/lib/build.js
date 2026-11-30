/**
 * Build a test, its answer key, its scan key and the question list the practice worksheet is checked against.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { buildDocument, buildScanKey, checkPoints } from "./document.js";
import { assertPrivate, MARKER, resolveOutDir } from "./guard.js";
import { recordedStems, resetStems, section, takeAnswers } from "./items.js";
import { renderPdf } from "./render.js";

/**
 * @typedef {object} Built
 * @property {string[]} files the paths written
 * @property {string[]} stems the wording of every question, for `guard.js overlap`
 */

/**
 * @typedef {import("./document.js").Section & { blurb?: string, body: string, flow?: boolean, scan?: import("./items.js").Answer[] }} BuiltSection
 * `scan` replaces the answers the section's items recorded for the scan key.
 */

/**
 * Write `<file>.pdf`, `<file>-key.pdf` and `<file>-scan-key.pdf`, always outside the repository.
 *
 * Environment: `KEY=1` builds only the keys, `HTML=1` also writes the HTML, `HTML_ONLY=1` skips the PDFs,
 * `VERIFY_ONLY=1` stops after `verify`.
 *
 * @param {object} options
 * @param {import("./document.js").Meta & { slug: string }} options.meta `slug` names the course folder, e.g. "cs101"
 * @param {((key: boolean) => BuiltSection)[]} options.sections one function per section
 * @param {() => string[] | Promise<string[]>} [options.verify] checks every answer before anything is built (e.g. `checkSnippets`); its lines go to `<file>-verify.txt`
 * @param {string} [options.css] extra CSS for this test
 * @param {string} [options.outDir] a folder; default is the course's folder under `$COURSE_TESTS_DIR`
 * @param {NodeJS.ProcessEnv} [options.env]
 * @returns {Promise<Built>}
 */
export async function buildTest({ meta, sections, verify, css = "", outDir, env = process.env }) {
	const dir = resolveOutDir(meta.slug, outDir);
	assertPrivate(dir);
	mkdirSync(dir, { recursive: true });
	const files = [];
	const write = (file, text) => {
		writeFileSync(path.join(dir, file), text);
		files.push(path.join(dir, file));
	};

	if (verify) {
		const lines = await verify();
		write(`${meta.file}-verify.txt`, `${[`${MARKER} · ${meta.footer} · ${new Date().toISOString()}`, ...lines, "Every check passed."].join("\n")}\n`);
		if (env.VERIFY_ONLY) return { files, stems: [] };
	}

	const make = (key) => {
		resetStems();
		takeAnswers();
		const built = sections.map((fn) => {
			const entry = fn(key);
			const answers = takeAnswers();
			return { ...entry, html: section(entry), answers: entry.scan ?? answers };
		});
		checkPoints(built, meta.total);
		return built;
	};

	const keyed = make(true);
	const stems = recordedStems();
	const variants = [
		...(env.KEY ? [] : [["", () => buildDocument(meta, make(false), { key: false, extraCss: css })]]),
		["-key", () => buildDocument(meta, keyed, { key: true, extraCss: css })],
		["-scan-key", () => buildScanKey(meta, keyed, { extraCss: css })],
	];
	for (const [suffix, render] of variants) {
		const html = render().replace("<!doctype html>", `<!doctype html>\n<!-- ${MARKER} -->`);
		const stem = path.join(dir, `${meta.file}${suffix}`);
		if (env.HTML || env.HTML_ONLY) write(`${meta.file}${suffix}.html`, html);
		if (!env.HTML_ONLY) {
			await renderPdf(html, `${stem}.pdf`, suffix ? `${meta.footer} · ${suffix === "-key" ? "Answer key" : "Scan key"} · ` : "");
			files.push(`${stem}.pdf`);
		}
	}
	write(`${meta.file}-stems.json`, `${JSON.stringify(stems, null, 2)}\n`);
	return { files, stems };
}

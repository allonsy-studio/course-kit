/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { createInterface } from "node:readline/promises";
import { styleText } from "node:util";

/** @typedef {import("../commands/progress.js").Step} Step */

/**
 * @typedef {object} Io where a command reads and writes; tests pass their own
 * @property {NodeJS.ReadableStream & { isTTY?: boolean }} stdin
 * @property {NodeJS.WritableStream & { isTTY?: boolean }} stdout
 * @property {NodeJS.WritableStream & { isTTY?: boolean }} stderr
 * @property {string} cwd
 * @property {NodeJS.ProcessEnv} env
 * @property {AbortSignal} [signal] stops a command that keeps running
 */

/** @type {Record<Step["status"], { mark: string, color: Parameters<typeof styleText>[0] }>} */
const MARKS = {
	done: { mark: "✔", color: "green" },
	skipped: { mark: "–", color: "dim" },
	warning: { mark: "!", color: "yellow" },
};

/**
 * Printing helpers. Color only reaches a terminal, and honors NO_COLOR and FORCE_COLOR.
 * @param {Io} io
 */
export function output(io) {
	/**
	 * @param {Parameters<typeof styleText>[0]} format
	 * @param {string} text
	 * @param {NodeJS.WritableStream} stream
	 */
	const paint = (format, text, stream) => styleText(format, text, { stream, validateStream: true });
	return {
		/** @param {string} [text] */
		line: (text = "") => io.stdout.write(`${text}\n`),
		/** @param {string} text */
		heading: (text) => io.stdout.write(`${paint("bold", text, io.stdout)}\n`),
		/** @param {string} text */
		code: (text) => paint("cyan", text, io.stdout),
		/** @param {Step} step */
		step: ({ status, message }) => {
			const { mark, color } = MARKS[status];
			io.stdout.write(`${paint(color, mark, io.stdout)} ${message}\n`);
		},
		/** @param {string} text */
		error: (text) => io.stderr.write(`${paint("red", "✖", io.stderr)} ${text}\n`),
	};
}

/**
 * Asks questions on a terminal. Without one, `ask` returns the default, so scripts and CI
 * never hang waiting for an answer.
 * @param {Io} io
 */
export function prompter(io) {
	const interactive = Boolean(io.stdin.isTTY && io.stdout.isTTY);
	/** @type {import("node:readline/promises").Interface | undefined} */
	let rl;
	return {
		interactive,
		/**
		 * @param {string} question
		 * @param {string} [fallback] shown in brackets and used for an empty answer
		 * @returns {Promise<string>}
		 */
		async ask(question, fallback = "") {
			if (!interactive) return fallback;
			rl ??= createInterface({ input: io.stdin, output: io.stdout });
			const answer = (await rl.question(`${question}${fallback ? ` (${fallback})` : ""}: `)).trim();
			return answer || fallback;
		},
		/**
		 * @param {string} question
		 * @param {boolean} [fallback]
		 */
		async confirm(question, fallback = false) {
			if (!interactive) return fallback;
			rl ??= createInterface({ input: io.stdin, output: io.stdout });
			const answer = (await rl.question(`${question} ${fallback ? "[Y/n]" : "[y/N]"} `)).trim().toLowerCase();
			return answer ? answer.startsWith("y") : fallback;
		},
		close: () => rl?.close(),
	};
}

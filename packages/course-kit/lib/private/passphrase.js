/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { randomInt } from "node:crypto";

/** Shortest passphrase accepted. The file may sit in a synced folder, so it has to resist guessing. */
export const MIN_PASSPHRASE = 12;
/** Fewest different characters accepted. */
const MIN_DISTINCT = 5;

/** Words that start the most common passwords. */
const COMMON = ["password", "passphrase", "passw0rd", "qwerty", "qwertyuiop", "asdfghjkl", "letmein", "welcome", "iloveyou", "admin", "administrator", "changeme", "trustno1", "sunshine", "princess", "football", "baseball", "instructor", "professor", "teacher", "coursekit"];
const RUNS = ["abcdefghijklmnopqrstuvwxyz", "01234567890123456789", "qwertyuiopasdfghjklzxcvbnm"];
/** No 0, 1, i, l, o or u, which are easy to misread. */
const LETTERS = "23456789abcdefghjkmnpqrstvwxyz";

/**
 * What makes a passphrase too easy to guess. Not a full strength estimate: it catches the
 * choices someone would try first.
 * @param {unknown} passphrase
 * @returns {string | undefined} a sentence to show, or undefined when it can be used
 */
export function passphraseProblem(passphrase) {
	if (typeof passphrase !== "string" || [...passphrase.trim()].length < MIN_PASSPHRASE) return `A backup passphrase needs at least ${MIN_PASSPHRASE} characters.`;
	const plain = passphrase.normalize("NFC").toLowerCase().replace(/\s/g, "");
	const reversed = [...plain].reverse().join("");
	if (new Set(plain).size < MIN_DISTINCT || /^(.{1,6})\1+$/u.test(plain)) return "That passphrase repeats itself too much. Try four or more unrelated words.";
	const word = plain.replace(/^[^a-z]+|[^a-z]+$/g, "").replace(/[^a-z0-9]/g, "");
	if (COMMON.includes(word) || RUNS.some((run) => run.includes(plain) || run.includes(reversed))) return "That passphrase is one of the first anyone would guess. Try four or more unrelated words.";
	return undefined;
}

/**
 * A random passphrase, such as `k7mq-2xvt-9hcd-r4wp-ze8n`: about 98 bits, beyond guessing.
 * @returns {string}
 */
export const generatePassphrase = () => Array.from({ length: 5 }, () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join("")).join("-");

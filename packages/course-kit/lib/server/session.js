/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** How long a launch code works. Long enough for a browser to start. */
const CODE_LIFETIME = 60_000;

const secret = () => randomBytes(32).toString("base64url");

/** @param {string} text */
const digest = (text) => createHash("sha256").update(text).digest();

/** @param {string} a @param {string} b */
const same = (a, b) => timingSafeEqual(digest(a), digest(b));

/**
 * Who may use the API: holders of a token made when the server starts and gone when it stops.
 *
 * The browser is opened with a code that works once, because other accounts on the computer can
 * see the command that opens it. The link printed in the terminal carries the token itself, so it
 * keeps working.
 * @param {() => number} [now] milliseconds; tests replace it
 */
export function createSession(now = Date.now) {
	const token = secret();
	/** @type {Map<string, number>} */
	const codes = new Map();
	return {
		token,
		/** A code for one sign-in within a minute. */
		launchCode() {
			const code = secret();
			codes.set(code, now() + CODE_LIFETIME);
			return code;
		},
		/**
		 * Trades a launch code, or the token itself, for the token.
		 * @param {string} code
		 * @returns {string | undefined}
		 */
		redeem(code) {
			if (same(code, token)) return token;
			const expires = codes.get(code);
			codes.delete(code);
			return expires !== undefined && now() <= expires ? token : undefined;
		},
		/**
		 * Whether a request carries the token.
		 * @param {string | undefined} authorization the `Authorization` header
		 */
		allows: (authorization) => authorization !== undefined && same(authorization, `Bearer ${token}`),
	};
}

/** @typedef {ReturnType<typeof createSession>} Session */

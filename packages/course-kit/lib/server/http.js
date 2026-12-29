/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { Problem } from "./problem.js";

/** @typedef {import("node:http").IncomingMessage} IncomingMessage */
/** @typedef {import("node:http").ServerResponse} ServerResponse */

/** Largest request body accepted. Forms are far smaller. */
const MAX_BODY = 2 ** 20;

/**
 * Headers on every answer. The policy allows only this server's own files, and no other site can
 * frame, embed or read them.
 */
const HEADERS = {
	"content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
	"cross-origin-opener-policy": "same-origin",
	"cross-origin-resource-policy": "same-origin",
	"referrer-policy": "no-referrer",
	"x-content-type-options": "nosniff",
};

/** @param {ServerResponse} res */
export function secure(res) {
	for (const [name, value] of Object.entries(HEADERS)) res.setHeader(name, value);
}

/**
 * Sends JSON, or an empty 204 when there is nothing to say.
 * @param {ServerResponse} res
 * @param {number} status
 * @param {unknown} [body]
 */
export function sendJson(res, status, body) {
	res.setHeader("cache-control", "no-store");
	if (body === undefined) {
		res.writeHead(204).end();
		return;
	}
	res.writeHead(status, { "content-type": "application/json; charset=utf-8" }).end(JSON.stringify(body));
}

/**
 * Reads a JSON object from a request.
 * @param {IncomingMessage} req
 * @returns {Promise<Record<string, unknown>>} empty when there is no body
 */
export async function readJson(req) {
	/** @type {Buffer[]} */
	const chunks = [];
	let size = 0;
	for await (const chunk of req) {
		size += chunk.length;
		if (size > MAX_BODY) throw new Problem(413, "That is too much to save at once.");
		chunks.push(chunk);
	}
	if (!size) return {};
	if (!/^application\/json\b/i.test(req.headers["content-type"] ?? "")) throw new Problem(415, "Send JSON.");
	let body;
	try {
		body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
	} catch {
		throw new Problem(400, "The request is not valid JSON.");
	}
	if (!isRecord(body)) throw new Problem(400, "The request must be a JSON object.");
	return body;
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
export const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * A text field of a request.
 * @param {Record<string, unknown>} body
 * @param {string} key
 * @returns {string} empty when missing
 */
export function textOf(body, key) {
	const value = body[key] ?? "";
	if (typeof value !== "string") throw new Problem(400, `"${key}" must be text.`);
	return value;
}

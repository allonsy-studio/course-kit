/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { afterEach } from "vitest";
import { startDashboard } from "../../lib/server/index.js";
import { pluginWorkspace } from "../plugin-api/helpers.js";
import { tempDir } from "../private/helpers.js";

export { CANVAS, COURSE, GRADING, INSTITUTION } from "../plugin-api/helpers.js";
export { OFFERING, PASSPHRASE } from "../private/helpers.js";

/** @type {import("../../lib/server/index.js").Dashboard[]} */
const running = [];
afterEach(async () => {
	await Promise.all(running.splice(0).map((d) => d.close()));
});

/** A stand-in for the built dashboard. */
export async function builtFiles() {
	const dir = await tempDir();
	await mkdir(path.join(dir, "assets"));
	await writeFile(path.join(dir, "index.html"), "<!doctype html><title>course-kit</title>");
	await writeFile(path.join(dir, "assets", "app-1a2b.js"), "export {};");
	return dir;
}

/**
 * A running dashboard over a throwaway sample workspace, with its private data in a throwaway folder.
 * @param {Parameters<typeof pluginWorkspace>[0]} [plugins]
 */
export async function dashboard(plugins) {
	const { root } = await pluginWorkspace(plugins);
	const home = await tempDir();
	const privateData = path.join(home, "private");
	await writeFile(path.join(root, "settings.local.json"), JSON.stringify({ privateDataFolder: privateData }));
	/** @type {string[]} */
	const logged = [];
	const server = await startDashboard({ root, port: 0, files: await builtFiles(), log: (m) => logged.push(m) });
	running.push(server);
	const token = server.link.split("#code=")[1];

	/**
	 * Sends one request, with full control of its headers.
	 * @param {string} method
	 * @param {string} target
	 * @param {{ body?: unknown, headers?: Record<string, string> }} [options]
	 * @returns {Promise<{ status: number, headers: http.IncomingHttpHeaders, text: string, json: any }>}
	 */
	const request = (method, target, { body, headers = {} } = {}) =>
		new Promise((resolve, reject) => {
			const { hostname, port } = new URL(server.url);
			const req = http.request({ hostname, port, method, path: target, headers: { ...(body !== undefined && { "content-type": "application/json" }), ...headers } }, (res) => {
				let text = "";
				res.setEncoding("utf8").on("data", (chunk) => (text += chunk));
				res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, text, json: res.headers["content-type"]?.startsWith("application/json") ? JSON.parse(text) : undefined }));
			});
			req.on("error", reject);
			req.end(typeof body === "string" ? body : body === undefined ? undefined : JSON.stringify(body));
		});
	/**
	 * Calls the API signed in.
	 * @param {string} method
	 * @param {string} target
	 * @param {unknown} [body]
	 */
	const api = (method, target, body) => request(method, `/api${target}`, { body, headers: { authorization: `Bearer ${token}` } });
	/** @param {...string} parts */
	const readJson = async (...parts) => JSON.parse(await readFile(path.join(root, ...parts), "utf8"));
	return { server, root, home, privateData, token, request, api, readJson, logged };
}

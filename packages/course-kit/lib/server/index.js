/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/**
 * The Instructor Dashboard's local server: the built app, and an API over the workspace files and
 * the private store. It listens on this computer only.
 * @module
 */

import { createServer } from "node:http";
import { findWorkspace } from "../commands/workspace.js";
import { createApi, findRoute } from "./api.js";
import { loadContext } from "./context.js";
import { DASHBOARD, dashboardFiles, PLUGIN_FILES, sendPluginFile } from "./files.js";
import { readJson, secure, sendJson, textOf } from "./http.js";
import { Problem } from "./problem.js";
import { createSession } from "./session.js";
import { syncWarnings } from "./setup.js";

export { openBrowser } from "./open.js";

/** @typedef {import("node:http").IncomingMessage} IncomingMessage */
/** @typedef {import("node:http").ServerResponse} ServerResponse */

/** An address only this computer can reach. */
const HOST = "127.0.0.1";
/** Tried first, so the address stays the same from day to day. */
export const DEFAULT_PORT = 4310;
/** How many ports to try when the usual one is taken, as by another workspace. */
const PORT_TRIES = 10;

/**
 * @typedef {object} DashboardOptions
 * @property {string} root workspace folder
 * @property {number} [port] this port only; without it, the first free one from {@link DEFAULT_PORT}
 * @property {string} [files] folder of the built dashboard; tests pass their own
 * @property {(message: string) => void} [log] receives unexpected failures, which never name a student
 */

/**
 * @typedef {object} Dashboard
 * @property {string} url without a sign-in, such as `http://127.0.0.1:4310`
 * @property {string} link signs in every time, until the server stops. Show it only to the instructor.
 * @property {() => string} launchLink makes a link that signs in once, within a minute
 * @property {string[]} warnings
 * @property {() => Promise<void>} close finishes any change under way, then stops
 */

/**
 * Starts the dashboard for a workspace.
 * @param {DashboardOptions} options
 * @returns {Promise<Dashboard>}
 * @throws {Error} when the folder is not a workspace, the build is missing or no port is free
 */
export async function startDashboard({ root, port, files = DASHBOARD, log = console.error }) {
	if ((await findWorkspace(root)) !== root) throw new Error(`${root} is not a course-kit workspace.`);
	const { workspace } = await loadContext(root);
	const sendDashboard = await dashboardFiles(files);
	const session = createSession();
	const api = createApi(root);
	/** @type {Set<string>} */
	const hosts = new Set();

	/**
	 * @param {IncomingMessage} req
	 * @param {ServerResponse} res
	 */
	async function answer(req, res) {
		const method = req.method ?? "GET";
		// A site can point its own name at this computer. Its requests still carry that name.
		if (!hosts.has(req.headers.host ?? "")) throw new Problem(403, "The dashboard answers only at its own address.");
		const { origin } = req.headers;
		if (origin !== undefined && !(origin.startsWith("http://") && hosts.has(origin.slice("http://".length)))) throw new Problem(403, "The dashboard does not answer other websites.");

		const url = new URL(`http://${HOST}${req.url?.startsWith("/") ? req.url : "/"}`);
		if (url.pathname.startsWith("/api/")) return sendApi(req, res, method, url);
		if (method !== "GET" && method !== "HEAD") throw new Problem(405, "Pages can only be read.");
		if (url.pathname.startsWith(PLUGIN_FILES)) return sendPluginFile(res, (await loadContext(root)).set.plugins, url.pathname, method === "HEAD");
		return sendDashboard(res, decodeURIComponent(url.pathname), method === "HEAD");
	}

	/**
	 * @param {IncomingMessage} req
	 * @param {ServerResponse} res
	 * @param {string} method
	 * @param {URL} url
	 */
	async function sendApi(req, res, method, url) {
		const pathname = url.pathname.slice("/api".length);
		if (method === "POST" && pathname === "/session") {
			const token = session.redeem(textOf(await readJson(req), "code"));
			if (!token) throw new Problem(401, "That link was already used or is too old.");
			return sendJson(res, 200, { token });
		}
		if (!session.allows(req.headers.authorization)) throw new Problem(401, "Open the dashboard from the link in your terminal.");
		const route = findRoute(method, pathname);
		if (!route) throw new Problem(404, "The dashboard has no such request.");
		const body = method === "GET" ? {} : await readJson(req);
		const result = await api.call(method, route.handler, { id: route.id, query: url.searchParams, body });
		return sendJson(res, 200, result);
	}

	const server = createServer((req, res) => {
		secure(res);
		answer(req, res).catch((error) => {
			const problem = toProblem(error);
			if (problem.status === 500 && problem !== error) log(`${req.method} ${req.url?.split("?")[0]}: ${/** @type {Error} */ (error).stack ?? error}`);
			if (res.headersSent) res.destroy();
			else {
				// What is left of a refused body is not read.
				if (!req.complete) res.setHeader("connection", "close");
				sendJson(res, problem.status, { error: problem.message, ...(problem.fields && { fields: problem.fields }) });
			}
		});
	});

	const bound = await listen(server, port);
	for (const name of [HOST, "localhost"]) hosts.add(`${name}:${bound}`);
	const url = `http://${HOST}:${bound}`;
	return {
		url,
		link: `${url}/#code=${session.token}`,
		launchLink: () => `${url}/#code=${session.launchCode()}`,
		warnings: syncWarnings(workspace).map(({ what, service, folder }) => `Your ${what === "workspace" ? "workspace" : "private data folder"} (${folder}) is inside ${service}. Syncing can damage your data and sends student records to ${service}. Move it to a folder that isn't synced.`),
		async close() {
			const closed = new Promise((resolve) => server.close(resolve));
			await api.settled();
			server.closeIdleConnections();
			// Gives the last answer a moment to leave before cutting what is still open.
			setTimeout(() => server.closeAllConnections(), 500).unref();
			await closed;
		},
	};
}

/**
 * What to tell the browser about a failure. The kit throws plain errors with messages written for
 * the instructor; anything else is a bug or a system error, whose details go to the terminal.
 * @param {unknown} error
 * @returns {Problem}
 */
function toProblem(error) {
	if (error instanceof Problem) return error;
	if (error instanceof URIError) return new Problem(400, "That address is not valid.");
	if (error instanceof Error && error.constructor === Error && !("code" in error)) return new Problem(409, error.message);
	return new Problem(500, "Something went wrong in course-kit. The terminal shows the details.");
}

/**
 * Listens on a port, or on the first free one.
 * @param {import("node:http").Server} server
 * @param {number | undefined} port
 * @returns {Promise<number>} the port in use
 */
async function listen(server, port) {
	const ports = port === undefined ? Array.from({ length: PORT_TRIES }, (_, n) => DEFAULT_PORT + n) : [port];
	for (const candidate of ports) {
		try {
			await new Promise((resolve, reject) => {
				server.once("error", reject);
				server.listen({ port: candidate, host: HOST, exclusive: true }, () => {
					server.off("error", reject);
					resolve(undefined);
				});
			});
			return /** @type {import("node:net").AddressInfo} */ (server.address()).port;
		} catch (error) {
			if (/** @type {NodeJS.ErrnoException} */ (error).code !== "EADDRINUSE") throw error;
		}
	}
	throw new Error(port === undefined ? `Ports ${ports[0]} to ${ports.at(-1)} are all in use. Choose another with --port.` : `Port ${port} is in use. Choose another with --port, or leave it out.`);
}

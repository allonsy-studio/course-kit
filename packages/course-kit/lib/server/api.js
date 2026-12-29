/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { collectContributions } from "../plugin-api/host.js";
import { generatePassphrase } from "../private/passphrase.js";
import { backUp, restore } from "./backups.js";
import { loadContext } from "./context.js";
import { pluginFileUrl } from "./files.js";
import { textOf } from "./http.js";
import { readSettings, saveInstitution, saveSettings, setPlugin } from "./settings.js";
import { setupStatus } from "./setup.js";

/** @typedef {import("./context.js").Context} Context */

/**
 * @typedef {object} Call one API request
 * @property {Context} context the workspace and plugins, read for this request
 * @property {string} id the `:id` in the path, or empty
 * @property {URLSearchParams} query
 * @property {Record<string, unknown>} body
 */

/** @typedef {(call: Call) => unknown} Handler returns the answer; nothing means 204 */

/** @type {Record<string, Handler>} by method and path under `/api` */
const ROUTES = {
	"GET /courses": ({ context }) => context.workspace.courses.map(({ data }) => ({ id: data.id, shortName: data.code ?? data.title })),
	"GET /setup": ({ context }) => setupStatus(context.workspace),
	"GET /plugins": ({ context: { set } }) => ({
		on: set.plugins.map((p) => p.manifest.id),
		pages: collectContributions(set.plugins).pages.map(({ plugin, route, title, nav, file }) => ({ route, title, nav, module: pluginFileUrl(plugin, file) })),
	}),
	"PUT /plugins/:id": ({ context, id, body }) => setPlugin(context, id, body.enabled),
	"GET /settings": ({ context, query }) => readSettings(context, { courseId: query.get("course") ?? undefined, offeringId: query.get("offering") ?? undefined }),
	"PUT /settings": ({ context, body }) => saveSettings(context, body),
	"PUT /settings/institution": ({ context, body }) => saveInstitution(context, body),
	"POST /backups": ({ context, body }) => backUp(context, textOf(body, "passphrase")),
	"POST /backups/passphrase": () => ({ passphrase: generatePassphrase() }),
	"POST /backups/:id/restore": ({ context, id, body }) => restore(context, id, textOf(body, "passphrase")),
};

const routes = Object.entries(ROUTES).map(([key, handler]) => {
	const [method, pattern] = key.split(" ");
	return { method, path: new RegExp(`^${pattern.replace(":id", "(?<id>[^/]+)")}$`), handler };
});

/**
 * Finds what answers a request.
 * @param {string} method
 * @param {string} pathname under `/api`
 * @returns {{ handler: Handler, id: string } | undefined}
 */
export function findRoute(method, pathname) {
	for (const route of routes) {
		const match = route.method === method ? route.path.exec(pathname) : null;
		if (match) return { handler: route.handler, id: decodeURIComponent(match.groups?.id ?? "") };
	}
	return undefined;
}

/**
 * Runs API requests for a workspace. Changes run one at a time, because each reads a file and
 * writes it back.
 * @param {string} root
 */
export function createApi(root) {
	/** @type {Promise<unknown>} */
	let last = Promise.resolve();
	const run = async (/** @type {Handler} */ handler, /** @type {Omit<Call, "context">} */ call) => handler({ ...call, context: await loadContext(root) });
	return {
		/**
		 * @param {string} method
		 * @param {Handler} handler
		 * @param {Omit<Call, "context">} call
		 */
		call(method, handler, call) {
			if (method === "GET") return run(handler, call);
			const result = last.then(() => run(handler, call));
			last = result.catch(() => {});
			return result;
		},
		/** Resolves when every change already asked for is done. */
		settled: () => last,
	};
}

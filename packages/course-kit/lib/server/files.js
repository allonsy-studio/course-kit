/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { createReadStream } from "node:fs";
import { readdir, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { insidePackage } from "../plugin-api/loader.js";
import { Problem } from "./problem.js";

/** @typedef {import("node:http").ServerResponse} ServerResponse */
/** @typedef {import("../plugin-api/types.js").LoadedPlugin} LoadedPlugin */

/** The dashboard's build, made by `yarn build` and shipped in the package. */
export const DASHBOARD = fileURLToPath(new URL("../../dashboard/", import.meta.url));

/** What the server hands out, by extension. Anything else in a plugin's folder stays private. */
const TYPES = /** @type {Record<string, string>} */ ({
	".css": "text/css; charset=utf-8",
	".html": "text/html; charset=utf-8",
	".jpg": "image/jpeg",
	".js": "text/javascript; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".map": "application/json; charset=utf-8",
	".mjs": "text/javascript; charset=utf-8",
	".png": "image/png",
	".svg": "image/svg+xml",
	".webp": "image/webp",
	".woff2": "font/woff2",
});

/**
 * Sends a file.
 * @param {ServerResponse} res
 * @param {string} file
 * @param {string} cache `Cache-Control` value
 * @param {boolean} head send the headers only
 */
async function sendFile(res, file, cache, head) {
	const { size } = await stat(file);
	res.writeHead(200, { "content-type": TYPES[path.extname(file)], "content-length": size, "cache-control": cache });
	if (head) {
		res.end();
		return;
	}
	// A browser that goes away mid-file is not a problem worth reporting.
	createReadStream(file).on("error", () => res.destroy()).pipe(res);
}

/**
 * Serves the dashboard's build. Files are listed once at the start, so a request can only name one
 * of them. Any other page address gets index.html, and the app shows the page.
 * @param {string} dir
 * @returns {Promise<(res: ServerResponse, pathname: string, head: boolean) => Promise<void>>}
 * @throws {Error} when there is no build
 */
export async function dashboardFiles(dir) {
	const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
	const files = new Map(entries.filter((e) => e.isFile() && TYPES[path.extname(e.name)]).map((e) => [`/${path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join("/")}`, path.join(e.parentPath, e.name)]));
	const index = files.get("/index.html");
	if (!index) throw new Error(`The dashboard is missing from ${dir}. Install @allons-y/course-kit again, or run \`yarn build\` in a course-kit checkout.`);
	return async (res, pathname, head) => {
		const file = files.get(pathname);
		// Vite puts a content hash in every name under assets/, so those never change.
		if (file && file !== index) return sendFile(res, file, pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache", head);
		if (path.extname(pathname) && !file) throw new Problem(404, "There is no such file.");
		return sendFile(res, index, "no-cache", head);
	};
}

/** Where plugins' browser files are served from. */
export const PLUGIN_FILES = "/plugin-files/";

/**
 * The address of a plugin page's module. The version keeps a browser from mixing two releases.
 * @param {LoadedPlugin} plugin
 * @param {string} file absolute path inside the package
 */
export const pluginFileUrl = (plugin, file) => `${PLUGIN_FILES}${[plugin.manifest.id, plugin.version, ...path.relative(plugin.dir, file).split(path.sep)].map(encodeURIComponent).join("/")}`;

/**
 * Serves a browser file from an enabled plugin's package.
 * @param {ServerResponse} res
 * @param {readonly LoadedPlugin[]} plugins
 * @param {string} pathname starts with {@link PLUGIN_FILES}
 * @param {boolean} head
 */
export async function sendPluginFile(res, plugins, pathname, head) {
	const [id, version, ...rest] = pathname.slice(PLUGIN_FILES.length).split("/").map(decodeURIComponent);
	const plugin = plugins.find((p) => p.manifest.id === id && p.version === version);
	const missing = new Problem(404, "There is no such file.");
	if (!plugin || !TYPES[path.extname(rest.at(-1) ?? "")] || rest.includes("node_modules")) throw missing;
	const named = insidePackage(plugin.dir, rest.join("/"));
	const [dir, file] = await Promise.all([realpath(plugin.dir), named && realpath(named).catch(() => undefined)]);
	// Links are followed first, so one cannot lead out of the package.
	if (!file || !insidePackage(dir, file) || !(await stat(file)).isFile()) throw missing;
	return sendFile(res, file, "no-cache", head);
}

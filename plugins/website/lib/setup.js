import { constants } from "node:fs";
import { copyFile, mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

import { findWorkspace } from "@allons-y/course-kit/commands";
import { savePluginEnabled } from "@allons-y/course-kit/plugin-api";
import { loadWorkspace } from "@allons-y/course-kit/workspace";

import { packageRoot } from "./paths.js";

const STARTER = path.join(packageRoot, "examples", "starter");
/** Left out of a course that already has pages or data of its own, so sample content never lands in a real course. */
const CONTENT = ["_data", "content"];
const IGNORED = ["node_modules/", "public/", ".env"];
const SCRIPTS = { start: "eleventy --serve", build: "eleventy" };

/** @param {string} file @returns {Promise<object | undefined>} undefined when the file is missing */
const readJson = async (file) => {
	try {
		return JSON.parse(await readFile(file, "utf8"));
	} catch (error) {
		if (error.code === "ENOENT") return undefined;
		throw new Error(`${file} could not be read: ${error.message}`, { cause: error });
	}
};

const writeJson = (file, data) => writeFile(file, `${JSON.stringify(data, null, 2)}\n`);

/** A package.json with what the site needs added; anything the course already set stays. */
async function sitePackage(existing, dir) {
	const own = await readJson(path.join(packageRoot, "package.json"));
	const core = await readJson(createRequire(import.meta.url).resolve("@allons-y/course-kit/package.json"));
	const needs = { "@11ty/eleventy": own.peerDependencies["@11ty/eleventy"], [core.name]: core.version, [own.name]: own.version };
	return {
		...(existing ?? { name: path.basename(dir).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "course", private: true }),
		type: "module",
		scripts: { ...SCRIPTS, ...existing?.scripts },
		dependencies: { ...needs, ...existing?.dependencies },
	};
}

/**
 * Sets up a student website in a course folder from the starter course: sample `_data` and `content`, an Eleventy
 * config and a package.json. Never writes over a file: package.json and .gitignore only gain what is missing.
 * A course in a workspace takes its code and title from course.json, and the workspace turns the website on.
 * @param {string} folder made when it is missing
 * @returns {Promise<{ dir: string, written: string[], kept: string[], workspace?: string }>} `written` and `kept` are relative to `dir`
 * @throws {Error} when the folder already has an Eleventy config, or its package.json is CommonJS or unreadable; nothing is written
 */
export async function setUpWebsite(folder) {
	const dir = path.resolve(folder);
	const root = await findWorkspace(dir);
	if (root === dir) throw new Error(`${dir} is the workspace, not a course. Pass a course folder inside it.`);
	const names = await readdir(dir).catch((error) => (error.code === "ENOENT" ? [] : Promise.reject(error)));
	const config = names.find((name) => /^(\.eleventy|eleventy\.config)\.[cm]?js$/.test(name));
	if (config) throw new Error(`${dir} already has a website (${config}), so nothing was changed.`);
	const pkg = await readJson(path.join(dir, "package.json"));
	if (pkg && pkg.type !== "module" && names.some((name) => name.endsWith(".js"))) throw new Error(`${dir} has a package.json without "type": "module", which its .js files may rely on. Add it, or move them, then try again.`);
	const course = await readJson(path.join(dir, "course.json"));
	const workspace = root && (await loadWorkspace(root));

	await mkdir(dir, { recursive: true });
	const kept = CONTENT.filter((name) => names.includes(name));
	const written = [];
	for (const entry of await readdir(STARTER, { recursive: true })) {
		const from = path.join(STARTER, entry);
		if (/(^|[\\/])(node_modules|public)([\\/]|$)/.test(entry) || kept.includes(entry.split(path.sep)[0]) || !(await stat(from)).isFile()) continue;
		await mkdir(path.dirname(path.join(dir, entry)), { recursive: true });
		await copyFile(from, path.join(dir, entry), constants.COPYFILE_EXCL);
		written.push(entry);
	}
	if (course && !kept.includes("_data")) {
		const file = path.join(dir, "_data", "course.json");
		await writeJson(file, { ...(await readJson(file)), ...(course.code && { code: course.code }), ...(course.title && { name: course.title }) });
	}

	await writeJson(path.join(dir, "package.json"), await sitePackage(pkg, dir));
	written.push("package.json");

	const ignore = path.join(dir, ".gitignore");
	const rules = names.includes(".gitignore") ? await readFile(ignore, "utf8") : "";
	const lines = rules.split(/\r?\n/).map((line) => line.trim());
	const missing = IGNORED.filter((rule) => !lines.includes(rule));
	if (missing.length) {
		await writeFile(ignore, `${rules}${rules && !rules.endsWith("\n") ? "\n" : ""}${missing.join("\n")}\n`);
		written.push(".gitignore");
	}

	if (workspace) await savePluginEnabled(workspace, "@allons-y/course-kit-website", true);
	return { dir, written, kept, ...(root && { workspace: root }) };
}

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import path from "node:path";
import { loadPlugins } from "../plugin-api/loader.js";
import { loadWorkspace } from "../workspace/files.js";
import { Problem } from "./problem.js";

/** @typedef {import("../plugin-api/loader.js").PluginSet} PluginSet */
/** @typedef {import("../workspace/types.js").Workspace} Workspace */

/** @typedef {{ workspace: Workspace, set: PluginSet }} Context what a request works with */

/**
 * Reads the workspace and its plugins from disk. Every request does, so an edit made in another
 * program shows at once and is never written over from an old copy.
 * @param {string} root
 * @returns {Promise<Context>}
 */
export async function loadContext(root) {
	const workspace = await loadWorkspace(root);
	return { workspace, set: await loadPlugins(workspace) };
}

/**
 * Refuses to write over a file that could not be read in full, which would lose what it holds.
 * @param {Workspace} workspace
 * @param {string} file absolute, or relative to the workspace
 */
export function assertReadable(workspace, file) {
	const rel = path.relative(workspace.root, path.resolve(workspace.root, file)).split(path.sep).join("/");
	const issue = workspace.issues.find((i) => i.severity === "error" && i.file === rel);
	if (issue) throw new Problem(409, `Nothing was saved, because ${rel} has a problem: ${issue.path ? `${issue.path} ` : ""}${issue.message}. Fix the file, then save again.`);
}

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { attachWorkspace, checkPrivateStore, fillCommitted, privatePlugins, seedSample } from "../../lib/private/index.js";
import { checkCommittedTables } from "../../lib/private/plugins.js";
import { loadPlugins } from "../../lib/plugin-api/index.js";
import { CANVAS, GRADING, pluginWorkspace } from "../plugin-api/helpers.js";
import { OFFERING, tempStore } from "./helpers.js";

/** A seeded store opened with the sample plugins, and one enrollment to hang rows on. */
async function setup() {
	const workspace = await pluginWorkspace({ installed: ["grading", "canvas"], listed: [GRADING, CANVAS] });
	const { plugins } = await loadPlugins(workspace);
	const store = await tempStore({ plugins: privatePlugins(plugins) });
	seedSample(store, workspace, { now: new Date("2027-01-20T12:00:00Z") });
	attachWorkspace(store, workspace);
	const enrollment = /** @type {string} */ (store.get("SELECT id FROM enrollment LIMIT 1")?.id);
	return { workspace, store, enrollment };
}

describe("privatePlugins", () => {
	it("passes a loaded plugin's migrations, tables and checks to the store, and leaves out plugins with none", async () => {
		const { store } = await setup();
		expect(store.plugins.map((p) => p.owner)).toEqual([GRADING]);
		expect(store.versions).toEqual({ [GRADING]: 1, core: 1 });
		expect(store.plugins[0].checks?.map((c) => c.name)).toEqual(["grading:submission assignment", "grading:submission file"]);
		expect(store.all("SELECT * FROM c.grading_offering_assignment")).toEqual([]);
	});

	it("runs a declared link check once its table is filled", async () => {
		const { store, workspace, enrollment } = await setup();
		store.run("INSERT INTO grading_submission VALUES ('ok', ?, 'essay'), ('lost', ?, 'gone')", enrollment, enrollment);
		expect(checkPrivateStore(store, workspace)).toEqual({ issues: [], skipped: ["grading:submission assignment"] });
		fillCommitted(store, "grading_offering_assignment", [[OFFERING, "essay"]]);
		expect(checkPrivateStore(store, workspace)).toEqual({
			issues: [{ severity: "error", file: "private.db", path: "/grading_submission/lost", message: 'is for assignment "gone", which its offering does not have' }],
			skipped: [],
		});
	});

	it("runs a declared file check without putting file names in the output", async () => {
		const { store, workspace, enrollment } = await setup();
		mkdirSync(path.join(store.folder, "submissions"));
		writeFileSync(path.join(store.folder, "submissions", "a.pdf"), "x");
		for (const [id, file] of [
			["here", "submissions/a.pdf"],
			["missing", "submissions/sam-lee.pdf"],
			["outside", "../sam-lee.pdf"],
		]) {
			store.run("INSERT INTO grading_submission VALUES (?, ?, 'essay')", id, enrollment);
			store.run("INSERT INTO grading_submission_file VALUES (?, ?)", id, file);
		}
		const { issues } = checkPrivateStore(store, workspace);
		expect(issues.map((i) => `${i.severity} ${i.path} ${i.message}`)).toEqual([
			"error /grading_submission_file/outside names a file outside the private data folder",
			"warning /grading_submission_file/missing names a file that is not in the private data folder",
		]);
	});
});

describe("checkCommittedTables", () => {
	it("accepts tables with indexes and composite keys, under a hyphenated plugin ID", () => {
		const sql = "CREATE TABLE c.peer_review_pair (a TEXT, b TEXT, PRIMARY KEY (a, b)); CREATE INDEX c.peer_review_b ON peer_review_pair (b);";
		expect(checkCommittedTables("peer-review", { peer_review_pair: { columns: ["b", "a"], sql } })).toEqual([]);
	});

	it("names each problem", () => {
		expect(
			checkCommittedTables("grading", {
				criterion: { columns: ["id"], sql: "CREATE TABLE c.criterion (id TEXT)" },
				grading_level: { columns: ["id", "label"], sql: "CREATE TABLE c.grading_level (id TEXT, points INTEGER)" },
				grading_main: { columns: ["id"], sql: "CREATE TABLE grading_main (id TEXT)" },
				grading_twice: { columns: ["id"], sql: "CREATE TABLE c.grading_twice (id TEXT); CREATE TABLE c.grading_extra (id TEXT);" },
			}),
		).toEqual([
			'committed table "criterion" must be lowercase and start with "grading_"',
			'committed table "grading_level" lists the columns id, label, but its SQL creates id, points',
			'the SQL for committed table "grading_main" must create c.grading_main and no other table',
			'the SQL for committed table "grading_twice" must create c.grading_twice and no other table',
		]);
		expect(checkCommittedTables("offering", { offering_band: { columns: ["id"], sql: "CREATE TABLE c.offering_band (id TEXT)" } })).toEqual(['committed table "offering_band" could not be created: table offering_band already exists']);
	});
});

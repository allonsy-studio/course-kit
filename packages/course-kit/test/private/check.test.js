/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { describe, expect, it } from "vitest";
import { checkPrivateStore } from "../../lib/private/check.js";
import { attachWorkspace, fillCommitted } from "../../lib/private/committed.js";
import { seedSample } from "../../lib/private/seed.js";
import { OFFERING, sample, tempStore } from "./helpers.js";

/**
 * A stand-in plugin with its own table, committed table and check, to test how core runs them.
 * @type {import("../../lib/private/store.js").PrivatePlugin}
 */
const PLUGIN = {
	owner: "example-plugin",
	migrations: [{ version: 1, name: "badges", sql: "CREATE TABLE badge (enrollment_id TEXT NOT NULL REFERENCES enrollment ON DELETE CASCADE, kind_id TEXT NOT NULL) STRICT;" }],
	committed: { badge_kind: { columns: ["id", "label"], sql: "CREATE TABLE c.badge_kind (id TEXT PRIMARY KEY, label TEXT)" } },
	checks: [
		{
			name: "badge kind",
			needs: ["badge_kind"],
			severity: "error",
			sql: `SELECT '/badge/' || b.enrollment_id AS at, 'has kind "' || b.kind_id || '", which is not in the workspace' AS message
				FROM badge b LEFT JOIN c.badge_kind k ON k.id = b.kind_id WHERE k.id IS NULL`,
		},
	],
};

/**
 * A seeded store with the sample workspace loaded into `c`.
 * @param {import("../../lib/private/store.js").PrivatePlugin[]} [plugins]
 */
async function seeded(plugins) {
	const [store, workspace] = await Promise.all([tempStore({ plugins }), sample()]);
	seedSample(store, workspace, { now: new Date("2027-01-20T12:00:00Z") });
	attachWorkspace(store, workspace);
	const enrollment = /** @type {string} */ (store.get("SELECT id FROM enrollment LIMIT 1")?.id);
	return { store, workspace, enrollment };
}

describe("attachWorkspace", () => {
	it("loads committed records into the c schema so one query joins both stores", async () => {
		const { store } = await seeded();
		expect(store.get("SELECT COUNT(*) AS n FROM enrollment e JOIN c.offering o ON o.id = e.offering_id")).toEqual({ n: 24 });
		expect(store.get("SELECT waived_absences, excused_counts_present FROM c.offering_rule")).toEqual({ waived_absences: expect.any(Number), excused_counts_present: expect.any(Number) });
		expect(store.get("SELECT COUNT(*) AS n FROM c.offering_band WHERE offering_id = ?", OFFERING)?.n).toBeGreaterThan(0);
		expect(store.get("SELECT SUM(percent) AS total FROM c.offering_category WHERE offering_id = ?", OFFERING)).toEqual({ total: 100 });
	});

	it("starts from empty tables when loaded again", async () => {
		const { store, workspace } = await seeded();
		attachWorkspace(store, workspace);
		expect(store.get("SELECT COUNT(*) AS n FROM c.offering")).toEqual({ n: 1 });
		expect(store.loaded.has("assignment")).toBe(false);
	});

	it("creates a plugin's committed tables empty and lets the plugin fill them", async () => {
		const { store, workspace } = await seeded([PLUGIN]);
		expect(store.loaded.has("badge_kind")).toBe(false);
		fillCommitted(store, "badge_kind", [["gold", "Gold"]]);
		expect(store.all("SELECT id, label FROM c.badge_kind")).toEqual([{ id: "gold", label: "Gold" }]);
		expect(store.loaded.has("badge_kind")).toBe(true);
		attachWorkspace(store, workspace);
		expect(store.get("SELECT COUNT(*) AS n FROM c.badge_kind")).toEqual({ n: 0 });
		expect(() => fillCommitted(store, "student", [])).toThrow(/not a committed table/);
	});
});

describe("checkPrivateStore", () => {
	it("finds nothing wrong with the sample data", async () => {
		const { store, workspace } = await seeded();
		expect(checkPrivateStore(store, workspace)).toEqual({ issues: [], skipped: [] });
	});

	it("loads the workspace itself when it is not attached yet", async () => {
		const [store, workspace] = await Promise.all([tempStore(), sample()]);
		expect(checkPrivateStore(store, workspace).issues).toEqual([]);
		expect(store.loaded.has("offering")).toBe(true);
	});

	it("catches broken links between the stores, naming IDs only", async () => {
		const { store, workspace, enrollment } = await seeded();
		store.run("UPDATE enrollment SET offering_id = 'gone-offering' WHERE id = ?", enrollment);
		store.run("UPDATE student_lms_id SET lms_id = 'old-lms' WHERE rowid = 1");
		const other = /** @type {string} */ (store.get("SELECT id FROM enrollment WHERE id <> ? AND status = 'enrolled' LIMIT 1", enrollment)?.id);
		store.run("INSERT INTO attendance (enrollment_id, meeting_id, status) VALUES (?, 'no-such-meeting', 'present')", other);
		const { issues } = checkPrivateStore(store, workspace);
		expect(issues.map((i) => `${i.severity} ${i.path.split("/")[1]}: ${i.message}`)).toEqual([
			'error enrollment: is in offering "gone-offering", which is not in the workspace',
			'error student_lms_id: names LMS "old-lms", which no institution lists',
			// The moved enrollment's attendance now belongs to "another offering".
			...Array.from({ length: 8 }, () => expect.stringMatching(/^error attendance: is for meeting ".+" of another offering$/)),
			'error attendance: is for meeting "no-such-meeting", which is not in the workspace',
		]);
		const names = /** @type {{ name: string }[]} */ (store.all("SELECT name FROM student"));
		for (const { name } of names) expect(JSON.stringify(issues)).not.toContain(name);
	});

	it("warns about attendance on a cancelled meeting", async () => {
		const { store, workspace } = await seeded();
		const meeting = workspace.courses[0].offerings[0].data.meetings?.[0];
		if (meeting) meeting.cancelled = true;
		attachWorkspace(store, workspace);
		const { issues } = checkPrivateStore(store, workspace);
		expect(issues).toHaveLength(24);
		expect(issues[0]).toMatchObject({ severity: "warning", file: "private.db", message: "is for a cancelled meeting" });
	});

	it("runs a plugin's checks once it fills their committed tables", async () => {
		const { store, workspace, enrollment } = await seeded([PLUGIN]);
		store.run("INSERT INTO badge (enrollment_id, kind_id) VALUES (?, 'gold'), (?, 'tin')", enrollment, enrollment);
		expect(checkPrivateStore(store, workspace)).toEqual({ issues: [], skipped: ["badge kind"] });
		fillCommitted(store, "badge_kind", [["gold", "Gold"]]);
		expect(checkPrivateStore(store, workspace)).toEqual({ issues: [{ severity: "error", file: "private.db", path: `/badge/${enrollment}`, message: 'has kind "tin", which is not in the workspace' }], skipped: [] });
	});

	it("reports a plugin check that fails or tries to write, and still runs the rest", async () => {
		const check = { needs: [], severity: /** @type {const} */ ("error") };
		const { store, workspace } = await seeded([
			{
				owner: "faulty",
				checks: [
					{ ...check, name: "typo", sql: "SELECT nope FROM student" },
					{ ...check, name: "wipe", sql: "DELETE FROM student" },
					{ ...check, name: "no message", sql: "SELECT '/student' AS at" },
					{ ...check, name: "good", sql: "SELECT '/x' AS at, 'is found' AS message" },
				],
			},
		]);
		expect(checkPrivateStore(store, workspace).issues.map((i) => i.message)).toEqual([
			'could not run the check "typo": no such column: nope',
			'could not run the check "wipe": attempt to write a readonly database',
			'could not run the check "no message": its query must return text in "message"',
			"is found",
		]);
		expect(store.get("SELECT COUNT(*) AS n FROM student")?.n).toBeGreaterThan(0);
		expect(() => store.run("UPDATE student SET name = name")).not.toThrow();
	});

	it("includes the workspace check's problems first", async () => {
		const { store, workspace } = await seeded();
		workspace.issues.push({ severity: "error", file: "course-kit.json", path: "", message: "planted" });
		expect(checkPrivateStore(store, workspace).issues[0]).toMatchObject({ file: "course-kit.json", message: "planted" });
	});
});

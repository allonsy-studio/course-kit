/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { indexWorkspace } from "../workspace/model.js";

/** @typedef {import("../workspace/types.js").Workspace} Workspace */
/** @typedef {import("./store.js").PrivateStore} PrivateStore */

const FIRST = ["Avery", "Blake", "Camille", "Dario", "Elena", "Femi", "Grace", "Hiro", "Imani", "Jonah", "Kavya", "Leo", "Maya", "Nico", "Omar", "Priya", "Quinn", "Rosa", "Sami", "Tess", "Uma", "Victor", "Wren", "Yusuf", "Zoe"];
const LAST = ["Abara", "Bianchi", "Castillo", "Dubois", "Eriksen", "Fong", "Garcia", "Haddad", "Ibarra", "Jensen", "Kowalski", "Lindqvist", "Moreau", "Nakamura", "Okafor", "Petrov", "Quintero", "Rahman", "Silva", "Tanaka", "Ueda", "Varga", "Walsh", "Xu", "Yilmaz"];
const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";

/**
 * A small seeded generator (mulberry32), so the same seed always makes the same sample.
 * @param {number} seed
 */
function random(seed) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
	};
}

/**
 * @typedef {object} SeedOptions
 * @property {string[]} [offeringIds] defaults to every offering in the workspace
 * @property {number} [students] per offering
 * @property {number} [meetings] meetings with attendance taken, from the first
 * @property {number} [seed]
 * @property {Date} [now]
 */

/**
 * Fills an empty store with made-up students for the sample workspace, for the dashboard's demo
 * mode and for tests. Names are invented and emails use the reserved example.edu domain. One
 * student takes every offering, so views that span courses have something to show.
 * @param {PrivateStore} store
 * @param {Workspace} workspace
 * @param {SeedOptions} [options]
 * @returns {Record<string, number>} rows added per table
 * @throws {Error} when the store already holds students, so real data is never mixed with samples
 */
export function seedSample(store, workspace, { offeringIds, students = 24, meetings = 8, seed = 1, now = new Date() } = {}) {
	const existing = store.get("SELECT COUNT(*) AS n FROM student");
	if (Number(existing?.n) > 0) throw new Error("The private store already holds students. Sample data only goes into an empty store.");
	const index = indexWorkspace(workspace);
	const offerings = (offeringIds ?? [...index.offerings.keys()]).map((id) => {
		const found = index.offerings.get(id);
		if (!found) throw new Error(`No offering "${id}" in this workspace.`);
		return found.offering;
	});
	const next = random(seed);
	const id = (length = 10) => Array.from({ length }, () => ALPHABET[Math.floor(next() * 32)]).join("");
	const at = now.toISOString();
	const counts = { student: 0, student_lms_id: 0, enrollment: 0, attendance: 0, accommodation: 0, note: 0 };

	store.transaction(() => {
		/** @type {string | undefined} */
		let shared;
		let n = 0;
		for (const offering of offerings) {
			const enrolled = [];
			for (let i = 0; i < students; i++) {
				let studentId = i === 0 ? shared : undefined;
				if (!studentId) {
					studentId = id();
					const first = FIRST[n % FIRST.length];
					const last = LAST[(n * 7 + 3) % LAST.length];
					store.run("INSERT INTO student (id, name, email) VALUES (?, ?, ?)", studentId, `${first} ${last}`, `${first}.${last}${n >= FIRST.length ? n : ""}@example.edu`.toLowerCase());
					counts.student++;
					n++;
					shared ??= studentId;
				}
				if (offering.lmsId && !store.get("SELECT 1 FROM student_lms_id WHERE student_id = ? AND lms_id = ?", studentId, offering.lmsId)) {
					store.run("INSERT INTO student_lms_id (student_id, lms_id, external_id) VALUES (?, ?, ?)", studentId, offering.lmsId, String(100000 + Math.floor(next() * 900000)));
					counts.student_lms_id++;
				}
				const enrollmentId = id();
				store.run("INSERT INTO enrollment (id, student_id, offering_id, status) VALUES (?, ?, ?, ?)", enrollmentId, studentId, offering.id, i === students - 1 ? "withdrawn" : "enrolled");
				counts.enrollment++;
				enrolled.push(enrollmentId);
			}
			const taken = (offering.meetings ?? []).filter((m) => !m.cancelled).slice(0, meetings);
			for (const enrollmentId of enrolled) {
				for (const meeting of taken) {
					const roll = next();
					store.run("INSERT INTO attendance (enrollment_id, meeting_id, status) VALUES (?, ?, ?)", enrollmentId, meeting.id, roll < 0.88 ? "present" : roll < 0.94 ? "excused" : "absent");
					counts.attendance++;
				}
			}
			const [first, second, third] = enrolled;
			if (first) {
				store.run("INSERT INTO note (id, enrollment_id, written_at, body) VALUES (?, ?, ?, ?)", id(), first, at, "Asked about the project scope after class.");
				counts.note++;
			}
			if (second) {
				store.run("INSERT INTO note (id, enrollment_id, written_at, body, todo) VALUES (?, ?, ?, ?, 1)", id(), second, at, "Send the lab make-up instructions.");
				counts.note++;
			}
			if (third) {
				store.run("INSERT INTO note (id, enrollment_id, written_at, body, todo, done_at) VALUES (?, ?, ?, ?, 1, ?)", id(), third, at, "Check the regrade request.", at);
				counts.note++;
			}
		}
		if (shared) {
			store.run("INSERT INTO accommodation (id, student_id, kind, extra_time_percent) VALUES (?, ?, ?, ?)", id(), shared, "Extra time on timed work", 50);
			counts.accommodation++;
		}
	});
	return counts;
}

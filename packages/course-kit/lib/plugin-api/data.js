/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { valuesOf } from "../workspace/cascade.js";
import { workspaceSettings } from "../workspace/model.js";

/** @typedef {import("./types.js").DataApi} DataApi */
/** @typedef {import("../workspace/types.js").Course} Course */
/** @typedef {import("../workspace/types.js").Institution} Institution */
/** @typedef {import("../workspace/types.js").Offering} Offering */
/** @typedef {import("../workspace/types.js").Term} Term */
/** @typedef {import("../workspace/types.js").Workspace} Workspace */

/**
 * Freezes a value and everything in it.
 * @template T
 * @param {T} value
 * @returns {Readonly<T>}
 */
function deepFreeze(value) {
	if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
		Object.freeze(value);
		for (const child of Object.values(value)) deepFreeze(child);
	}
	return value;
}

/** @template T @param {T} value */
const frozenCopy = (value) => deepFreeze(structuredClone(value));

/**
 * The one way plugins read course and college data. It takes a frozen copy of the workspace
 * once, so reads are cheap and a plugin can neither change the workspace nor learn a file path.
 * Make a new one after the workspace changes.
 * @param {Workspace} workspace
 * @returns {DataApi}
 */
export function createDataApi(workspace) {
	const institutions = frozenCopy(workspace.institutions);
	const courses = frozenCopy(workspace.courses.map((c) => c.data));
	const offerings = frozenCopy(workspace.courses.flatMap((c) => c.offerings.map((o) => o.data)));
	const info = frozenCopy({ id: workspace.config.id, ...(workspace.config.name && { name: workspace.config.name }) });

	const byInstitution = new Map(institutions.map((i) => [i.id, i]));
	/** @type {Map<string, { term: Readonly<Term>, institution: Readonly<Institution> }>} */
	const terms = new Map();
	for (const institution of institutions) for (const term of institution.terms ?? []) terms.set(term.id, { term, institution });
	const byCourse = new Map(courses.map((c) => [c.id, c]));
	const byOffering = new Map(offerings.map((o) => [o.id, o]));
	/** @type {Map<string, Readonly<Record<string, unknown>>>} */
	const settingsCache = new Map();

	return Object.freeze({
		workspace: () => info,
		institutions: () => institutions,
		institution: (id) => byInstitution.get(id),
		term: (id) => terms.get(id)?.term,
		courses: () => courses,
		course: (id) => byCourse.get(id),
		offerings: ({ courseId, status } = {}) => offerings.filter((o) => (!courseId || o.courseId === courseId) && (!status || o.status === status)),
		offering: (id) => byOffering.get(id),
		lms(offeringId) {
			const offering = byOffering.get(offeringId);
			if (!offering?.lmsId) return undefined;
			return terms.get(offering.termId)?.institution.lms?.find((l) => l.id === offering.lmsId);
		},
		settings(scope = {}) {
			const key = JSON.stringify([scope.institutionId, scope.courseId, scope.offeringId]);
			let values = settingsCache.get(key);
			if (!values) settingsCache.set(key, (values = frozenCopy(valuesOf(workspaceSettings(workspace, scope)))));
			return values;
		},
	});
}

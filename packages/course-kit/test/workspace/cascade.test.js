/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { describe, expect, it } from "vitest";
import { resolveSettings, valuesOf } from "../../lib/workspace/cascade.js";

const defaults = { limit: 2, prefix: "X_", folder: "~/p" };

describe("resolveSettings", () => {
	it("uses the kit default when no layer sets a value", () => {
		expect(resolveSettings(defaults, []).limit).toEqual({ value: 2, level: "kit", source: "Kit default" });
	});

	it("lets the most specific layer win", () => {
		const r = resolveSettings(defaults, [
			{ level: "institution", name: "College", values: { limit: 1 } },
			{ level: "instructor", name: "Workspace", values: {} },
			{ level: "course", name: "CS 210", values: { limit: 3 } },
		]);
		expect(r.limit).toEqual({ value: 3, level: "course", source: "CS 210" });
		expect(r.prefix.level).toBe("kit");
	});

	it("keeps a locked value and names the layers it overrode", () => {
		const r = resolveSettings(defaults, [
			{ level: "institution", name: "College pack 3", values: { prefix: "EC_" }, locked: ["prefix"] },
			{ level: "institution", name: "College: your changes", values: { prefix: "MINE_" } },
			{ level: "course", name: "CS 210", values: { prefix: "CS_" } },
		]);
		expect(r.prefix).toEqual({ value: "EC_", level: "institution", source: "College pack 3", lockedBy: "College pack 3", ignored: ["College: your changes", "CS 210"] });
	});

	it("can lock an inherited value without setting one", () => {
		const r = resolveSettings(defaults, [{ level: "institution", name: "College", locked: ["limit"] }, { level: "course", name: "CS 210", values: { limit: 9 } }]);
		expect(r.limit).toMatchObject({ value: 2, level: "kit", lockedBy: "College", ignored: ["CS 210"] });
	});

	it("reads machine-local settings from this computer only", () => {
		const layers = [{ level: /** @type {const} */ ("course"), name: "CS 210", values: { folder: "/committed" } }];
		const machineKeys = new Set(["folder"]);
		expect(resolveSettings(defaults, layers, { machine: { folder: "/data" }, machineKeys }).folder).toEqual({ value: "/data", level: "machine", source: "This computer only" });
		expect(resolveSettings(defaults, layers, { machineKeys }).folder.value).toBe("~/p");
	});

	it("ignores keys that have no kit default", () => {
		expect(Object.keys(resolveSettings(defaults, [{ level: "course", name: "c", values: { other: 1 } }]))).toEqual(["limit", "prefix", "folder"]);
	});

	it("flattens to plain values", () => {
		expect(valuesOf(resolveSettings(defaults, []))).toEqual(defaults);
	});
});

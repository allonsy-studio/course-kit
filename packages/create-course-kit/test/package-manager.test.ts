/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { describe, expect, it } from "vitest";
import { detectPackageManager, installArgs, runScript } from "../src/package-manager.js";

describe("detectPackageManager", () => {
	it.each([
		["npm/11.4.2 node/v24.4.0 darwin arm64 workspaces/false", { name: "npm", major: 11 }],
		["yarn/4.18.1 npm/? node/v24.4.0 linux x64", { name: "yarn", major: 4 }],
		["yarn/1.22.22 npm/? node/v24.4.0 win32 x64", { name: "yarn", major: 1 }],
		["pnpm/10.12.1 npm/? node/v24.4.0 linux x64", { name: "pnpm", major: 10 }],
		["bun/1.2.18 npm/? node/v24.3.0 darwin arm64", { name: "bun", major: 1 }],
		["deno/2.4.0", { name: "npm" }],
		[undefined, { name: "npm" }],
	])("reads %s", (agent, expected) => {
		expect(detectPackageManager(agent)).toEqual(expected);
	});
});

describe("installArgs", () => {
	it("pins the exact version with each package manager", () => {
		expect(installArgs("npm", "x@1")).toEqual(["install", "--save-exact", "--no-fund", "--no-audit", "x@1"]);
		expect(installArgs("pnpm", "x@1")).toEqual(["add", "--save-exact", "x@1"]);
		expect(installArgs("yarn", "x@1")).toEqual(["add", "--exact", "x@1"]);
		expect(installArgs("bun", "x@1")).toEqual(["add", "--exact", "x@1"]);
	});
});

describe("runScript", () => {
	it("uses the shortest command for each", () => {
		expect(runScript("npm", "start")).toBe("npm start");
		expect(runScript("npm", "check")).toBe("npm run check");
		expect(runScript("yarn", "start")).toBe("yarn start");
	});
});

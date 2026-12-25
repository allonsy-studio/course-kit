/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { PassThrough } from "node:stream";
import { expect, it, vi } from "vitest";
import { main } from "../../lib/cli/index.js";
import { builtFiles } from "./helpers.js";
import { copyFixture } from "../workspace/helpers.js";

const built = vi.hoisted(() => ({ dir: "" }));
// The real build is made when core is packed, so tests serve a stand-in.
vi.mock("../../lib/server/files.js", async (original) => {
	const files = /** @type {typeof import("../../lib/server/files.js")} */ (await original());
	return { ...files, dashboardFiles: () => files.dashboardFiles(built.dir) };
});

it("`course-kit start` runs until it is stopped, and prints a link that signs in", async () => {
	built.dir = await builtFiles();
	const cwd = await copyFixture();
	const stop = new AbortController();
	let printed = "";
	const stdout = new PassThrough().on("data", (chunk) => (printed += chunk));
	const running = main(["start"], { cwd, stdin: new PassThrough(), stdout, stderr: stdout, env: { NO_COLOR: "1" }, signal: stop.signal });
	const link = await vi.waitFor(() => {
		const found = /http:\/\/127\.0\.0\.1:\d+\/#code=\S+/.exec(printed);
		if (!found) throw new Error(printed);
		return new URL(found[0]);
	});
	const signedIn = await fetch(`${link.origin}/api/session`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: link.hash.slice("#code=".length) }) });
	expect(signedIn.status).toBe(200);
	stop.abort();
	expect(await running).toBe(0);
	expect(printed).toContain("The dashboard has stopped.");
	await expect(fetch(link.origin)).rejects.toThrow();
});

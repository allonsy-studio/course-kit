/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startDashboard } from "../../lib/server/index.js";
import { browserCommand } from "../../lib/server/open.js";
import { createSession } from "../../lib/server/session.js";
import { tempDir } from "../private/helpers.js";
import { CANVAS, dashboard, GRADING } from "./helpers.js";

describe("who can reach the dashboard", () => {
	it("listens on this computer only", async () => {
		const { server } = await dashboard();
		expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
	});

	it("refuses a host name that is not its own, on every path", async () => {
		const { request, server, token } = await dashboard();
		const { port } = new URL(server.url);
		for (const host of ["evil.example", `evil.example:${port}`, "127.0.0.1", "127.0.0.1:1", `127.0.0.1.evil.example:${port}`])
			for (const target of ["/", "/api/courses"]) expect((await request("GET", target, { headers: { host, authorization: `Bearer ${token}` } })).status, host + target).toBe(403);
		expect((await request("GET", "/", { headers: { host: `localhost:${port}` } })).status).toBe(200);
	});

	it("refuses requests from other websites, even with the token", async () => {
		const { request, server, token } = await dashboard();
		const { port } = new URL(server.url);
		for (const origin of ["https://evil.example", "null", `https://127.0.0.1:${port}`, "http://127.0.0.1:1"]) expect((await request("GET", "/api/courses", { headers: { origin, authorization: `Bearer ${token}` } })).status, origin).toBe(403);
		expect((await request("GET", "/api/courses", { headers: { origin: server.url, authorization: `Bearer ${token}` } })).status).toBe(200);
	});

	it("needs the session token for every API request", async () => {
		const { request, token } = await dashboard();
		for (const [method, target] of [["GET", "/api/courses"], ["GET", "/api/settings"], ["PUT", "/api/settings"], ["POST", "/api/backups"], ["GET", "/api/nope"]]) {
			expect((await request(method, target)).status, target).toBe(401);
			expect((await request(method, target, { headers: { authorization: "Bearer wrong" } })).status, target).toBe(401);
		}
		expect((await request("GET", "/api/nope", { headers: { authorization: `Bearer ${token}` } })).status).toBe(404);
	});

	it("signs in once with a launch link, and every time with the terminal's link", async () => {
		const { request, server, token } = await dashboard();
		const signIn = (/** @type {string} */ link) => request("POST", "/api/session", { body: { code: link.split("#code=")[1] } });
		const launch = server.launchLink();
		expect(launch).not.toContain(token);
		expect((await signIn(launch)).json).toEqual({ token });
		expect((await signIn(launch)).status).toBe(401);
		expect((await signIn(server.link)).json).toEqual({ token });
		expect((await signIn(server.link)).json).toEqual({ token });
		expect((await signIn("#code=guess")).status).toBe(401);
	});

	it("lets a launch code expire", () => {
		let now = 0;
		const session = createSession(() => now);
		const code = session.launchCode();
		now = 60_001;
		expect(session.redeem(code)).toBeUndefined();
	});

	it("sends headers that keep other sites out", async () => {
		const { request } = await dashboard();
		const { headers } = await request("GET", "/");
		expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
		expect(headers["content-security-policy"]).not.toContain("unsafe");
		expect(headers).toMatchObject({ "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cross-origin-resource-policy": "same-origin" });
		expect(headers["access-control-allow-origin"]).toBeUndefined();
	});
});

describe("requests", () => {
	it("refuses a body that is not a JSON object, or is too large", async () => {
		const { api, request, token } = await dashboard();
		const authorization = `Bearer ${token}`;
		expect((await api("PUT", "/settings", "{")).status).toBe(400);
		expect((await api("PUT", "/settings", "[]")).status).toBe(400);
		expect((await request("PUT", "/api/settings", { body: "a=1", headers: { authorization, "content-type": "application/x-www-form-urlencoded" } })).status).toBe(415);
		expect((await api("PUT", "/settings", { pad: "x".repeat(2 ** 20) })).status).toBe(413);
	});

	it("hides the details of an unexpected failure and logs them", async () => {
		const { api, root, logged } = await dashboard();
		await writeFile(path.join(root, "package.json"), "{");
		const { status, json } = await api("GET", "/courses");
		expect(status).toBe(500);
		expect(json).toEqual({ error: "Something went wrong in course-kit. The terminal shows the details." });
		expect(logged[0]).toMatch(/^GET \/api\/courses: SyntaxError/);
	});

	it("runs changes one at a time, so none is lost", async () => {
		const { api, readJson } = await dashboard();
		const save = (/** @type {Record<string, unknown>} */ set) => api("PUT", "/settings", { level: "instructor", id: "instructor-sample-7hq2xd", set });
		const results = await Promise.all([save({ extensionLimit: 5 }), save({ instructorFilePrefix: "KEY_" }), save({ teachingAssistant: true })]);
		expect(results.map((r) => r.status)).toEqual([204, 204, 204]);
		expect(await readJson("settings.json")).toMatchObject({ showTimeEstimates: true, extensionLimit: 5, instructorFilePrefix: "KEY_", teachingAssistant: true });
	});
});

describe("files", () => {
	it("serves the app at every page address, and its assets", async () => {
		const { request } = await dashboard();
		for (const target of ["/", "/settings?level=course", "/plugins/grading/queue"]) expect((await request("GET", target)).text, target).toContain("<title>course-kit</title>");
		const asset = await request("GET", "/assets/app-1a2b.js");
		expect(asset.headers).toMatchObject({ "content-type": "text/javascript; charset=utf-8", "cache-control": expect.stringContaining("immutable") });
		expect((await request("HEAD", "/")).text).toBe("");
		expect((await request("GET", "/assets/gone.js")).status).toBe(404);
		expect((await request("POST", "/")).status).toBe(405);
	});

	it("never serves a file from outside the build", async () => {
		const { request } = await dashboard();
		for (const target of ["/../package.json", "/%2e%2e/package.json", "/..%2f..%2fetc%2fpasswd.json", "/assets/..%5c..%5cx.json"]) expect((await request("GET", target)).status, target).toBe(404);
		expect((await request("GET", "/%")).status).toBe(400);
	});

	it("serves an enabled plugin's browser files only", async () => {
		const { request, api, root } = await dashboard({ installed: ["grading", "canvas"], listed: [GRADING] });
		const { json } = await api("GET", "/plugins");
		expect(json).toEqual({ on: ["grading"], pages: [{ route: "/plugins/grading/queue", title: "Grading queue", nav: "Grading", module: "/plugin-files/grading/0.1.0/pages/queue.js" }] });
		expect((await request("GET", json.pages[0].module)).headers["content-type"]).toContain("text/javascript");

		const dir = path.join(root, "node_modules", ...GRADING.split("/"));
		await symlink(path.join(root, "settings.local.json"), path.join(dir, "leak.json"));
		for (const file of ["leak.json", "migrations/0001-init.sql", "..%2f..%2f..%2fsettings.local.json", "%2e%2e/course-kit-canvas/plugin.js", "pages", "gone.js"]) expect((await request("GET", `/plugin-files/grading/0.1.0/${file}`)).status, file).toBe(404);
		expect(CANVAS).toBeTruthy();
		expect((await request("GET", "/plugin-files/canvas/0.1.0/plugin.js")).status).toBe(404);
	});
});

describe("starting", () => {
	it("explains a missing build, a folder that is not a workspace and a taken port", async () => {
		const { root, server } = await dashboard();
		const empty = await tempDir();
		await expect(startDashboard({ root, files: empty })).rejects.toThrow("The dashboard is missing");
		await expect(startDashboard({ root: empty })).rejects.toThrow("is not a course-kit workspace");
		const port = Number(new URL(server.url).port);
		const files = await (await import("./helpers.js")).builtFiles();
		await expect(startDashboard({ root, files, port })).rejects.toThrow(`Port ${port} is in use`);
	});

	it("opens a browser without a shell, and only where there is a desktop", () => {
		expect(browserCommand("http://x", "darwin", {})).toEqual(["open", ["http://x"]]);
		expect(browserCommand("http://x", "win32", {})).toEqual(["rundll32", ["url.dll,FileProtocolHandler", "http://x"]]);
		expect(browserCommand("http://x", "linux", { DISPLAY: ":0" })).toEqual(["xdg-open", ["http://x"]]);
		expect(browserCommand("http://x", "linux", {})).toBeUndefined();
	});
});

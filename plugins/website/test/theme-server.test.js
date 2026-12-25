/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

import { ENDPOINT, themeMiddleware } from "../lib/theme-server.js";

let server;
let base;
let dir;

beforeAll(async () => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "course-kit-server-"));
	const middleware = themeMiddleware({ dataDir: dir });
	server = http.createServer((req, res) => middleware(req, res, () => {
		res.statusCode = 404;
		res.end("next");
	}));
	await new Promise((done) => server.listen(0, "127.0.0.1", done));
	base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(() => server.close());

const post = (body, headers = {}) =>
	fetch(base + ENDPOINT, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });

test("GET returns the token table and an empty theme when there is no file", async () => {
	const response = await fetch(base + ENDPOINT);
	expect(response.status).toBe(200);
	const data = await response.json();
	expect(data.theme).toStrictEqual({});
	expect(data.tokens.some((token) => token.key === "accent" && token.site && token.deck)).toBeTruthy();
	expect(data.tokens.some((token) => token.key === "link" && token.site && !token.deck)).toBeTruthy();
	expect(data.gradient).toBe(undefined);
});

test("POST writes a valid theme, schema first", async () => {
	const response = await post({ accent: "#1B998B", site: { page: { light: "#FBF9F3", dark: "#181b25" } } });
	expect(response.status).toBe(200);
	const written = fs.readFileSync(path.join(dir, "theme.json"), "utf8");
	expect(written.startsWith('{\n\t"$schema": "../node_modules/@allons-y/course-kit-website/schemas/theme.schema.json",')).toBeTruthy();
	expect(JSON.parse(written).accent).toBe("#1B998B");
	expect((await (await fetch(base + ENDPOINT)).json()).theme.accent).toBe("#1B998B");
});

test("POST refuses a bad theme and leaves the file alone", async () => {
	const before = fs.readFileSync(path.join(dir, "theme.json"), "utf8");
	const response = await post({ magenta: "#f0f" });
	expect(response.status).toBe(400);
	expect((await response.json()).error).toMatch(/"magenta" is not a color token/);
	expect((await post("{ nope")).status).toBe(400);
	expect((await post({ page: "red; } body { display: none" })).status).toBe(400);
	expect(fs.readFileSync(path.join(dir, "theme.json"), "utf8")).toBe(before);
});

test("POST refuses another origin and anything but JSON", async () => {
	expect((await post({ accent: "red" }, { origin: "https://evil.example" })).status).toBe(403);
	expect((await post({ accent: "red" }, { "content-type": "text/plain" })).status).toBe(415);
	expect((await post({ accent: "red" }, { origin: base })).status).toBe(200);
});

test("other paths pass through", async () => {
	const response = await fetch(`${base}/styles/base.css`);
	expect(response.status).toBe(404);
	expect(await response.text()).toBe("next");
});

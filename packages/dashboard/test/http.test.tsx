/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ApiError, createHttpApi, reason } from "../src/api/client.js";
import { createSampleApi } from "../src/api/sample.js";
import { createSession } from "../src/api/session.js";
import { renderApp } from "./render.js";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** An in-memory stand-in for `localStorage`. */
function store(token?: string) {
	const values = new Map(token ? [["course-kit.token", token]] : []);
	return { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v) };
}

function setup(answer: () => Response | Promise<Response>, token = "t0ken") {
	const fetcher = vi.fn<typeof fetch>(async () => answer());
	const session = createSession({ fetcher, store: store(token) });
	return { fetcher, session, api: createHttpApi({ session, fetcher }) };
}

describe("createSession", () => {
	it("trades the code in a sign-in link for the token", async () => {
		const { session, fetcher } = setup(() => json(200, { token: "fresh" }), "");
		expect(await session.signIn("#general")).toBe(false);
		expect(fetcher).not.toHaveBeenCalled();
		expect(await session.signIn("#code=abc")).toBe(true);
		expect(fetcher).toHaveBeenCalledWith("/api/session", expect.objectContaining({ method: "POST", body: '{"code":"abc"}' }));
		expect(session.token()).toBe("fresh");
	});

	it("keeps the token it has when a code no longer works", async () => {
		const { session } = setup(() => json(401, { error: "used" }));
		expect(await session.signIn("#code=old")).toBe(false);
		expect(session.token()).toBe("t0ken");
	});
});

describe("createHttpApi", () => {
	it("sends the token as a header, never in the address", async () => {
		const { api, fetcher } = setup(() => json(200, []));
		await api.getSettings({ course: "cs-210", offering: "o1" });
		const [url, init] = fetcher.mock.calls[0]!;
		expect(url).toBe("/api/settings?course=cs-210&offering=o1");
		expect(init!.headers).toMatchObject({ Authorization: "Bearer t0ken" });
	});

	it("escapes package names and file names in addresses", async () => {
		const { api, fetcher } = setup(() => json(200, {}));
		await api.setPluginEnabled("@allons-y/grading", true);
		await api.restoreBackup("a/b.ckbackup", "secret");
		expect(fetcher.mock.calls.map(([url]) => url)).toEqual(["/api/plugins/%40allons-y%2Fgrading", "/api/backups/a%2Fb.ckbackup/restore"]);
	});

	it("turns a 422 into field messages, and keeps the server's reason for the rest", async () => {
		await expect(setup(() => json(422, { error: "x", fields: { name: "Enter a name." } })).api.saveInstitution({ id: null, name: "", timezone: "UTC" })).rejects.toMatchObject({ fields: { name: "Enter a name." } });
		await expect(setup(() => json(409, { error: "That file has a problem." })).api.listCourses()).rejects.toMatchObject({ status: 409, message: "That file has a problem." });
		await expect(setup(() => new Response("<html>", { status: 502 })).api.listCourses()).rejects.toBeInstanceOf(ApiError);
	});

	it("says course-kit is not running when nothing answers", async () => {
		const { api } = setup(() => Promise.reject(new TypeError("Failed to fetch")));
		const error = await api.listCourses().catch((e: unknown) => e);
		expect(reason(error)).toMatch(/^course-kit is not running\./);
	});
});

describe("signed out", () => {
	it("says how to sign in again, keeps the page, and clears once a request works", async () => {
		let status = 401;
		const { api, session } = setup(() => json(status, status === 401 ? { error: "Sign in." } : []));
		renderApp("/materials", { ...createSampleApi(), listCourses: api.listCourses }, session);
		expect(await screen.findByRole("alert")).toHaveTextContent("This page is signed out.");
		expect(screen.getByRole("heading", { level: 1, name: "Materials" })).toBeInTheDocument();
		status = 200;
		await act(() => api.listCourses());
		await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
	});
});

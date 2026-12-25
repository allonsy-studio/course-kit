/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useSyncExternalStore } from "react";

/** The part of `localStorage` the session uses. */
type TokenStore = Pick<Storage, "getItem" | "setItem">;

/** This browser's sign-in to the local server. */
export interface Session {
	/** Read for each request, so a tab picks up a sign-in made in another one. */
	token(): string | null;
	/** Trades the code in a `#code=` link for the token. Returns false when there is no code or it no longer works. */
	signIn(hash: string): Promise<boolean>;
	/** Set after each answer from the server. */
	setSignedOut(signedOut: boolean): void;
	signedOut(): boolean;
	subscribe(listener: () => void): () => void;
}

const KEY = "course-kit.token";

/** Keeps the token for this page only, for browsers that block storage. */
function memoryStore(): TokenStore {
	const values = new Map<string, string>();
	return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value) };
}

/** `localStorage`, or memory where the browser blocks it. */
function defaultStore(): TokenStore {
	try {
		localStorage.getItem(KEY);
		return localStorage;
	} catch {
		return memoryStore();
	}
}

export interface SessionOptions {
	/** Where the server's API lives. */
	baseUrl?: string;
	fetcher?: typeof fetch;
	store?: TokenStore;
}

export function createSession({ baseUrl = "/api", fetcher = fetch, store = defaultStore() }: SessionOptions = {}): Session {
	let signedOut = false;
	const listeners = new Set<() => void>();
	const setSignedOut = (next: boolean) => {
		if (signedOut === next) return;
		signedOut = next;
		for (const listener of listeners) listener();
	};
	return {
		token: () => store.getItem(KEY),
		async signIn(hash) {
			const code = new URLSearchParams(hash.replace(/^#/, "")).get("code");
			if (!code) return false;
			try {
				const res = await fetcher(`${baseUrl}/session`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
				if (!res.ok) return false;
				store.setItem(KEY, ((await res.json()) as { token: string }).token);
				setSignedOut(false);
				return true;
			} catch {
				return false;
			}
		},
		setSignedOut,
		signedOut: () => signedOut,
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
	};
}

const never = { subscribe: () => () => {}, signedOut: () => false };

/** Whether the server has turned this page away. Always false with sample data, which has no session. */
export function useSignedOut(session?: Session): boolean {
	const { subscribe, signedOut } = session ?? never;
	return useSyncExternalStore(subscribe, signedOut);
}

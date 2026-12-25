/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { spawn } from "node:child_process";

/**
 * The command that opens an address in the default browser. None goes through a shell.
 * @param {string} url
 * @param {NodeJS.Platform} platform
 * @param {NodeJS.ProcessEnv} env
 * @returns {[command: string, args: string[]] | undefined} undefined where there is no desktop
 */
export function browserCommand(url, platform = process.platform, env = process.env) {
	if (platform === "darwin") return ["open", [url]];
	if (platform === "win32") return ["rundll32", ["url.dll,FileProtocolHandler", url]];
	return env.DISPLAY || env.WAYLAND_DISPLAY ? ["xdg-open", [url]] : undefined;
}

/**
 * Opens an address in the default browser. Does nothing when it can't, so print the link too.
 * @param {string} url
 */
export function openBrowser(url) {
	const command = browserCommand(url);
	if (!command) return;
	spawn(command[0], command[1], { detached: true, stdio: "ignore" })
		.on("error", () => {})
		.unref();
}

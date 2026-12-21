/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/** Package managers a workspace can be set up with. */
export type PackageManagerName = "npm" | "pnpm" | "yarn" | "bun";

export interface PackageManager {
	name: PackageManagerName;
	/** Major version, when the user agent gives one. */
	major?: number;
}

const NAMES = new Set<string>(["npm", "pnpm", "yarn", "bun"]);

/**
 * The package manager that ran this command, from `npm_config_user_agent`, such as
 * "yarn/4.18.1 npm/? node/v24.4.0 darwin arm64". Falls back to npm.
 * @param userAgent
 */
export function detectPackageManager(userAgent: string | undefined): PackageManager {
	const [name, version] = (userAgent ?? "").split(" ")[0]?.split("/") ?? [];
	if (!name || !NAMES.has(name)) return { name: "npm" };
	const major = Number.parseInt(version ?? "", 10);
	return Number.isNaN(major) ? { name: name as PackageManagerName } : { name: name as PackageManagerName, major };
}

/**
 * Whether a name is one of the supported package managers.
 * @param name
 */
export const isPackageManager = (name: string): name is PackageManagerName => NAMES.has(name);

/**
 * Arguments that add one package, pinned to the exact version installed.
 * @param pm
 * @param spec such as "@allons-y/course-kit@latest"
 */
export function installArgs(pm: PackageManagerName, spec: string): string[] {
	switch (pm) {
		case "npm":
			return ["install", "--save-exact", "--no-fund", "--no-audit", spec];
		case "pnpm":
			return ["add", "--save-exact", spec];
		case "yarn":
		case "bun":
			return ["add", "--exact", spec];
	}
}

/**
 * The command that runs a package.json script, for the last message.
 * @param pm
 * @param script
 */
export const runScript = (pm: PackageManagerName, script: string): string => (pm === "npm" && script !== "start" ? `npm run ${script}` : `${pm} ${script}`);

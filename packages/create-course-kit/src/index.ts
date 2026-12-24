/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { spawn } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs, styleText } from "node:util";
import { prepareFolder, type PreparedFolder, packageName, undoFolder } from "./folder.js";
import { detectPackageManager, installArgs, isPackageManager, type PackageManager, runScript } from "./package-manager.js";

/** The core package every workspace installs. */
export const CORE = "@allons-y/course-kit";

/** The oldest Node major course-kit runs on; matches `engines.node`. */
export const MIN_NODE = 24;

const DEFAULT_FOLDER = "my-courses";

const HELP = `Usage: npm create @allons-y/course-kit [folder] [-- options]

Sets up a course-kit workspace in a new folder: installs ${CORE}, pinned to an exact
version, then adds the workspace files and a git repository.

Options:
  --kit <version>      ${CORE} version, dist-tag or .tgz file (default: latest)
  --pm <name>          npm, pnpm, yarn or bun (default: the one that ran this)
  --name <name>        Workspace display name (default: the folder name)
  --no-git             Don't start a git repository
  -h, --help           Show this help`;

/** Result of a child process. */
export interface RunResult {
	code: number;
	output: string;
}

/** Runs a command; `inherit` shows its output live instead of collecting it. */
export type Runner = (command: string, args: string[], options: { cwd: string; inherit?: boolean }) => Promise<RunResult>;

export interface Io {
	stdin: NodeJS.ReadableStream & { isTTY?: boolean };
	stdout: NodeJS.WritableStream & { isTTY?: boolean };
	stderr: NodeJS.WritableStream & { isTTY?: boolean };
	cwd: string;
	env: NodeJS.ProcessEnv;
	nodeVersion: string;
	run: Runner;
}

/**
 * Runs a command without a shell. Windows can only start npm's `.cmd` shims through one, so
 * there the arguments are checked first and passed through `cmd.exe`.
 */
export const run: Runner = (command, args, { cwd, inherit = false }) =>
	new Promise((resolve, reject) => {
		const shell = process.platform === "win32" && command !== process.execPath;
		const child = spawn(shell ? `${command}.cmd` : command, shell ? args.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg)) : args, {
			cwd,
			shell,
			stdio: inherit ? "inherit" : ["ignore", "pipe", "pipe"],
		});
		let output = "";
		child.stdout?.on("data", (chunk: Buffer) => (output += chunk));
		child.stderr?.on("data", (chunk: Buffer) => (output += chunk));
		child.on("error", reject);
		child.on("close", (code) => resolve({ code: code ?? 1, output }));
	});

/** A version or dist-tag, such as 1.0.0, 1.2.0-beta.1 or latest: nothing a shell would read. */
const VERSION = /^[\w.+-]+$/;

/**
 * The package spec to install core from: `latest`, a version or tag, or a local `.tgz` file
 * (for trying a build before it is published).
 * @param kit the --kit option
 * @param cwd
 */
export function coreSpec(kit: string | undefined, cwd: string): string {
	if (!kit) return `${CORE}@latest`;
	if (/\.tgz$/i.test(kit) || kit.startsWith("file:")) return `${CORE}@file:${path.resolve(cwd, kit.replace(/^file:/, ""))}`;
	if (!VERSION.test(kit)) throw new Error(`--kit "${kit}" is not a version, tag or .tgz file.`);
	return `${CORE}@${kit}`;
}

/**
 * Sets up a workspace. Returns the exit code.
 * @param argv arguments after the command name
 * @param overrides streams, environment and runner; tests pass their own
 */
export async function main(argv: string[], overrides: Partial<Io> = {}): Promise<number> {
	const io: Io = { stdin: process.stdin, stdout: process.stdout, stderr: process.stderr, cwd: process.cwd(), env: process.env, nodeVersion: process.versions.node, run, ...overrides };
	const paint = (format: Parameters<typeof styleText>[0], text: string, stream: NodeJS.WritableStream = io.stdout) => styleText(format, text, { stream, validateStream: true });
	const say = (text = "") => io.stdout.write(`${text}\n`);
	const step = (text: string) => say(`${paint("green", "✔")} ${text}`);
	const fail = (text: string) => {
		io.stderr.write(`${paint("red", "✖", io.stderr)} ${text}\n`);
		return 1;
	};

	let values;
	let positionals;
	try {
		({ values, positionals } = parseArgs({
			args: argv,
			options: { kit: { type: "string" }, pm: { type: "string" }, name: { type: "string" }, git: { type: "boolean", default: true }, help: { type: "boolean", short: "h", default: false } },
			allowPositionals: true,
			allowNegative: true,
		}));
	} catch (error) {
		fail((error as Error).message);
		say(HELP);
		return 2;
	}
	if (values.help) {
		say(HELP);
		return 0;
	}

	const major = Number.parseInt(io.nodeVersion, 10);
	if (major < MIN_NODE) return fail(`course-kit needs Node ${MIN_NODE} or later, and this is Node ${io.nodeVersion}. Install the current LTS from https://nodejs.org, then try again.`);

	let pm: PackageManager = detectPackageManager(io.env.npm_config_user_agent);
	if (values.pm) {
		if (!isPackageManager(values.pm)) return fail(`--pm must be npm, pnpm, yarn or bun, not "${values.pm}".`);
		pm = { name: values.pm };
	}

	let spec: string;
	try {
		spec = coreSpec(values.kit, io.cwd);
	} catch (error) {
		return fail((error as Error).message);
	}

	let target = positionals[0];
	if (!target && io.stdin.isTTY && io.stdout.isTTY) {
		const rl = createInterface({ input: io.stdin, output: io.stdout });
		target = (await rl.question(`Folder for your workspace (${DEFAULT_FOLDER}): `)).trim();
		rl.close();
	}
	const dir = path.resolve(io.cwd, target || DEFAULT_FOLDER);

	let folder: PreparedFolder;
	try {
		folder = await prepareFolder(dir);
	} catch (error) {
		return fail((error as Error).message);
	}
	const shown = path.relative(io.cwd, dir) || ".";
	step(`${folder.created ? "Created" : "Using"} ${shown}`);

	try {
		await writeFile(path.join(dir, "package.json"), `${JSON.stringify({ name: packageName(dir), private: true, description: "Course-kit workspace", type: "module" }, null, "\t")}\n`);
		if (pm.name === "yarn") {
			// An empty lockfile makes the folder its own Yarn project, even inside another one.
			await writeFile(path.join(dir, "yarn.lock"), "");
			if ((pm.major ?? 1) >= 2) await writeFile(path.join(dir, ".yarnrc.yml"), "nodeLinker: node-modules\n");
		}
		step("Wrote package.json");

		say(`${paint("dim", "…")} Installing ${CORE} with ${pm.name} (this can take a minute)`);
		const install = await io.run(pm.name, installArgs(pm.name, spec), { cwd: dir });
		if (install.code !== 0) throw new Error(`${pm.name} couldn't install ${CORE}:\n${install.output.trim()}`);
		const installed = JSON.parse(await readFile(path.join(dir, "node_modules", CORE, "package.json"), "utf8")) as { version: string; bin?: string | Record<string, string> };
		step(`Installed ${CORE} ${installed.version}`);

		// Packing turns `bin` into a plain string when the command is named after the package.
		const bin = typeof installed.bin === "string" ? installed.bin : installed.bin?.["course-kit"];
		if (!bin) throw new Error(`${CORE} ${installed.version} has no course-kit command. Workspaces need ${CORE} 1.0.0 or later; pass --kit to choose a version.`);
		const args = [path.join(dir, "node_modules", CORE, bin), "init", ...(values.name ? ["--name", values.name] : []), ...(values.git ? [] : ["--no-git"])];
		const init = await io.run(process.execPath, args, { cwd: dir, inherit: true });
		if (init.code !== 0) throw new Error(`Setting up the workspace files failed.${init.output ? `\n${init.output.trim()}` : ""}`);
	} catch (error) {
		await undoFolder(folder);
		say();
		return fail(`${(error as Error).message}\n\nNothing was left behind in ${shown}.`);
	}

	say();
	say(paint("bold", "Your workspace is ready."));
	say("Add your first course:");
	say();
	const cd = shown === "." ? "" : `cd ${/\s/.test(shown) ? `"${shown}"` : shown} && `;
	say(`  ${paint("cyan", `${cd}npx course-kit add`)}`);
	say();
	say(`The Instructor Dashboard is coming in a later version. You will open it with ${paint("cyan", runScript(pm.name, "start"))}.`);
	return 0;
}

/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { addCourse, fetchCourses, findCourse, findWorkspace, giveRepo, initWorkspace, readConfig, suggestedRepoName, UnverifiedRemoteError } from "../commands/index.js";
import { checkWorkspace, loadWorkspace } from "../workspace/index.js";
import { output, prompter } from "./output.js";

/** @typedef {import("./output.js").Io} Io */
/** @typedef {ReturnType<typeof output>} Out */
/** @typedef {ReturnType<typeof prompter>} Prompter */

/** A mistake in how a command was typed: exit code 2 and a pointer to help. */
class UsageError extends Error {}

const HELP = `Usage: course-kit <command> [options]

Commands:
  init               Set up a workspace in this folder
  add [title]        Add a course, or bring in one with --repo
  repo <course> [address]
                     Give a course its own private repo and push it
  fetch              Fetch every course in the course list
  check              Check the workspace files for problems
  start              Open the Instructor Dashboard

Options:
  -w, --workspace <folder>   The workspace (default: the nearest one above this folder)
  -h, --help                 Show help for a command
  -v, --version              Show the course-kit version`;

/** @type {Record<string, { usage: string, options: import("node:util").ParseArgsConfig["options"] }>} */
const COMMANDS = {
	init: {
		usage: `Usage: course-kit init [--name <name>] [--no-git]

Sets up a workspace in this folder: course-kit.json, settings.json, institutions.json,
a .gitignore and a git repository. Never writes over a file that is already there.`,
		options: { name: { type: "string" }, git: { type: "boolean", default: true } },
	},
	add: {
		usage: `Usage: course-kit add [title] [--code <code>] [--institution <id>] [--repo <address>] [--folder <name>] [--no-git]

Adds a course to the workspace. With --repo, fetches a course that already has a repo;
otherwise starts a new course folder with its own git history. Nothing is pushed.`,
		options: { code: { type: "string" }, institution: { type: "string" }, repo: { type: "string" }, folder: { type: "string" }, git: { type: "boolean", default: true } },
	},
	repo: {
		usage: `Usage: course-kit repo <course> [address] [--yes]

Gives a course its own repo. Make an empty private repository first, such as on GitHub,
then pass its address. course-kit checks for student data and keys, checks the repo is
private, pushes the course's history and records the address in course-kit.json.

  --yes   Push to a host whose privacy course-kit can't check (anything but GitHub)`,
		options: { yes: { type: "boolean", short: "y", default: false } },
	},
	fetch: {
		usage: `Usage: course-kit fetch [--jobs <n>]

Fetches every course in the course list that isn't in the workspace yet, such as on a new
computer. Folders that are already here are left alone.`,
		options: { jobs: { type: "string" } },
	},
	check: {
		usage: `Usage: course-kit check

Checks the workspace files against their schemas and each other. Exits with 1 on errors.`,
		options: {},
	},
	start: {
		usage: `Usage: course-kit start [--port <n>] [--no-open]

Opens the Instructor Dashboard in your browser. It runs on this computer only, until you
press Ctrl+C in this window.

  --port <n>   Use this port (default: the first free one from 4310)
  --no-open    Print the link without opening a browser`,
		options: { port: { type: "string" }, open: { type: "boolean", default: true } },
	},
};

/** @type {import("node:util").ParseArgsConfig["options"]} */
const GLOBAL = { workspace: { type: "string", short: "w" }, help: { type: "boolean", short: "h", default: false } };

/**
 * Runs the `course-kit` command line.
 * @param {string[]} argv arguments after the command name
 * @param {Partial<Io>} [streams]
 * @returns {Promise<number>} the exit code
 */
export async function main(argv, streams = {}) {
	/** @type {Io} */
	const io = { stdin: process.stdin, stdout: process.stdout, stderr: process.stderr, cwd: process.cwd(), env: process.env, ...streams };
	const out = output(io);
	const [name, ...rest] = argv;
	if (!name || name === "-h" || name === "--help" || name === "help") {
		out.line(HELP);
		return 0;
	}
	if (name === "-v" || name === "--version") {
		const pkg = JSON.parse(await readFile(new URL("../../package.json", import.meta.url), "utf8"));
		out.line(pkg.version);
		return 0;
	}
	const command = COMMANDS[name];
	if (!command) {
		out.error(`Unknown command "${name}".`);
		out.line(HELP);
		return 2;
	}
	const ask = prompter(io);
	try {
		const { values, positionals } = parseArgs({ args: rest, options: { ...GLOBAL, ...command.options }, allowPositionals: true, allowNegative: true });
		if (values.help) {
			out.line(command.usage);
			return 0;
		}
		return await RUN[/** @type {keyof typeof RUN} */ (name)]({ values, positionals, io, out, ask });
	} catch (error) {
		const message = /** @type {Error} */ (error).message;
		if (error instanceof UsageError || /** @type {NodeJS.ErrnoException} */ (error).code?.startsWith("ERR_PARSE_ARGS")) {
			out.error(message);
			out.line(command.usage);
			return 2;
		}
		out.error(message);
		return 1;
	} finally {
		ask.close();
	}
}

/**
 * @typedef {object} Context
 * @property {Record<string, string | boolean | (string | boolean)[] | undefined>} values
 * @property {string[]} positionals
 * @property {Io} io
 * @property {Out} out
 * @property {Prompter} ask
 */

/**
 * The workspace a command works in.
 * @param {Context} context
 */
async function workspaceRoot({ values, io }) {
	if (typeof values.workspace === "string") return path.resolve(io.cwd, values.workspace);
	const root = await findWorkspace(io.cwd);
	if (!root) throw new Error(`${io.cwd} is not inside a course-kit workspace. Run this in your workspace folder, or pass --workspace.`);
	return root;
}

/**
 * Takes a value from a flag, then a positional, then a question; fails without a terminal.
 * @param {Context} context
 * @param {string | undefined} given
 * @param {string} question
 * @param {string} flag what to pass instead, for the error
 */
async function required({ ask }, given, question, flag) {
	const value = given?.trim() || (await ask.ask(question)).trim();
	if (!value) throw new UsageError(`Missing ${flag}.`);
	return value;
}

/** @type {Record<keyof typeof COMMANDS, (context: Context) => Promise<number>>} */
const RUN = {
	async init({ values, io, out }) {
		const dir = typeof values.workspace === "string" ? path.resolve(io.cwd, values.workspace) : io.cwd;
		const { id } = await initWorkspace({ dir, name: /** @type {string | undefined} */ (values.name), git: values.git !== false, onStep: out.step });
		out.line();
		out.heading(`Workspace ${id} is ready.`);
		out.line(`Add your first course with ${out.code("npx course-kit add")}.`);
		return 0;
	},

	async add(context) {
		const { values, positionals, out, ask } = context;
		const root = await workspaceRoot(context);
		let remote = /** @type {string | undefined} */ (values.repo);
		let title = positionals[0];
		let code = /** @type {string | undefined} */ (values.code);
		let institutionId = /** @type {string | undefined} */ (values.institution);
		if (ask.interactive && !remote && !title) remote = (await ask.ask("Does the course already have a repo? Paste its address, or leave blank to start a new one")) || undefined;
		if (!remote) {
			title = await required(context, title, "Course title", "the course title");
			code ??= (await ask.ask("Catalog code, such as CS 210 (optional)")) || undefined;
			if (ask.interactive && !institutionId) {
				const { institutions } = await loadWorkspace(root);
				if (institutions.length) {
					out.line(institutions.map((i, n) => `  ${n + 1}. ${i.name}`).join("\n"));
					const pick = Number(await ask.ask("Institution number (optional)"));
					institutionId = institutions[pick - 1]?.id;
				}
			}
		}
		const added = await addCourse({ root, title, code, institutionId, remote, folder: /** @type {string | undefined} */ (values.folder), git: values.git !== false, onStep: out.step });
		out.line();
		out.heading(`${added.id} is in your workspace.`);
		if (!added.cloned) out.line(`It stays on this computer until you give it a repo: ${out.code(`npx course-kit repo ${added.id}`)}`);
		return 0;
	},

	async repo(context) {
		const { values, positionals, out, ask } = context;
		const root = await workspaceRoot(context);
		const course = await required(context, positionals[0], "Course ID or folder", "the course: course-kit repo <course> <address>");
		const entry = findCourse(await readConfig(root), course);
		if (!positionals[1] && ask.interactive) out.line(`Make an empty private repository, such as ${out.code(suggestedRepoName(entry.id))} on GitHub, then paste its address.`);
		const remote = await required(context, positionals[1], "Repository address", "the repository address: course-kit repo <course> <address>");
		const options = { root, course: entry.id, remote, env: context.io.env, onStep: out.step };
		try {
			await giveRepo({ ...options, allowUnverified: values.yes === true });
		} catch (error) {
			if (!(error instanceof UnverifiedRemoteError) || !ask.interactive) throw error;
			if (!(await ask.confirm(`${error.detail[0].toUpperCase()}${error.detail.slice(1)}. Is ${remote} private?`))) throw error;
			await giveRepo({ ...options, allowUnverified: true });
		}
		out.line();
		out.heading(`${entry.id} now has its own repo.`);
		return 0;
	},

	async fetch(context) {
		const { values, out } = context;
		const root = await workspaceRoot(context);
		const jobs = values.jobs === undefined ? undefined : Number(values.jobs);
		if (jobs !== undefined && !(Number.isInteger(jobs) && jobs > 0)) throw new UsageError("--jobs must be a whole number above 0.");
		const result = await fetchCourses({ root, jobs, onStep: out.step });
		out.line();
		out.heading(`Fetched ${result.fetched.length}, already here ${result.present.length}, not fetched ${result.failed.length + result.noRemote.length}.`);
		return result.failed.length ? 1 : 0;
	},

	async check(context) {
		const { out } = context;
		const workspace = await loadWorkspace(await workspaceRoot(context));
		const issues = checkWorkspace(workspace);
		for (const issue of issues) {
			const where = `${issue.file}${issue.path ? ` ${issue.path}` : ""}`;
			if (issue.severity === "error") out.error(`${where}: ${issue.message}`);
			else out.step({ status: "warning", message: `${where}: ${issue.message}` });
		}
		const errors = issues.filter((i) => i.severity === "error").length;
		if (!issues.length) out.step({ status: "done", message: "No problems found" });
		else out.line(`\n${errors} error${errors === 1 ? "" : "s"}, ${issues.length - errors} warning${issues.length - errors === 1 ? "" : "s"}.`);
		return errors ? 1 : 0;
	},

	async start(context) {
		const { values, io, out } = context;
		const root = await workspaceRoot(context);
		const port = values.port === undefined ? undefined : Number(values.port);
		if (port !== undefined && !(Number.isInteger(port) && port > 0 && port < 65536)) throw new UsageError("--port must be a whole number from 1 to 65535.");
		// Loaded here, so the other commands start without SQLite and the server.
		const { openBrowser, startDashboard } = await import("../server/index.js");
		const dashboard = await startDashboard({ root, port, log: out.error });
		for (const message of dashboard.warnings) out.step({ status: "warning", message });
		out.heading("The Instructor Dashboard is running.");
		out.line(`Open it here: ${out.code(dashboard.link)}`);
		out.line("The link is yours alone: anyone using this computer who has it can see your student data.");
		out.line("Press Ctrl+C to stop.");
		if (values.open && io.stdout.isTTY) openBrowser(dashboard.launchLink());
		await stopped(io.signal);
		await dashboard.close();
		out.line("The dashboard has stopped.");
		return 0;
	},
};

/**
 * Waits until the instructor stops the command.
 * @param {AbortSignal} [signal] stops it from a test
 * @returns {Promise<void>}
 */
const stopped = (signal) =>
	new Promise((resolve) => {
		const stop = () => resolve();
		for (const name of ["SIGINT", "SIGTERM"]) process.once(name, stop);
		signal?.addEventListener("abort", stop, { once: true });
	});

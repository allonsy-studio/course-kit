# Plugins

Features beyond core ship as plugins: the [student website](../../../plugins/website/README.md), grading and LMS support so far. A plugin is an npm package. The kit reads its `package.json` to list it, and runs its code only once the instructor turns it on in `course-kit.json`.

A plugin is code running on the instructor's computer. The kit cannot sandbox it, so install only plugins you trust. What the kit does is the same for every plugin: see [What every plugin gets, and what the kit checks](#what-every-plugin-gets-and-what-the-kit-checks).

## Turning plugins on

Install the package in the workspace, then list it in `course-kit.json`. A listed plugin is on. To turn it off, take it out of the list; its settings stay, so listing it again brings them back.

```json
{
	"plugins": ["@allons-y/course-kit-grading", "@allons-y/course-kit-canvas"]
}
```

The Settings page shows every plugin with one of these states:

| State | Meaning |
| --- | --- |
| `on` | Listed and loaded |
| `off` | Installed but not listed. Its code has not run. |
| `missing` | Listed but not installed |
| `incompatible` | Written for another plugin API version |
| `broken` | Listed, but its `package.json` or definition has a problem |

Each status has a `message`: one plain sentence for instructors that names the plugin by its title and says what to do, such as "Grading is too old for this course-kit. Update the plugin." When something is wrong, `details` holds the technical reason for whoever fixes it. Statuses also carry `publisher` (from the plugin's `package.json` `author`) and `source`: `npm`, `git`, `local` (a folder on this computer) or `unknown` (not in the workspace `package.json`).

One broken plugin never stops the others from loading.

Turning a plugin off keeps its settings. Until it is on again, `checkWorkspace` names them as that plugin's, such as "belongs to Grading, which is off", instead of calling them unknown.

## What every plugin gets, and what the kit checks

These rules hold for every plugin, whatever it adds.

- **Only what it needs.** A plugin reads data only through the [read-only data API](#what-a-plugin-can-read): frozen copies, with no file paths and no student names or emails. An [LMS plugin](#lms-plugins) gets LMS user IDs and scores, never names.
- **Nothing runs until it is on.** The kit reads an off plugin's `package.json` and nothing else.
- **Paths stay inside the package.** Every entry, page, folder and component glob must resolve inside the plugin's own folder.
- **Everything it hands back is checked.** A command returns at most a `message` and a list of `files`; anything else is dropped. Every file needs a plain file name with no folder, its data, a media type and upload instructions. Settings values are checked against the plugin's schema, and roster rows against the LMS contract.
- **Student data stays local.** Files a plugin reads or makes stay on the instructor's computer, and every export shows the FERPA warning.

## Writing a plugin

### `package.json`

The `courseKit` field says the package is a plugin. The kit reads it without running anything.

```json
{
	"name": "@allons-y/course-kit-grading",
	"version": "0.1.0",
	"type": "module",
	"peerDependencies": { "@allons-y/course-kit": "^1.0.0" },
	"courseKit": { "id": "grading", "apiVersion": 1, "title": "Grading", "entry": "./dist/plugin.js" }
}
```

| Field | What it is |
| --- | --- |
| `id` | Short, permanent name: lowercase letters, digits and hyphens. Setting keys, page routes, commands and database tables start with it, so two plugins never clash. Never change it after release. |
| `apiVersion` | The plugin API version it was written for. This kit provides `1` (`PLUGIN_API_VERSION`). |
| `title` | The name the instructor sees. |
| `entry` | The module to import, inside the package. |

Declare the core versions it works with in `peerDependencies`. A plugin cannot run without core.

### The definition

The entry module's default export says what the plugin adds. Every part is optional, and every path is relative to the package folder and must stay inside it.

```js
import { definePlugin } from "@allons-y/course-kit/plugin-api";

export default definePlugin({
	settings: {
		lateDays: { type: "integer", minimum: 0, default: 2, title: "Late days", description: "Days of grace before a penalty." },
	},
	schemas: { rubric: { type: "object", required: ["rows"], properties: { rows: { type: "array" } } } },
	migrations: "./migrations",
	committed: { grading_criterion: { columns: ["id", "max_points"], sql: "CREATE TABLE c.grading_criterion (id TEXT PRIMARY KEY, max_points INTEGER)" } },
	checks: [{ name: "score criterion", needs: ["grading_criterion"], severity: "error", sql: "SELECT … AS at, … AS message FROM …" }],
	commands: [{ name: "export", title: "Export grades", run: (context, args) => exportGrades(context, args) }],
	pages: [{ path: "queue", title: "Grading queue", entry: "./dist/pages/queue.js", nav: "Grading" }],
	components: ["./components/*.webc"],
	skills: "./skills",
});
```

| Part | What the kit does with it |
| --- | --- |
| `settings` | JSON Schema properties, each with `default`, `title` and `description`. They join the [settings cascade](workspace.md#settings-cascade) as `<id>.<key>`, such as `grading.lateDays`, so a college pack can set and lock them like core settings. The Settings page shows them under the plugin's title. |
| `schemas` | JSON Schemas for the plugin's own data files. A `$ref` to `/schemas/workspace/common.schema.json` reuses the kit's IDs, dates and other building blocks. |
| `migrations` | A folder of numbered SQL migrations for the plugin's tables in the private database. Name every table with the plugin ID first, such as `grading_score`. |
| `committed` | Tables for the course records those private tables link to. See [Tables and checks](#tables-and-checks). |
| `checks` | Links and files the private tables must keep. They run with the kit's own checks. See [Tables and checks](#tables-and-checks). |
| `commands` | Run from the dashboard or as `course-kit <id>:<name>`. `run` gets a [context](#what-a-plugin-can-read) and the arguments, and returns `{ message, files }` or nothing. |
| `pages` | Browser modules served on localhost at `/plugins/<id>/<path>`. They never go into a published site. `nav` lists the page under a side-menu group. See [Pages](#pages). |
| `components` | WebC component globs, for the student website. |
| `skills` | A folder of skills that read course data and never publish to students. |
| `lms` | An [LMS adapter](#lms-plugins). |

### Tables and checks

A plugin that keeps student data declares three things, and the kit passes them to the [private store](private-store.md#plugins):

- **`migrations`** create its private tables, such as `grading_score`.
- **`committed`** names the course records those tables link to. Each entry is a table in the in-memory `c` schema: `columns` in the order rows are filled, and the `sql` that creates `c.<name>` and any indexes on it. Start the name with the plugin ID, with hyphens as underscores: `peer-review` declares `peer_review_pair`.
- **`checks`** find rows that break a link. SQLite cannot enforce a link from `private.db` to a workspace file, so a check does.

There are two kinds of check. Both need a `name`, `sql`, and `needs`: the committed tables the query reads, from core or any plugin. A check is skipped until every table it needs is filled.

| Kind | The query returns | What the kit reports |
| --- | --- | --- |
| `link` (the default) | One row per problem: `at`, a pointer such as `/grading_score/s1`, and `message` | Each row, with the check's `severity`: `error` or `warning` |
| `file` | One row per student file: `at` and `path`, relative to the private data folder | An error for a path outside the folder, and a warning for a missing file |

```js
checks: [
	{
		name: "submission assignment",
		needs: ["grading_offering_assignment"],
		severity: "error",
		sql: `SELECT '/grading_submission/' || w.id AS at, 'is for assignment "' || w.assignment_id || '", which its offering does not have' AS message
			FROM grading_submission w JOIN enrollment e ON e.id = w.enrollment_id
			LEFT JOIN c.grading_offering_assignment oa ON oa.offering_id = e.offering_id AND oa.assignment_id = w.assignment_id
			WHERE oa.assignment_id IS NULL`,
	},
	{ kind: "file", name: "submission file", needs: [], sql: "SELECT '/grading_submission_file/' || submission_id AS at, path FROM grading_submission_file" },
],
```

Messages must name record IDs only, never a student's name, so the output is safe to paste into a bug report. The kit cannot check that for you.

The kit creates the committed tables in a scratch database when the plugin loads. A wrong name, faulty SQL or a column list that does not match makes that plugin `broken` and leaves the others alone. Checks cannot write to the database, and one that fails is reported as `could not run the check "grading:submission assignment"` while the rest still run.

### Pages

A page's `entry` is an ES module whose default export draws the page. The dashboard shows the page's `title` as the heading, then calls the function with an empty element below it.

```js
export default function mount(element) {
	element.textContent = "Nothing to grade.";
	return () => element.replaceChildren(); // optional: runs when the instructor leaves the page
}
```

- **Bundle what the page imports.** Only script, style, font, image and JSON files inside the plugin's own folder are served, never its `node_modules`. Relative imports work.
- **No inline scripts, `eval` or other sites.** The dashboard's content security policy blocks them.
- **`nav` names a side-menu group**, such as `Grading`. A page with the same name as one of the group's built-in entries takes its place. A new name makes a new group.
- **Pages cannot read course or student data yet.** That comes with the grading plugin.

### What a plugin can read

Plugins read course and college data through core, never by file path. A command's context holds:

| Member | What it gives |
| --- | --- |
| `plugin` | Its own ID, package name, title and version |
| `data` | The read-only data API below |
| `settings(scope)` | Its own setting values in force, by key without the `<id>.` prefix |
| `validate(name, data)` | Problems with data checked against one of its `schemas` |

`data` has `workspace()`, `institutions()`, `institution(id)`, `term(id)`, `courses()`, `course(id)`, `offerings({ courseId, status })`, `offering(id)`, `lms(offeringId)` and `settings(scope)` for the core settings. Every record is a frozen copy: changing one throws, and nothing in it names a file. A scope is `{ institutionId, courseId, offeringId }`, and the most specific one given wins.

An offering keeps a copy of the settings in force when it was created. It keeps the plugin's settings too when the plugin was on then; an offering made before the plugin was turned on reads the live values instead.

## LMS plugins

Each learning management system gets its own plugin, so anyone can write one for theirs. The plugin reads the roster from its LMS's files and writes grades and feedback back to them. Grading itself is the same for every LMS. A plugin can start with CSV files and send nothing over the network.

An institution lists its LMSs in `institutions.json`. The `platform` on each record, such as `canvas`, picks the plugin that handles offerings on that LMS. Only one enabled plugin can handle a platform.

```js
export default definePlugin({
	lms: {
		platform: "canvas",
		name: "Canvas",
		files: { roster: { label: "Gradebook CSV", steps: ["Open Grades.", "Choose Export, then Export Current Gradebook View."], accept: [".csv"] } },
		readRoster: (file) => parseRoster(file.data),
		writeGrades: (request) => ({ name: "grades.csv", mediaType: "text/csv", data: toCsv(request), instructions: ["In Grades, choose Import."] }),
		writeFeedback: (request) => request.feedback.map(toFeedbackFile),
	},
});
```

| Member | Contract |
| --- | --- |
| `files` | What to download from the LMS and where, as numbered steps the dashboard shows |
| `readRoster(file)` | Gets `{ name, data }` with the file's bytes. Returns one `{ lmsUserId, name }` per student, with `sortableName`, `email`, `sisId` and `section` when the file has them. Rows without an ID or name, repeated IDs and any other fields are dropped. |
| `writeGrades(request)` | Gets the offering's ID and section, the LMS, the assignments, the downloaded `template` file when there is one, and one `{ lmsUserId, assignmentId, score }` per grade. Returns one file: `{ name, data, mediaType, instructions }`. |
| `writeFeedback(request)` | The same, with `{ lmsUserId, assignmentId, text }` rows. Returns a list of files. |

Like every plugin, an LMS plugin gets only what it needs and has everything it returns checked; see [What every plugin gets, and what the kit checks](#what-every-plugin-gets-and-what-the-kit-checks).

## Hosting plugins from code

The dashboard server and the `course-kit` command use these. A plugin needs only `definePlugin`.

```js
import { loadWorkspace, checkWorkspace } from "@allons-y/course-kit/workspace";
import { openPrivateStore, privateFolder, privatePlugins } from "@allons-y/course-kit/private";
import { checkLmsPlugins, checkPluginSettings, collectContributions, loadPlugins, pluginCheckOptions, runCommand, savePluginEnabled } from "@allons-y/course-kit/plugin-api";

const workspace = await loadWorkspace(root);
const set = await loadPlugins(workspace);
const { plugins } = set;
const issues = [...checkWorkspace(workspace, pluginCheckOptions(set)), ...checkPluginSettings(workspace, plugins), ...checkLmsPlugins(workspace, plugins)];
const { pages, commands, lms } = collectContributions(plugins);
const store = openPrivateStore({ folder: privateFolder(workspace), plugins: privatePlugins(plugins) });
await runCommand(workspace, plugins, "grading:export", { offeringId });
const updated = await savePluginEnabled(workspace, "@allons-y/course-kit-canvas", true); // saves, then loads the plugins again
```

`checkLmsPlugins` warns when an offering's LMS has no `platform`, or no plugin for it is on. For LMS work, `lmsPluginFor(workspace, plugins, offeringId)` finds the plugin, and `readRoster`, `writeGrades` and `writeFeedback` call it and check what it returns.

## Keeping the interface stable

Plugins outlive kit releases, so the plugin API changes with care. Adding an optional part keeps `apiVersion` 1. Removing or changing a part raises `PLUGIN_API_VERSION`, and the kit then reports older plugins as `incompatible` with a message to update them.

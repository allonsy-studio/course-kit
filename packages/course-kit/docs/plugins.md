# Plugins

Features beyond running a course site ship as plugins on top of core: the student website, grading and LMS support so far. A plugin is an npm package. The kit reads its `package.json` to list it, and runs its code only once the instructor turns it on in `course-kit.json`.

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
| `commands` | Run from the dashboard or as `course-kit <id>:<name>`. `run` gets a [context](#what-a-plugin-can-read) and the arguments, and returns `{ message, files }` or nothing. |
| `pages` | Browser modules served on localhost at `/plugins/<id>/<path>`. They never go into a published site. `nav` lists the page under a side-menu group. |
| `components` | WebC component globs, for the student website. |
| `skills` | A folder of skills that read course data and never publish to students. |
| `lms` | An [LMS adapter](#lms-plugins). |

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
import { checkLmsPlugins, checkPluginSettings, collectContributions, loadPlugins, pluginCheckOptions, runCommand, savePluginEnabled } from "@allons-y/course-kit/plugin-api";

const workspace = await loadWorkspace(root);
const set = await loadPlugins(workspace);
const { plugins } = set;
const issues = [...checkWorkspace(workspace, pluginCheckOptions(set)), ...checkPluginSettings(workspace, plugins), ...checkLmsPlugins(workspace, plugins)];
const { pages, commands, migrations, lms } = collectContributions(plugins);
await runCommand(workspace, plugins, "grading:export", { offeringId });
const updated = await savePluginEnabled(workspace, "@allons-y/course-kit-canvas", true); // saves, then loads the plugins again
```

`checkLmsPlugins` warns when an offering's LMS has no `platform`, or no plugin for it is on. For LMS work, `lmsPluginFor(workspace, plugins, offeringId)` finds the plugin, and `readRoster`, `writeGrades` and `writeFeedback` call it and check what it returns.

## Keeping the interface stable

Plugins outlive kit releases, so the plugin API changes with care. Adding an optional part keeps `apiVersion` 1. Removing or changing a part raises `PLUGIN_API_VERSION`, and the kit then reports older plugins as `incompatible` with a message to update them.

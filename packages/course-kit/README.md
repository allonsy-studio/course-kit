# @allons-y/course-kit

The core of course-kit: your courses, offerings, lesson data and student records, kept in plain files on your own computer. The Instructor Dashboard ships in this package, and everything else is a plugin you turn on.

The student website is one of those plugins. To build one, install [`@allons-y/course-kit-website`](../../plugins/website/README.md) too.

**Status:** `0.x` is on [npm](https://www.npmjs.com/package/@allons-y/course-kit) and in use, with the website still inside it. `1.0.0`, a breaking release that adds the Instructor Dashboard and moves the student site, grading and LMS support into plugins, is in development on the `release/1.x` branch. It publishes when that branch merges into `main`, with a [migration guide](docs/migrating/1.0.0.md).

## Start here

You need [Node.js](https://nodejs.org) 24 or newer, and a terminal.

1. Run `yarn create @allons-y/course-kit my-courses`. It makes a workspace folder for every course you teach.
2. In that folder, run `yarn course-kit add "Web Design" --code "CS 210"` to add a course, and `yarn course-kit start` to open the Instructor Dashboard.
3. To give the course a student website, follow [Add a student website](docs/commands.md#add-a-student-website).

## Guides

| I want to… | Read |
|---|---|
| Make a workspace, add courses, push them or fetch them on a new computer | [Workspace commands](docs/commands.md) |
| Understand the workspace, institution, course and offering files | [Workspace files](docs/workspace.md) |
| Know what goes in each data file | [Data files](docs/data-files.md) |
| Know how the dashboard runs, and what keeps it private | [Dashboard server](docs/dashboard.md) |
| Store student data, check it against the workspace and back it up | [Private store](docs/private-store.md) |
| Turn plugins on, or write one | [Plugins](docs/plugins.md) |
| Build, design or publish a student website | [The website plugin](../../plugins/website/README.md) |
| Make a test, its key and a practice worksheet | [Test generator skill](skills/test-generator/SKILL.md) |
| Record each class in a taught log and draft a class summary | [Taught log skill](skills/taught-log/SKILL.md) and the [teaching config](skills/teaching-config.md) |
| Get a spoken brief on tomorrow's class | [Class brief skill](skills/class-brief/SKILL.md) |
| Move from `0.x` | [Migrating to 1.0.0](docs/migrating/1.0.0.md) |
| Pin a version, or cut a release | [Releasing](docs/releasing.md) |

## For people working on the kit

[`AGENTS.md`](../../AGENTS.md) has every command and the branch rules.

| Path | What |
|---|---|
| `bin/`, `lib/cli/`, `lib/commands/` | The `course-kit` command. |
| `lib/data/` | Reads a course's data files: the term, the schedule and each lesson. The dashboard and the website share it. |
| `lib/server/` | The dashboard server. The built dashboard goes in `dashboard/`, which is not committed. |
| `lib/workspace/`, `lib/private/`, `lib/plugin-api/` | The workspace files, the private store and the plugin API. |
| `schemas/` | JSON Schemas for the data and workspace files, for editor help and checks. |
| `skills/` | Skills for an AI assistant. |
| `starters/` | The files a new workspace and course start with. |

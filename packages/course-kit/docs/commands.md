# Workspace commands

A workspace holds every course you teach (see [Workspace files](workspace.md)). These commands set one up and keep its course list in step with the course folders and their repos. Run them from the workspace folder. If you made the workspace with npm, type `npx` in place of `yarn`.

| Command | What it does |
| --- | --- |
| `yarn create @allons-y/course-kit [folder]` | Make a new workspace |
| `yarn course-kit add [title]` | Add a course, or bring in one that has a repo |
| `yarn course-kit repo <course> [address]` | Give a course its own private repo and push it |
| `yarn course-kit fetch` | Fetch every course in the list, such as on a new computer |
| `yarn course-kit check` | Check the workspace files for problems |
| `yarn course-kit start` | Open the Instructor Dashboard in your browser |
| `yarn course-kit init` | Set up a workspace in the current folder (the create command runs this) |

Every command takes `--help`. Without a terminal, such as in a script, a missing answer is an error instead of a question. Exit codes: `0` worked, `1` failed, `2` the command was mistyped.

## Make a workspace

```sh
yarn create @allons-y/course-kit my-courses
```

`npm create`, `pnpm create` and `bun create` work too. This needs Node 24 or later. It makes the folder, installs `@allons-y/course-kit` pinned to an exact version, then writes `course-kit.json` with a new workspace ID, `settings.json`, `institutions.json`, a `.gitignore` and a README, and starts a git repository.

- It never uses a folder that already has files in it.
- If anything fails, it removes what it made.
- It warns when the folder is inside Dropbox, OneDrive, Google Drive, iCloud Drive or Box. Syncing can damage course-kit's files, and no check finds every sync service.

| Option | Default |
| --- | --- |
| `--kit <version>` | `latest`. Also takes a tag or a `.tgz` file from `yarn pack`, to try a build before it is published |
| `--pm <name>` | The package manager that ran the command |
| `--name <name>` | The folder name |
| `--no-git` | Start a git repository |

## Add a course

```sh
yarn course-kit add "Web Design" --code "CS 210"
yarn course-kit add --repo git@github.com:you/instructor-cs-210.git
```

A new course gets a folder named by its permanent ID, such as `cs-210-k4m9qz`, with `course.json`, a README, a `.gitignore` that keeps student data and keys out, and its own git repository with a first commit. Nothing is pushed.

With `--repo`, the course is cloned instead. If the repo has a `course.json`, its ID is kept; if not, the kit writes one from `--code` and the title, and commits it locally.

Either way the course joins the course list in `course-kit.json`, and the workspace's `.gitignore` lists its folder, so the workspace repo never tracks a course's contents. The kit commits those two workspace files.

| Option | |
| --- | --- |
| `--code <code>` | Catalog code, such as `CS 210`. The ID is made from it, or from the title |
| `--institution <id>` | An institution from `institutions.json` |
| `--folder <name>` | Folder name instead of the ID |
| `--no-git` | Don't start a git repository |

## Add a student website

A new course has no website, because the site is an optional plugin. To add one, run these from the workspace folder, with your course's folder name:

```sh
yarn add @allons-y/course-kit-website
yarn course-kit-website cs-210-k4m9qz
```

1. The first command adds the plugin to the workspace.
2. The second copies the sample pages and data files into the course, writes its `package.json`, and turns the plugin on in `course-kit.json`. It carries over the course's code and title, and never writes over a file.
3. In the course folder, run `yarn install`, then `yarn start`.

The website is built from the course's own folder, so a course cloned by itself, without the workspace, builds the same site. Nothing is published until you upload it. See [Getting started](../../../plugins/website/docs/getting-started.md).

When `course-kit add --repo` or `course-kit fetch` brings in a course that already has a website, use the same first command if the plugin isn't installed yet. `add` turns the plugin on for you, and tells you when the course's site is from before 1.0.0 and needs the [migration guide](migrating/1.0.0.md).

## Give a course its own repo

Make an empty private repository first, such as `instructor-cs-210` on GitHub. Then:

```sh
yarn course-kit repo cs-210-k4m9qz git@github.com:you/instructor-cs-210.git
```

The course can be named by ID or folder. Before anything is pushed, the kit:

1. Looks for files that must stay on your computer: database files (by name and by content), `.env` key files, `settings.local.json`, backups, grading bundles and anything in a private data folder. It checks every file the push would send, including earlier commits. If it finds any, nothing is pushed.
2. Checks that the GitHub repository is private. A public repository is visible without signing in, so no token is needed; with `GH_TOKEN` or `GITHUB_TOKEN` set, it also confirms a private one. For other hosts it can't check, so it asks you to confirm, or takes `--yes`.
3. Commits any unsaved changes.

Then it adds the repo as `origin`, pushes, and records the address in `course-kit.json`. If the push fails, the course's git settings and the course list are left as they were.

Git uses your saved sign-in (a credential helper or SSH key). Course-kit never asks for or stores a password.

## Fetch every course

```sh
yarn course-kit fetch
```

On a new computer, fetch the workspace repo first, then run this in it. It clones every course in the list that isn't there yet, four at a time (`--jobs` changes that). It never touches a folder that exists, and lists each course it couldn't fetch with the reason, such as a course that was never given a repo. A failed clone leaves nothing behind, so running it again is safe.

## Open the dashboard

```sh
yarn course-kit start
```

`yarn start` does the same. Your browser opens the Instructor Dashboard, and the terminal shows a link to it. It runs until you press Ctrl+C.

- The dashboard runs on this computer only. The link signs you in, so don't share it: whoever uses it on this computer can see your student data.
- The link changes each time you start. A tab left open from before says so; open the new link, then carry on in that tab.
- It warns when your workspace or private data folder is in a folder that syncs.

| Option | Default |
| --- | --- |
| `--port <n>` | The first free one from 4310 |
| `--no-open` | Open the browser |

[Dashboard server](dashboard.md) says how it keeps other people and websites out.

## From code

The Instructor Dashboard runs the same commands. Each takes an `onStep` callback for a progress list and throws an error with a message written for the instructor.

```js
import { addCourse, fetchCourses, giveRepo, initWorkspace } from "@allons-y/course-kit/commands";

const { id } = await addCourse({ root, title: "Web Design", code: "CS 210", onStep: console.log });
await giveRepo({ root, course: id, remote: "git@github.com:you/instructor-cs-210.git" });
```

Run one command at a time per workspace: the course list is one file.

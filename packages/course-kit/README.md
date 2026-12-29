# @allons-y/course-kit

Build a course website from a few data files and some pages. You write the course (its description, schedule, policies, slides and practice sheets); the kit supplies the design, the layout, the interactive parts and the build.

You get:

- a home page with the course summary, instructor, syllabus, grading and policies
- a schedule, with today's class marked
- slide decks you present from, with speaker notes and a printable notes sheet
- practice worksheets that students check themselves
- a lesson plan for every class meeting, visible only to you
- light and dark themes, a print stylesheet and a syllabus PDF

**Status:** `0.11.x` is on [npm](https://www.npmjs.com/package/@allons-y/course-kit) and in use. `1.0.0`, a breaking release that adds the Instructor Dashboard and moves the student site, grading and LMS support into plugins, is in development on the `release/1.x` branch. It publishes when that branch merges into `main`, with a [migration guide](docs/migrating/).

## Start here

You need [Node.js](https://nodejs.org) 24 or newer, and a terminal.

1. Copy the [`examples/starter`](examples/starter) folder to a new folder for your course.
2. In that folder, add a `package.json`:

   ```json
   {
   	"name": "my-course",
   	"private": true,
   	"type": "module",
   	"scripts": {
   		"start": "eleventy --serve",
   		"build": "eleventy"
   	},
   	"dependencies": {
   		"@11ty/eleventy": "^3.1.0",
   		"@allons-y/course-kit": "0.11.4"
   	}
   }
   ```

3. Run `npm install`, then `npm start`. Open the address it prints. You are looking at the sample course.
4. Edit the files in `_data/` and `content/`, and the page updates as you save.

[Getting started](docs/getting-started.md) walks through every file in the starter and what to change first.

## Guides

| I want to… | Read |
|---|---|
| Set up my first course | [Getting started](docs/getting-started.md) |
| Know what goes in each data file | [Data files](docs/data-files.md) |
| Understand the workspace, institution, course and offering files | [Workspace files](docs/workspace.md) |
| Make a workspace, add courses, push them or fetch them on a new computer | [Workspace commands](docs/commands.md) |
| Know how the dashboard runs, and what keeps it private | [Dashboard server](docs/dashboard.md) |
| Store student data, check it against the workspace and back it up | [Private store](docs/private-store.md) |
| Turn plugins on, or write one | [Plugins](docs/plugins.md) |
| Write pages, slides and practice sheets | [Writing content](docs/writing-content.md) |
| Change the name, time zone, or what the build does | [Configuration](docs/configuration.md) |
| Change the wording students read | [Copy keys](docs/copy.md) |
| Make the site look like my college | [Design](docs/design.md), [color tokens](docs/tokens.md) and the [theme panel](docs/theme-panel.md) |
| Look up a component | [Component reference](docs/components-reference.md) |
| See every component rendered | [Component preview](docs/preview.md) (`yarn preview`) |
| Make a test, its key and a practice worksheet | [Test generator skill](skills/test-generator/SKILL.md) |
| Record each class in a taught log and draft a class summary | [Taught log skill](skills/taught-log/SKILL.md) and the [teaching config](skills/teaching-config.md) |
| Get a spoken brief on tomorrow's class | [Class brief skill](skills/class-brief/SKILL.md) |
| Make a component accessible, and know what is checked | [Accessibility](docs/accessibility.md) |
| See what is decided but not done | [Backlog](docs/backlog.md) |
| Fix an error message | [Troubleshooting](docs/troubleshooting.md) |
| Pin a version, or cut a release | [Releasing](docs/releasing.md) |
| Keep the course template in sync | [Releasing](docs/releasing.md#keeping-the-template-current), [`AGENTS.md`](../../AGENTS.md) |

## Words used here

- **Data file**: a `.json` file in `_data/` that describes your course. The kit reads them; you rarely write code.
- **Component**: a custom tag, such as `<schedule-weeks>`, that you drop into a page. Components only work in `.webc` pages, not in Markdown.
- **Layout**: the frame around a page (header, footer, styles). Set it with `layout:` at the top of a page.
- **Deck**: a slide presentation, written in Markdown.
- **Instructor build and student build**: the instructor build includes lesson plans and speaker notes; the student build leaves them out. See [Configuration](docs/configuration.md#instructor-and-student-builds).

## For people working on the kit

```sh
yarn install
yarn test      # unit tests, plus a real build of examples/starter
yarn lint      # opx lint: JavaScript, JSON and Markdown (yarn format fixes what it can)
yarn docs      # rewrite docs/components-reference.md from the component headers
yarn schema    # rewrite the theme schema and docs/tokens.md from lib/theme.js
yarn preview   # the landing site and every component rendered, at http://localhost:8080
```

How the code is organized, and the quirks it works around, is in [`docs/components.md`](docs/components.md) and [`docs/internals.md`](docs/internals.md). [`docs/testing.md`](docs/testing.md) says how to check a change against a real course. [`docs/releasing.md`](docs/releasing.md) says how a change becomes a release, and how a course should depend on the kit.

| Path | What |
|---|---|
| `lib/` | The build configuration (`plugin.js`), data, filters, the markdown dialect, the worksheet parser, bundling, the PDF and slide-fit hooks. |
| `components/` | The tags you use in pages, in `ui/`, `site/` and `practice/`. |
| `layouts/` | The page frames. Not replaceable one at a time. |
| `glue/` | Pages the kit makes for you: lesson plans, the lesson index, speaker notes. A page of yours at the same path replaces one. |
| `assets/` | Styles, scripts and fonts, published at `/styles`, `/js` and `/fonts`. A file of yours with the same name replaces one. |
| `schemas/` | JSON Schemas for the data files, for editor help and checks. |
| `examples/starter/` | The sample course. A test builds it. |

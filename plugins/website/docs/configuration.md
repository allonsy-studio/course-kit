# Configuration

Everything you can change about how the kit builds your site: the options in `eleventy.config.js`, the environment variables, and how to replace a piece of the kit with your own.

## `eleventy.config.js`

Your course has one config file, and it can be this short:

```js
import courseKit from "@allons-y/course-kit-website";

export default async function (config) {
	courseKit(config, {
		root: import.meta.dirname,
		institution: { name: "Example College", timezone: "America/New_York" },
	});
}
```

Call `courseKit(...)` as shown. Do not pass it to `config.addPlugin(...)`: Eleventy does not let a plugin choose the folders, and the kit does.

A misspelled option stops the build and names the one you meant, so a typo is never silently ignored.

### Options

Every option is optional.

| Option | Default | What it does |
|---|---|---|
| `institution.name` | none | The college's name, shown in the header, the footer and the page metadata. |
| `institution.timezone` | `UTC` | The time zone "today" is judged in, such as `America/New_York`. Set it: without it the schedule marks UTC's day, which is the wrong day for a campus in the evening, and every build logs a `[course-kit]` warning. The build never reads the computer's own zone, so a CI build and a laptop agree. |
| `institution.lms` | none | The name of your learning management system, such as `Canvas` or `Moodle`. When set, the syllabus and schedule say students need it and that assignments are posted there. Without it those sentences are left out, and lesson plans say "your LMS". |
| `institution.sourceUrl` | none | A web address, such as your course's repository. When set, every page's footer links to it with the words "Open source" (change them with the `nav.openSource` copy key). Without it the footer has no such link. |
| `site` | derived from your course | `{ description, keywords, language }` for the page metadata. |
| `lessons` | built in | `{ segments, defaultDays }`: how a class meeting's time is divided in the lesson plan, and the meeting days used when `schedule.json` names none. |
| `pdf` | on in production builds | `false` skips the syllabus PDF. Without it, a production build needs the `puppeteer` package installed. |
| `demos.runtime` | `none` | How runnable demos are served: `codepen` or `pyscript`. `pyscript` needs `@pyscript/core` and `pyodide` installed in your course. |
| `slides.decks` | `content/slides` | Where your slide decks are, under `root`, if not the default. |
| `worksheets.checkMode` | `end` | How students check a practice worksheet: `end` shows only See results at the end; `question` also puts a Check answer button on every gradable question. A worksheet's own `checkMode` front matter wins. |
| `clientCopy` | none | More copy namespaces for the page's `#copy-data` block, for a course script that reads them. The kit carries only the namespaces its own scripts read. See [Copy keys](copy.md#what-a-page-carries). |
| `copy` | none | A course's own copy namespaces, for components only it has. See [Course-only copy](#course-only-copy). |
| `dateFormats` | English, long and short forms | `{ locale, full, short }`: the language dates are written in (`locale`, a tag such as `fr-CA`) and the long and short forms (`full`, `short`), each as [`Intl.DateTimeFormat` options](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat/DateTimeFormat#options). See [Date formats](#date-formats). |
| `components` | none | Extra component file patterns, beyond your `_includes` folder. |
| `theme` | `{}` | Color overrides, in the shape of `_data/theme.json`, which wins over them. See [color tokens](tokens.md). |
| `root` | required | Your course folder, as an absolute path: `import.meta.dirname` in `eleventy.config.js`. Every other folder, `.env` and `package.json` are found from it, so the build gives the same site whichever folder you run it from. |
| `inputDir`, `outputDir`, `dataDir` | `content`, `public`, `_data` | Where your pages, the built site and your data files live, under `root`. Your components go in `_includes`, beside the pages folder. |
| `prism` | Coldark light and dark | Which code-highlighting theme and plugins to publish. |

## Building

| Command | What it does |
|---|---|
| `npx eleventy --serve` | Builds the site and serves it, rebuilding as you save. |
| `npx eleventy` | Builds the site into `public/`. |
| `ELEVENTY_ENV=production npx eleventy` | The build you publish: smaller files, the student audience, and the syllabus PDF. |

Set an environment variable by putting it before the command, or in a `.env` file in your course folder (`root`).

| Variable | Effect |
|---|---|
| `ELEVENTY_ENV` | `production` makes the publishing build. Anything else is a development build. |
| `AUDIENCE` | `student` or `instructor`. See below. |
| `BUILD_PDF` | `1` writes the syllabus PDF in a development build too. |
| `CHECK_FIT` | `1` warns about slides whose content overflows the slide; `strict` fails the build. Needs `puppeteer`. |
| `URL`, `CONTEXT` | Set by Netlify; the site's public address comes from them. |
| `GITHUB_REPOSITORY` | Set by GitHub Actions; the GitHub Pages address comes from it. |

### Instructor and student builds

The kit builds your site in two flavors from the same files.

- The **instructor** build is the default while you work. It includes lesson plans, speaker notes and anything marked `instructorOnly: true` or `draft: true`.
- The **student** build is the default for `ELEVENTY_ENV=production`. It leaves those out, so what you publish never exposes them.

Force one with `AUDIENCE=student` or `AUDIENCE=instructor`. To keep a page out of the student build, put `instructorOnly: true` at the top of it. To keep a page out until it is ready, use `draft: true`.

## Replacing a piece of the kit

Your files win over the kit's, by name. You replace a whole file; there is no partial override.

| To change | Put your copy in | Notes |
|---|---|---|
| A component | `_includes/<name>.webc` | Copy the kit's file from `components/` and edit it. |
| A style, script or font | `content/styles/`, `content/scripts/` or `content/fonts/`, with the same file name | For colors, use `theme.json` instead; you rarely need to replace a stylesheet. |
| A generated page (`lesson-day`, `deck-notes`, `lesson-plans`) | `content/lessons/<name>.webc` | Your page is used instead of the kit's. |
| The 404 page | `content/utilities/404.webc` | Your page is used instead of the kit's. The kit's page lists the site menu's pages and sits on a topographic background, `topography.svg`; put your own at `content/assets/images/topography.svg` to change it. |
| A layout | not possible | Layouts are not replaceable one at a time. If you need a different frame, ask for an option. |
| A data global | `_data/<name>.js` or `.json` | See below. |

### Data the kit provides

The kit builds these from your data files and gives them to every page and component: `term`, `lessons`, `site`, `glossary`, `audience`, `pdf` and `fontFaces`. Writing a file with the same name in `_data/` replaces it. If you replace `term`, replace `lessons` too, since `lessons` is built from `term`.

- `term` is your term's label and calendar, from `course.json` and `dates.json`.
- `lessons` is one entry per class meeting. Project milestones land on the last meeting on or before their date.
- `glossary` is every `vocab` and `api` slide in your decks as one term, tagged by test, reading and meeting. A `::: tags` block on a slide overrides the tags. It is empty if you have no slides.
- `site.timezone` is `institution.timezone` (`UTC` when unset); every layout carries it on `<html data-timezone>`, and every script that compares dates reads it there.
- `copy` is every student-facing string; see below.

### Changing the wording

The kit's English lives in `lib/copy.js` (`COPY_DEFAULTS`, one namespace per component or script). To say something differently, add `_data/strings.json` with the same shape; it is partial:

```json
{ "schedule": { "dueKindReading": "Homework" } }
```

A key that is not a copy key stops the build with `strings.json: "schedule.nope" is not a copy key`, and a value must be a string (`code.languages` is a map of language names to labels). A key with `_one` and `_other` variants is picked by a count. Scripts read the same table from the `#copy-data` block each page carries. A worksheet overrides only its own `worksheet` keys, with `copy:` in its front matter. [Copy keys](copy.md) lists every key and its default.

#### Course-only copy

A course with components the kit does not have gives their wording its own namespaces, passed as the `copy` option: `courseKit(config, { copy: { phpLab: { run: "Run", reset: "Reset" } } })`. They sit beside the shared ones (`$data.copy.phpLab.run`, and `COPY.phpLab` in scripts), and `_data/strings.json` can override them like any other. A name the kit already uses is refused, so a course can never change what a kit component reads.

## Date formats

Every date the kit writes comes from two named formats and a language, set with the `dateFormats` option. A date is an ISO string (`2026-10-23`) in your data files; the formats only change how it reads.

| Format | Default | Used for |
|---|---|---|
| `full` | `Friday, October 23, 2026` | Prose and places with room: the syllabus, the key dates on the schedule page, the meeting dates. The `fullDate` filter. |
| `short` | `Fri, Oct 23` | A narrow table column or a chip: due labels, and the rubric's Due column. The `compactDate` filter. The year is left out, because a term sits inside one. |

```js
courseKit(config, {
	dateFormats: {
		locale: "fr-CA", // the language of every date the kit writes
		short: { month: "numeric", day: "numeric" }, // "10-23" in place of "ven. 23 oct."
	},
});
```

A format you leave out keeps its default. A bad locale or format stops the build with a message naming the option. In a template, `{{ due | compactDate }}` and `{{ due | fullDate }}` read the same settings, and `dateIn(date, "short")` picks by a name.

Two places choose a form on their own tag, for a course that wants the other one: `<table-rubric @date-style="full">` writes the rubric's Due column long (it is short by default, because the column is narrow), and `<schedule-overview @date-style="short">` writes the project and exam key dates short (they are long by default, because each has a line to itself).

## Minifying inline code

The kit does not minify. A page carries its component styles and scripts inline, in readable form, and the course decides whether that is worth shrinking. `ELEVENTY_ENV=production` already minifies the HTML (whitespace and comments) through dashly's `htmlmin`; it leaves inline JavaScript and CSS alone.

To shrink them, register the kit's `minifyInline` transform in the course's `eleventy.config.js`. It runs esbuild over each inline `<script>` and `<style>`, and by default only when `ELEVENTY_ENV` is `production`:

```js
import courseKit, { minifyInline } from "@allons-y/course-kit-website";

export default function (config) {
	config.addPlugin(courseKit, { root: import.meta.dirname, institution: { name: "Example College", timezone: "America/New_York" } });
	config.addTransform("minify-inline", minifyInline()); // after the plugin, so it sees the final page
}
```

Pass `{ production: false }` to run it in every build. It is safe for what the kit emits, and the audit proves it: names inside a script are shortened but no property or string is ever renamed (a copy key or a `data-*` selector looked up by name survives); a script with no `src` and a JSON, `py-editor` or other non-JavaScript type, a `<pre>`, and every attribute are left as they are; a script that cannot be parsed fails the build and names the page. The kit's bundled component scripts share one module scope, so each wraps its code in a function; keep that in any script you add to a component. The component preview is built minified for `yarn docs:test` (set `MINIFY=0` to turn it off), so a change that a minifier breaks fails the audit.

It is a separate export, not an option of `courseKit`, because the transform's place in the order matters (it should run after the HTML minifier's registration or before it, by the course's choice) and a course that wants a different minifier registers its own and loses nothing. This is a close call; a `minify` option would be one line shorter for a course that wants the default.

## For developers

The package's other exports:

```js
import { componentFiles, assetPath, registerAssets, registerGlue } from "@allons-y/course-kit-website";
```

- `componentFiles(localDir)`: the list for the WebC plugin's `components` option. A component you define wins by file name, because WebC throws on a duplicate name.
- `assetPath(rel, inputDir)`: a path to an asset, your copy first, then the kit's.
- `registerAssets(config, { inputDir, exclude })`: publish the kit's styles and scripts as virtual templates and its fonts and images as passthrough copies, skipping anything you have your own copy of.
- `registerGlue(config, { inputDir, pages })`: register generated pages as virtual templates, skipping any page you define. Pages that must stay out of the student build carry `instructorOnly: true`, because path-based ignores do not apply to virtual templates.

Subpath exports, for the code in your own data files: `/filters` (date and schedule filters), `/theme` (the token table and renderer), `/markdown` (the markdown instance, `deckNotes`, `SLIDE_LINE_BUDGET`), `/worksheets` (`parseWorksheet`, `prepareWorksheet`, `worksheetData`), `/postcss` (the PostCSS configuration) and `/data` (the factories behind the globals: `resolveTerm`, `buildLessons`, `buildGlossary`, `projectMilestones`, `resolveSite`, `resolveAudience`, `resolvePdf`, `readCourseData`).

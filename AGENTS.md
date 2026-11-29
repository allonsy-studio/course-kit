# Course kit

`@allons-y/course-kit` is the shared layouts, components, styles and build helpers for Eleventy course sites. Guides are in [`docs/`](docs). Start with [`README.md`](README.md) and [`docs/internals.md`](docs/internals.md).

## Commands

| Command | What it does |
| --- | --- |
| `yarn install` | Install (Yarn 4, never npm) |
| `yarn test` | Unit tests, plus a real build of `examples/starter` |
| `yarn lint` / `yarn format` | Check, or fix, JS, JSON and Markdown |
| `yarn docs` / `yarn schema` | Regenerate the component reference, copy docs, theme schema and tokens |
| `yarn changeset` | Write a changeset (see [`docs/releasing.md`](docs/releasing.md)) |

## Changes that reach courses

- A change to `lib/`, `layouts/`, `components/`, `assets/`, `glue/`, `schemas/` or `examples/starter/` needs a changeset. While `0.x`, a breaking change is a minor bump and anything else is a patch.
- A breaking change ends its changeset with a `migration:` line, and gets `docs/migrating/<version>.md` when one line is not enough.
- Run `yarn docs` and `yarn schema` after changing component headers, copy keys or tokens, and commit the output.

## Keep `allonsy-studio/template-course` in sync

[`allonsy-studio/template-course`](https://github.com/allonsy-studio/template-course) is the GitHub template for new course repos. It mirrors `examples/starter` and adds tooling, a sample worksheet, an exact kit pin in `package.json` and a README with annotated screenshots. It is not generated, so nothing updates it for you. The `cs180` and `cs230` repos are separate and are not built from it.

Open a pull request on `template-course` (on a branch, never `main`) in the same piece of work when a kit change does any of these:

| Trigger | What to change in the template |
| --- | --- |
| `examples/starter` changes (files, data, pages, config) | Make the same edit in the template's `_data/`, `content/` and `eleventy.config.js`. Keep its course-specific content. |
| A breaking change to a copy key, string, component, prop, data key or token the starter uses | Update the template's data and pages, and `COURSE_DETAILS.md` or `AGENTS.md` if they name it. |
| A new required file, data key, config option, Node version or script | Add it to the template and its README setup steps. Check the build, release and preview workflows still skip themselves there. |
| A design change that alters the home or schedule page | Retake `docs/images/home-page.png` and `schedule-page.png` and check the labels in the README still point at the right sections. |
| Worksheet syntax or the worksheet parser changes | Update the sample worksheet and `docs/worksheets.md`. |
| A release that the template should take | Bump the exact `@allons-y/course-kit` pin in `package.json`, run `yarn install`, update the version in the README links, and run `yarn lint` and `yarn build`. Take a minor in `0.x` only after its migration guide is applied. |

Do not push back:

- A fix, doc or test change that does not touch the starter, the design or the pinned version.
- Course-specific content, or an override that only `cs180` or `cs230` needs.
- Anything in `docs/backlog.md`, or a page-level feature that is not in the kit yet.

If a change needs no template update, say so in the pull request description. If the template pull request cannot be made in the same piece of work, say what is left in the kit pull request.

Several page-level features from the `cs180` final-exam worksheet are candidates to move into the kit (an `?embed` view for LMS download, a Hide results toggle, question list placement, hover term delays, a compact Results panel, keyboard-accessible code boxes). When one lands here, treat it as a worksheet syntax or design change in the table above.

## Conventions

- **Code comments** are short JSDoc. Explanations belong in the pull request or the docs.
- **Commits and pull requests**: keep the description to a plain summary of the change. Squash the branch before review.
- **Never commit** answer keys, verify logs or student work.

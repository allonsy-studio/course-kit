# Course kit

Read the [Allons-y Studio shared conventions](https://github.com/allonsy-studio/.github/blob/main/AGENTS.md) first. This file covers only what is specific to this repository.

Course-kit is a Yarn monorepo. `@allons-y/course-kit` (in `packages/course-kit`) is core: course data, workspaces, the private store and the plugin API. `@allons-y/course-kit-website` (in `plugins/website`) is the student website: the layouts, components, styles and Eleventy build. The 1.x rebuild adds an Instructor Dashboard to core, and grading and LMS plugins. Start with [core's `README.md`](packages/course-kit/README.md), or for the site, [the plugin's](plugins/website/README.md) and its [`docs/internals.md`](plugins/website/docs/internals.md).

## Stack

| Tool | Version | Where |
| --- | --- | --- |
| Node | 26 for development, 24 and 26 in CI | `.nvmrc`, `engines.node` `>=24` |
| Yarn | 4.18.1, `node-modules` linker | `packageManager`, `.yarnrc.yml`, `.yarn/releases/` |
| Modules | ESM only, `.js` files | `"type": "module"` |
| Lint and format | `opx lint` with the `opx-lint-*` presets, SPDX headers | `eslint.config.js`, `.prettierrc`, `.license-header.js` |
| Tests | Vitest: Node environment for the kit, jsdom with Testing Library and axe-core for the dashboard | `{packages,plugins}/*/test/`, root `vitest.config.ts` (projects), `{packages,plugins}/*/vite*.config.*` |
| Coverage | `@vitest/coverage-v8` across every project, Cobertura, 50% floor | root `vitest.config.ts` `coverage` |
| Browser tests | Cypress and cypress-axe | `plugins/website/landing/cypress/` |
| TypeScript | 5, strict, `NodeNext`, for new packages | `tsconfig.base.json`, `tsconfig.test.json` (`yarn typecheck`) |
| Dashboard | React 19, Vite, React Router, TanStack Query | `packages/dashboard` |
| Releases | `opx release` (Changesets), published from `main` only | `.changeset/`, `.github/workflows/release.yml` |

## Commands

Run every command from the repository root.

| Command | What it does |
| --- | --- |
| `yarn install` | Install (Yarn 4, never npm) |
| `yarn build` / `yarn typecheck` | Build the dashboard into `packages/course-kit/dashboard` (not committed; packing core builds it); type-check its source and tests |
| `yarn dashboard` | Run the dashboard on a Vite dev server with sample data |
| `yarn test` | Every Vitest project; the website's include a real build of `examples/starter` |
| `yarn vitest run --project <name>` | One workspace, such as `--project @allons-y/course-kit`; `yarn vitest` watches every project |
| `yarn coverage` | `yarn test` with v8 coverage, writing `coverage/cobertura-coverage.xml` |
| `yarn lint` / `yarn format` | Check, or fix, JS, JSON and Markdown, including license headers |
| `yarn docs` / `yarn schema` | Regenerate the component reference, copy docs, theme schema and tokens |
| `yarn pages:build` | Build the landing site and component preview into `plugins/website/landing/_site` |
| `yarn docs:test` | Build the audit site and run the Cypress browser tests |
| `yarn changeset` | Write a changeset (see [`releasing.md`](packages/course-kit/docs/releasing.md)) |

## Layout

| Path | What |
| --- | --- |
| `packages/course-kit/` | `@allons-y/course-kit`: `bin/` (the `course-kit` command), `lib/` (`lib/commands/` for the workspace commands, `lib/cli/` for their command line, `lib/server/` for the dashboard server), `lib/data/`, `starters/`, `schemas/` and `skills/`, plus its tests and docs. No Eleventy here: anything that builds pages goes in the website plugin |
| `packages/dashboard/` | `@allons-y/course-kit-dashboard` (private): the Instructor Dashboard. It builds into core, so the React toolchain never reaches a course. See its [`README.md`](packages/dashboard/README.md) |
| `packages/create-course-kit/` | `@allons-y/create-course-kit`: the `npm create @allons-y/course-kit` setup command, TypeScript built to `dist/`. It installs core and runs core's `course-kit init`, so the workspace starter stays in core (`starters/`) |
| `packages/*` | New published packages |
| `plugins/website/` | `@allons-y/course-kit-website`: `bin/` (sets up a course's site), `lib/`, `components/`, `layouts/`, `glue/`, `assets/`, `schemas/` (theme and worksheet), `examples/starter/`, plus its tests, docs, landing site (`landing/`) and component preview (`preview/`) |
| `plugins/*` | Other course-kit plugins, such as `@allons-y/course-kit-grading` |
| `.github/workflows/` | `ci.yml` (lint, tests, coverage, browser shards), `pages.yml`, `file-diff.yml`, `release.yml`, `cleanup.yml` |

A new package follows the workspace rules in the [repository standards](https://github.com/allonsy-studio/.github/blob/main/docs/repository-standards.md#workspace-package-json): `@allons-y/<name>`, `0.1.0-beta.0`, `dist/` output, and sibling dependencies with a real semver range, never `workspace:`. A TypeScript package extends `tsconfig.base.json`; the first one also adds `tsconfig.test.json`, a root `typecheck` script and the CI step.

## Branches

- `main` is releasable. `release.yml` publishes from it.
- `release/1.x` collects the 1.x work. Feature branches start from it and open pull requests back into it. Only the maintainer merges it into `main`.
- After a `0.x` release on `main`, merge `main` into `release/1.x` in a small pull request.

## Testing

Follow the org [testing standard](https://github.com/allonsy-studio/.github/blob/main/docs/testing.md). Every source and test file starts with the SPDX block in `.license-header.js`; `yarn format` adds it. [`testing.md`](plugins/website/docs/testing.md) says how to check a kit change against a real course, and [`accessibility.md`](plugins/website/docs/accessibility.md) how the browser tests run.

## Changes that reach courses

- A change to `lib/`, `schemas/`, `skills/` or `starters/` under `packages/course-kit/`, or to `lib/`, `layouts/`, `components/`, `assets/`, `glue/`, `schemas/` or `examples/starter/` under `plugins/website/`, needs a changeset for that package. While `0.x`, a breaking change is a minor bump and anything else is a patch.
- A breaking change ends its changeset with a `migration:` line, and gets `packages/course-kit/docs/migrating/<version>.md` when one line is not enough.
- Run `yarn docs` and `yarn schema` after changing component headers, copy keys or tokens, and commit the output.

## Keep `allonsy-studio/template-course` in sync

[`allonsy-studio/template-course`](https://github.com/allonsy-studio/template-course) is the GitHub template for new course repos. It mirrors `plugins/website/examples/starter` and adds tooling, a sample worksheet, exact pins for the kit and the website plugin in `package.json` and a README with annotated screenshots. It is not generated, so nothing updates it for you. The `cs180` and `cs230` repos are separate and are not built from it.

Open a pull request on `template-course` (on a branch, never `main`) in the same piece of work when a kit change does any of these:

| Trigger | What to change in the template |
| --- | --- |
| `examples/starter` changes (files, data, pages, config) | Make the same edit in the template's `_data/`, `content/` and `eleventy.config.js`. Keep its course-specific content. |
| A breaking change to a copy key, string, component, prop, data key or token the starter uses | Update the template's data and pages, and `COURSE_DETAILS.md` or `AGENTS.md` if they name it. |
| A new required file, data key, config option, Node version or script | Add it to the template and its README setup steps. Check the build, release and preview workflows still skip themselves there. |
| A design change that alters the home or schedule page | Retake `docs/images/home-page.png` and `schedule-page.png` and check the labels in the README still point at the right sections. |
| Worksheet syntax or the worksheet parser changes | Update the sample worksheet and `docs/worksheets.md`. |
| A release that the template should take | Bump the exact `@allons-y/course-kit` and `@allons-y/course-kit-website` pins in `package.json`, run `yarn install`, update the version in the README links, and run `yarn lint` and `yarn build`. Take a minor in `0.x` only after its migration guide is applied. |

Do not push back:

- A fix, doc or test change that does not touch the starter, the design or the pinned version.
- Course-specific content, or an override that only `cs180` or `cs230` needs.
- Anything in `plugins/website/docs/backlog.md`, or a page-level feature that is not in the kit yet.

If a change needs no template update, say so in the pull request description. If the template pull request cannot be made in the same piece of work, say what is left in the kit pull request.

Several page-level features from the `cs180` final-exam worksheet are candidates to move into the kit (an `?embed` view for LMS download, a Hide results toggle, question list placement, hover term delays, a compact Results panel, keyboard-accessible code boxes). When one lands here, treat it as a worksheet syntax or design change in the table above.

## Source conventions

- **Code comments** are short JSDoc. Explanations belong in the pull request or the docs.
- **Never commit** answer keys, verify logs or student work.

## Commits and attribution

- Author every commit as `Cassondra Roberts <castastrophe@users.noreply.github.com>`. No AI attribution anywhere: no `Co-Authored-By` trailer, no "Generated by" footer, no session links.
- Commit subjects and pull request titles are Conventional Commits. Keep the description to a plain summary of the change. Squash the branch before review.

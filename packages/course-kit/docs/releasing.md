# Releasing

How a change reaches npm. Releases use [changesets](https://github.com/changesets/changesets) through `opx release`, and publish from GitHub Actions with npm trusted publishing: no token, and every version carries a provenance attestation.

## Versioning

The kit is `0.x` on `main`. `1.0.0` is built on `release/1.x`: 1.x feature branches open pull requests into it, and it merges into `main` by a pull request only the maintainer merges. That merge starts the `1.0.0` release pull request. `main` can still ship `0.x` patches in the meantime.

| While `0.x` | Bump |
| --- | --- |
| A breaking change: a removed or renamed component, prop, class, data key, copy key or token, or a changed default that alters output | **minor** (`0.1.0` → `0.2.0`) |
| Anything else: a fix, an addition, a doc or contrast change | **patch** (`0.1.0` → `0.1.1`) |

After `1.0.0` the usual rules apply: breaking is major, an addition is minor, a fix is patch.

There is no prerelease tag, and 1.x has no betas: `release.yml` publishes from `main` only. `0.1.0-alpha.0` was the last alpha.

## What needs a changeset

Anything that changes what a course gets: a package's exports, and the files it ships (`files` in its `package.json`), such as `lib/`, `schemas/` and, in `plugins/website/`, `layouts/`, `components/`, `assets/`, `glue/` and `examples/starter/`. Name each package you changed. Changes to `landing/`, `preview/`, `docs/`, `test/` and `.github/` need none. The changeset bot comments "No Changeset found" on those; that is fine.

## Shipping a change

1. Run `yarn changeset`. Pick the bump from the table above and write the summary.
2. Commit the new file in `.changeset/` with the change.
3. Merge the pull request. A bot keeps one pull request open, "chore(release): version packages", that collects every pending changeset, bumps `package.json` and writes `CHANGELOG.md`. The org's GitHub App opens it (from the `APP_CLIENT_ID` and `APP_PRIVATE_KEY` org secrets), so CI runs on it like any other pull request.
4. Merge that pull request when you want to release. The workflow publishes to npm, tags `vX.Y.Z` and creates the GitHub release.

### Writing a changeset

The first line is the changelog entry. Write it as a sentence a course author can act on.

```md
---
"@allons-y/course-kit": minor
---

✨ Rename the `run` option to `exec`.

migration: Replace `run` with `exec` in your config.
```

- For a breaking change, end with a `migration:` line. It becomes a "To upgrade" paragraph under the entry.
- When the migration needs more than a line, write a guide in `docs/migrating/<version>.md` and link it from the `migration:` line. [`docs/migrating/0.1.0.md`](migrating/0.1.0.md) is the model. The generated changelog never overwrites these files.
- `pr:`, `commit:` and `author:` lines override the lookup that finds the pull request and the thanks.

## One-time setup

npm can add a trusted publisher only to a package that already exists, so the first version of a package is published by hand. `@allons-y/course-kit` has done this. A new published package, such as `@allons-y/course-kit-website`, does these once, in order, with its own name and version.

| # | When | Where | What |
| --- | --- | --- | --- |
| 1 | Before anything | npmjs.com | Check that the `@allons-y` scope exists and you can publish to it. |
| 2 | Before the first release pull request is merged | GitHub: org Settings, Secrets and variables, Actions | Check that `APP_CLIENT_ID` and `APP_PRIVATE_KEY` are shared with `course-kit`. The release workflow opens its pull request with that App, because a pull request opened with `GITHUB_TOKEN` runs no CI. |
| 3 | After this pull request is on `main` | Terminal, on a clean `main` | `npm login`, then `npm publish --tag alpha --access public --provenance=false`. This publishes `0.1.0-alpha.0` so the package exists. Provenance needs CI, so it is off here. |
| 4 | Right after step 3 | npmjs.com: `@allons-y/course-kit`, Settings, Trusted publisher | Choose GitHub Actions. Organization `allonsy-studio`, repository `course-kit`, workflow `release.yml`, environment blank. |
| 5 | When the bot opens "chore(release): version packages" | GitHub | Merge it. CI publishes `0.1.0` with provenance. |

Do not add an `NPM_TOKEN` secret.

A release published from CI carries a provenance attestation, which npm shows on the package page. `0.1.0` was published by hand, so it has none, and npm cannot add one to a published version.

If the publish step fails, run the workflow again: each step skips what is already done.

## Depending on the kit

A course site pins the **exact** version and updates it on purpose.

```json
{
  "dependencies": {
    "@allons-y/course-kit": "1.0.0",
    "@allons-y/course-kit-website": "1.0.0"
  }
}
```

- No `~` and no `^`. A course re-uploads what the kit builds (its slide decks, the syllabus PDF) when the version string in its `package.json` changes, so that string has to change only when the course decides to take a release. A range lets a lockfile refresh move the kit under it.
- Commit the lockfile as well. A course's build should never change because the kit published.
- Let Renovate decide when to bump: it opens one pull request per release, and the course merges it after reading the changelog entry and its migration guide. In `0.x` a minor is breaking; a patch is a fix or an addition.
- After `1.0.0` the same rule holds: pin the exact version; the bump type says how careful the review should be.

### Which files change a deck

A release changes a built slide deck only when it changes one of these, so a course that wants to re-upload decks only then can compare them between two versions (`git diff v0.2.0 v0.2.1 -- <paths>` in the kit, or the same paths under `node_modules/@allons-y/course-kit-website` after the bump). From 1.0.0 they are in `plugins/website/`:

| Path | What it does to a deck |
|---|---|
| `layouts/deck.webc` | The deck page: its controls, head and scripts. |
| `assets/styles/deck.css` | Every deck's look and print styles. |
| `assets/scripts/deck.js` | Slide navigation and speaker notes. |
| `lib/markdown.js` | How a slide's Markdown becomes HTML (code blocks, notes, typography). |
| `lib/theme.js` | The color tokens the decks use. |
| `layouts/notes.webc`, `assets/styles/notes.css`, `glue/deck-notes.*` | The printable speaker-notes sheet. |

A change to any other file under `components/`, `layouts/` or `assets/` leaves the decks as they were, but still changes the site, so the version string is the safe signal.

## Keeping the template current

[`allonsy-studio/template-course`](https://github.com/allonsy-studio/template-course) is the starting point for new courses. It copies `plugins/website/examples/starter`, pins exact versions of the kit and the website plugin and carries annotated screenshots, so a kit change can leave it behind. Update it in the same piece of work as the kit change, as its own pull request, when:

- The website plugin's `examples/starter` changes.
- A copy key, string, component, prop, data key or token the starter uses is removed or renamed.
- A new file, data key, option, script or Node version is required.
- A design change alters the home or schedule page, which makes `docs/images/` stale.
- A release is published: bump the template's pins, run `yarn install`, `yarn lint` and `yarn build`, and update the version in its README links.

[`AGENTS.md`](../../../AGENTS.md) has the full list, and what not to push back.

## Trying a branch before it merges

```sh
opx release version --snapshot canary   # 0.0.0-canary-<timestamp>
opx release publish --tag canary --no-git-tag
```

Run this on a branch or in CI and do not commit the version bump. It never publishes under `latest`.

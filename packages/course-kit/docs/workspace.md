# Workspace files

A workspace holds every course one instructor teaches, side by side. It is plain JSON, checked against the schemas in [`schemas/workspace/`](../schemas/workspace). Student data never lives here; it goes in the [private store](private-store.md), a folder outside the workspace.

```text
instructor-cnroberts/            the workspace (its own repo, optional)
  course-kit.json                workspace ID, courses, plugins, packs
  settings.json                  your own defaults (committed)
  settings.local.json            this computer only (git-ignored)
  institutions.json              each college, in college pack format
  cs-210-web-k4m9qz/             one folder per course, its own repo
    course.json                  title, grade categories, policies, settings
    offerings/
      cs-210-spring-2027-01-wpr894.json   one file per term and section
```

The [sample workspace](../test/fixtures/workspace) used by the tests shows every file filled in. [Workspace commands](commands.md) make a workspace and add courses to it.

## Files

| File | Schema | Holds |
| --- | --- | --- |
| `course-kit.json` | `course-kit.schema.json` | The workspace ID, the course list (ID, folder, git remote), the [plugins](plugins.md) that are on, and installed college packs. The workspace repo git-ignores the course folders. |
| `settings.json` | `settings.schema.json` | The instructor's own setting values. |
| `settings.local.json` | `settings.schema.json` | Settings that only make sense on this computer, such as the private data folder. Never committed. |
| `institutions.json` | `institutions.schema.json` | Each institution: time zone, LMSs (each with the `platform` that picks its [LMS plugin](plugins.md#lms-plugins)), terms with holidays and deadlines, required policies, settings and locks. Each entry uses `institution.schema.json`, the same shape a college pack publishes. |
| `<course>/course.json` | `course.schema.json` | What carries from term to term: title, catalog code, grade categories, added policies and course settings. |
| `<course>/offerings/<id>.json` | `offering.schema.json` | One term and section: its LMS, meeting times, class meetings, offering settings and the copy of what was in force. |

Point a file's `$schema` at its schema for editor help, such as `"$schema": "./node_modules/@allons-y/course-kit/schemas/workspace/course-kit.schema.json"`.

## Permanent IDs

Every record has an ID of lowercase letters, digits and hyphens that never changes when the record is renamed. New IDs keep a readable stem and add six random characters, such as `cs-210-web-k4m9qz`, so the same course number at two colleges stays apart. IDs are unique across the whole workspace, because the private database links to courses, offerings, meetings and LMSs by ID alone.

## Meeting times and meetings

An offering lists one meeting time per lecture, lab and so on. Each has its own days (any of Monday to Sunday), start and end times in the institution's time zone, and either a building and room or an online meeting link, never both.

Class meetings are laid out from the meeting times and the term: one per meeting time on each of its days, skipping holidays and breaks. Laying them out again keeps the ID and lesson plan of every meeting that still falls on a class day, and lists the rest so nothing is deleted without a look.

## Settings cascade

Settings cascade like CSS, from least to most specific:

1. Kit default (the `default` in `settings.schema.json`)
2. The institution's values, from its college pack
3. Your own changes for that institution (`localSettings`)
4. Your defaults (`settings.json`)
5. The course (`course.json`)
6. The offering

An institution can lock a setting with `lockedSettings`, such as the grade scale. A locked value holds at every later level, and the check names any file whose value it overrides. Settings marked `x-machineLocal` come only from `settings.local.json`.

Enabled [plugins](plugins.md) add their own settings to the cascade as `<plugin id>.<key>`, such as `grading.lateDays`, and they cascade and lock the same way.

Policies add up instead of cascading: a course adds to the institution's policies and cannot remove them.

## What an offering keeps

When an offering is created it takes its own copy (`inForce`) of every resolved setting, the grade categories, both sets of policies and the term calendar. Its settings then read from that copy, so a later change to the institution, your defaults or the course never rewrites a term that already ran. Refreshing the copy is a choice made for current offerings only.

## Checks

JSON has no foreign keys, so the workspace check covers what the schemas cannot: IDs used twice, links to records that do not exist, an LMS that is unknown or deprecated, dates and times out of order, meetings on the wrong day, grade categories that do not total 100, and settings in the wrong file or overridden by a lock.

## Using it from code

```js
import { checkWorkspace, createOffering, loadWorkspace, offeringFile, saveFile, workspaceSettings } from "@allons-y/course-kit/workspace";

const workspace = await loadWorkspace(root);
const issues = checkWorkspace(workspace);
const settings = workspaceSettings(workspace, { courseId: "cs-210-web-k4m9qz" });
// settings.gradeScale → { value, level: "institution", source: "Example College pack 3.0.0", lockedBy: "…" }

const offering = createOffering(workspace, { courseId, termId, section: "01", meetingTimes });
await saveFile("offering", offeringFile(workspace.courses[0], offering), offering);
```

`saveFile` validates first and writes nothing when the data fails its schema. Every write goes to a temporary file that is then renamed, so a crash never leaves half a file.

### In the browser

`@allons-y/course-kit/workspace` reads files, so browser code imports from two smaller entry points instead. They hold the same functions, not copies.

| Import | Holds |
| --- | --- |
| `@allons-y/course-kit/settings` | The cascade (`resolveSettings`, `LEVELS`) and the setting definitions and defaults |
| `@allons-y/course-kit/validate` | The schema checks (`validate`, `validateSettings`). This one brings in [Ajv](https://ajv.js.org), which needs `unsafe-eval` under a Content Security Policy. |

`validateSettings(schemas, values)` checks new values before they are saved and returns what is wrong by key, worded to follow the setting's title: "Extension limit" + "must be 10 or less". A setting with a `pattern` can say what the pattern means in `x-patternMessage`.

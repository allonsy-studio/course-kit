---
"@allons-y/course-kit": minor
---

Adds the workspace model at `@allons-y/course-kit/workspace`, with JSON Schemas in `schemas/workspace/`: `course-kit.json`, `settings.json`, `institutions.json` in college pack format, `course.json` and one file per offering, with meeting-time rows on any day of the week and class meetings laid out from the term calendar. Settings cascade from kit default to institution, instructor, course and offering, with institution locks, and each offering keeps a copy of what was in force. Every record has a permanent ID, and `checkWorkspace` catches broken links between files. See [Workspace files](docs/workspace.md).

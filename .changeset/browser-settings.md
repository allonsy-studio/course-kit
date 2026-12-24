---
"@allons-y/course-kit": minor
---

Adds `@allons-y/course-kit/settings` (the settings cascade and definitions) and `@allons-y/course-kit/validate` (the schema checks), which run in the browser as well as Node. `validateSettings` checks new setting values before they are saved, and a setting's `x-patternMessage` explains its `pattern` in plain words. A private data folder made only of spaces is now refused. See [Workspace files](docs/workspace.md#in-the-browser).

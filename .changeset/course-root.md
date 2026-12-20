---
"@allons-y/course-kit": major
---

💥 `courseKit` takes the course folder as a required `root` option (`root: import.meta.dirname`). Data files, `_includes`, `.env`, `package.json`, slide decks and demos are found from it, never from the folder the build runs in, so a course builds the same site from any working directory. Course favicons, images and fonts under the pages folder are now copied; they were skipped before. `bundleFile` takes a path under the pages folder.

migration: add `root: import.meta.dirname` to `courseKit` in `eleventy.config.js`. See [Migrating to 1.0.0](docs/migrating/1.0.0.md).

---
"@allons-y/course-kit": major
---

💥 The student website moved to its own package, [`@allons-y/course-kit-website`](https://github.com/allonsy-studio/course-kit/tree/main/plugins/website): the pages, layouts, components, styles, theme, copy, worksheets and Eleventy build. Core keeps the course data, schemas, skills, workspaces and the private store, and no longer installs Eleventy or PostCSS. The `filters`, `markdown`, `postcss`, `theme` and `worksheets` exports moved with the site. `course-kit add --repo` turns the plugin on for a course that has a website.

migration: Install `@allons-y/course-kit-website` beside `@allons-y/course-kit`, and import from it in `eleventy.config.js` and your data files. See [Migrating to 1.0.0](docs/migrating/1.0.0.md#install-the-website-plugin).

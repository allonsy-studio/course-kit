---
"@allons-y/course-kit": minor
---

Adds the plugin API at `@allons-y/course-kit/plugin-api`. A plugin is an npm package with a `courseKit` field in its `package.json` and a `definePlugin` default export that can add settings, data schemas, SQL migrations, commands, localhost pages, components, skills and an LMS adapter. Plugins stay off until `course-kit.json` enables them, and only enabled plugins have their code run. Plugins read course and college data through a read-only data API of frozen copies with no file paths. Plugin settings join the settings cascade as `<id>.<key>`. LMS records in `institutions.json` take a `platform`, such as `canvas`, that picks the LMS plugin, and the LMS contract passes plugins only LMS user IDs and scores. See [Plugins](docs/plugins.md).

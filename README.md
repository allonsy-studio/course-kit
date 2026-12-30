# Course kit

Build and run college courses from a few data files and some pages. This repository holds the kit and its plugins.

| Package | What it is |
| --- | --- |
| [`@allons-y/course-kit`](packages/course-kit) | Core: courses, offerings, lesson data, the private store, the plugin API and the `course-kit` command. |
| [`@allons-y/course-kit-website`](plugins/website) | The student website plugin: layouts, components, styles and the Eleventy build. |
| [`@allons-y/create-course-kit`](packages/create-course-kit) | The `npm create @allons-y/course-kit` command. |
| [`packages/dashboard`](packages/dashboard) | The Instructor Dashboard, a local React app. Private: its build ships inside `@allons-y/course-kit`. |

**Status:** `0.11.x` is on npm. `1.0.0` is in development on `release/1.x`; feature branches merge there, and nothing publishes until it merges into `main`.

## Working on the kit

You need [Node.js](https://nodejs.org) 24 or newer. Run every command from the repository root.

```sh
yarn install
yarn test      # every workspace's tests
yarn lint      # opx lint: JavaScript, JSON and Markdown (yarn format fixes what it can)
yarn preview   # the landing site and every component rendered, at http://localhost:8080
```

[`AGENTS.md`](AGENTS.md) lists every command, the layout and the branch rules.

## License

[MPL-2.0](LICENSE): use freely, modify as needed; changes to MPL-licensed files should be shared back under the same license.

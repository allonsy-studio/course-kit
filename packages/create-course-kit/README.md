# @allons-y/create-course-kit

Sets up a [course-kit](https://github.com/allonsy-studio/course-kit) workspace: one folder for every course you teach.

```sh
npm create @allons-y/course-kit my-courses
```

`yarn create`, `pnpm create` and `bun create` work too. It needs Node 24 or later.

It makes the folder, installs `@allons-y/course-kit` pinned to an exact version, and runs `course-kit init` to write the workspace files and start a git repository. It never uses a folder that already has files in it, and removes what it made if anything fails. This package runs once and is never installed in the workspace; the commands you use later, such as adding a course, come with `@allons-y/course-kit`.

| Option | Default |
| --- | --- |
| `--kit <version>` | `latest`. Also takes a tag or a `.tgz` file |
| `--pm <name>` | The package manager that ran the command: `npm`, `pnpm`, `yarn` or `bun` |
| `--name <name>` | The folder name |
| `--no-git` | Start a git repository |

With npm, pass options after `--`: `npm create @allons-y/course-kit my-courses -- --kit 1.0.0`.

See [Workspace commands](https://github.com/allonsy-studio/course-kit/blob/main/packages/course-kit/docs/commands.md) for what to do next.

## License

[MPL-2.0](../../LICENSE)

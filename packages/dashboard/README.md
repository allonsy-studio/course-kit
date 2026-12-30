# Instructor Dashboard

The local React app at the core of course-kit 1.x. This workspace is private: it builds into `@allons-y/course-kit`, so courses never install the React toolchain.

## Run it

From the repository root:

| Command | What it does |
| --- | --- |
| `yarn dashboard` | Vite dev server with sample data |
| `yarn build` | Production build into `packages/course-kit/dashboard`, which core ships and `course-kit start` serves |
| `yarn typecheck` | Type-check `src` and `test` |
| `yarn test` | Vitest, with axe checks on each page |

The dev server shows made-up data from `src/api/sample.ts`. To work on real data:

1. Run `yarn build`, then `course-kit start --no-open` in a workspace.
2. Run `VITE_API=http yarn dashboard`. It passes `/api` on to port 4310, or to `COURSE_KIT_SERVER`.
3. Add the `#code=…` part of the link in the terminal to the dev server's address, once per start.

The server is in core: see [Dashboard server](../course-kit/docs/dashboard.md).

The Settings page has no rules of its own. The cascade comes from `@allons-y/course-kit/settings`. Values are checked when they are saved, by the server with the kit's `validateSettings`. The sample data runs the same checks.

The gradebook has sample data only. `DashboardApi.getGradebook` is optional, and the page says it is not built yet until the grading plugin supplies grades.

## Layout

| Path | What |
| --- | --- |
| `src/api/` | `DashboardApi` (the only way pages read or write data), the HTTP client, the sign-in, sample data and TanStack Query hooks |
| `src/shell/` | App frame: top bar, side menu, skip link, save status, focus on navigation |
| `src/pages/<page>/` | One folder per page |
| `src/styles/tokens.css` | Design tokens from the approved wireframes |
| `test/` | Vitest tests; `render.tsx` renders the app at a path, `axe.ts` runs axe |

## Accessibility

The target is WCAG 2.2 AAA. Every page test runs axe with the AAA rules. jsdom has no layout, so `test/tokens.test.ts` checks every text and background token pair at 7:1 instead of axe's contrast rule.

jsdom cannot judge layout, so tests also assert where focus lands and what is announced. When a control goes away or a save is running, focus must not fall back to the page: use `BusyButton` instead of `disabled`, and move focus before removing the control. A table to edit is an ARIA grid with one tab stop; `src/pages/gradebook/GradeTable.tsx` is the pattern to copy. Pages with edits report them through `useReportSaveState`, so the top bar never claims unsaved work is saved.

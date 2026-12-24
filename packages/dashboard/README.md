# Instructor Dashboard

The local React app at the core of course-kit 1.x. This workspace is private: its build is copied into `@allons-y/course-kit`, so courses never install the React toolchain.

## Run it

From the repository root:

| Command | What it does |
| --- | --- |
| `yarn dashboard` | Vite dev server with sample data |
| `yarn build` | Production build into `packages/dashboard/dist` |
| `yarn typecheck` | Type-check `src` and `test` |
| `yarn test` | Vitest, with axe checks on each page |

The local server (plan branch 9) is not built yet, so the app reads made-up data from `src/api/sample.ts`. Set `VITE_API=http` to read `/api` instead.

The Settings page has no rules of its own. The cascade comes from `@allons-y/course-kit/settings`. Values are checked when they are saved, by the API: the server will run the kit's `validateSettings`, and the sample API runs it in the browser until then.

## Layout

| Path | What |
| --- | --- |
| `src/api/` | `DashboardApi` (the only way pages read or write data), the HTTP client, sample data and TanStack Query hooks |
| `src/shell/` | App frame: top bar, side menu, skip link, save status, focus on navigation |
| `src/pages/<page>/` | One folder per page |
| `src/styles/tokens.css` | Design tokens from the approved wireframes |
| `test/` | Vitest tests; `render.tsx` renders the app at a path, `axe.ts` runs axe |

## Accessibility

The target is WCAG 2.2 AAA. Every page test runs axe with the AAA rules. jsdom has no layout, so `test/tokens.test.ts` checks every text and background token pair at 7:1 instead of axe's contrast rule.

jsdom cannot judge layout, so tests also assert where focus lands and what is announced. When a control goes away or a save is running, focus must not fall back to the page: use `BusyButton` instead of `disabled`, and move focus before removing the control. Pages with edits report them through `useReportSaveState`, so the top bar never claims unsaved work is saved.

# Dashboard server

`course-kit start` runs a small web server on your computer. It serves the Instructor Dashboard and reads and writes your workspace files and private data for it. For the command itself, see [Open the dashboard](commands.md#open-the-dashboard).

## What keeps it private

| Risk | What stops it |
| --- | --- |
| Another computer on the network | The server listens on `127.0.0.1` only |
| A website you visit sends it requests | Requests from any other origin are refused, and every request for data needs a token in a header |
| A website points its own name at your computer | Only `127.0.0.1` and `localhost`, with the right port, are answered |
| Another account on your computer | The token is random, made at each start, and never in a file the server writes. The link your browser opens holds a code that works once, for one minute |
| A page shows or runs something it should not | A strict content security policy: no inline scripts, no `eval`, no other sites, and no other site can frame it |

What it does not protect against: a program running under your own account can read your files without the dashboard. A plugin is such a program, so install only ones you trust.

The token stays in the browser's storage for the dashboard's address. It stops working when the server stops.

## What it writes

Only these files, and only after the values pass the same checks as `course-kit check`:

- `course-kit.json`, `settings.json`, `settings.local.json` and `institutions.json`
- a course's `course.json` and its offering files
- `.env`, for a pasted key. It is readable by you alone, and refused when git would commit it. The dashboard never shows a key again
- backups, in your backup folder, and restored copies beside your private data

It reads the files again for each request, so an edit in your editor shows on the next page load. It never writes over a file it could not read.

## Backups

- **You choose a passphrase for each backup.** course-kit uses it once and does not keep it, so backups are not automatic.
- **A restore makes a new folder** beside your private data folder, named with the backup's date. To use it, compare the two, then change the private data folder in Settings.

## From code

```js
import { openBrowser, startDashboard } from "@allons-y/course-kit/server";

const dashboard = await startDashboard({ root });
openBrowser(dashboard.launchLink()); // works once, for a minute
console.log(dashboard.link); // works until the server stops; show it only to the instructor
await dashboard.close(); // finishes any change under way first
```

`startDashboard` also takes `port`, `files` (a built dashboard to serve instead of core's) and `log`.

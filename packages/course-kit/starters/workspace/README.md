# Course-kit workspace

Every course you teach, side by side. Each course folder is its own git repository; this folder only lists them.

## Commands

Run these from this folder.

| Command | What it does |
| --- | --- |
| `npm start` | Open the Instructor Dashboard (coming in a later version) |
| `npx course-kit add` | Add a course, or bring in one that already has a repo |
| `npx course-kit repo <course>` | Give a course its own private repo and push it |
| `npx course-kit fetch` | Fetch every course in the list, such as on a new computer |
| `npx course-kit check` | Check the workspace files for problems |

## Files

| File | Holds |
| --- | --- |
| `course-kit.json` | The workspace ID and the course list |
| `settings.json` | Your own defaults |
| `settings.local.json` | Settings for this computer only (never committed) |
| `institutions.json` | Each college you teach at |

Student data never goes in this folder. It lives in a private folder beside it.

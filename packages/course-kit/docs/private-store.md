# Private store

Student data lives in `private.db`, a SQLite file in the private data folder on the instructor's computer. It is never in the workspace or a course repo. The kit opens it with Node's built-in [`node:sqlite`](https://nodejs.org/api/sqlite.html), so there is no database server and nothing to install.

```text
~/instructor-private/            privateDataFolder (settings.local.json)
  private.db                     students, enrollments, attendance, notes, and plugin tables
  submissions/…                  student files that plugins keep
  backups/                       encrypted backups, unless backupFolder points elsewhere
```

The folder is created with owner-only permissions (`0700`, and `0600` for `private.db`). `privateFolder(workspace)` refuses a folder inside the workspace or a course, where git could commit it.

## Tables

Core holds what every instructor needs, in [`lib/private/migrations/0001-initial.sql`](../lib/private/migrations/0001-initial.sql). Plugins add their own tables in their own migrations: the grading plugin adds submissions, scores and graders, the teaching assistant adds suggestions, and export bundles add exports and aliases. Every table is `STRICT`, foreign keys are on, and deleting a student removes their rows everywhere.

| Table | Holds |
| --- | --- |
| `student`, `student_lms_id` | Name, email and the student's ID in each LMS |
| `enrollment` | A student in one offering, enrolled or withdrawn |
| `accommodation` | What the instructor has to do, such as extra time. Never a diagnosis |
| `attendance` | One row per student and class meeting, so a lecture and a lab on the same day each count |
| `extension` | Hours granted per assignment. The limit is the `extensionLimit` setting; the grading plugin checks the assignment |
| `note` | Private notes. A to-do is a note with `todo = 1`; `done_at` marks it finished |
| `change_log` | Old values, so an edit can be undone |

Columns such as `offering_id`, `meeting_id` and `lms_id` hold IDs of records in the committed workspace files. SQLite cannot enforce those links, so the [check](#checks) does.

## Migrations

Migrations are numbered SQL files, `0001-initial.sql`, `0002-….sql`, applied in order when the store opens. Each runs in a transaction with its row in `schema_migration`, so a failure leaves the database at the last good step.

- Never edit a migration that has shipped. The store refuses to open when an applied migration's checksum changed. Add a new one instead.
- A database migrated by a newer course-kit is refused, so an older version never writes to a schema it does not know.
- Plugins bring their own numbered files, tracked under their package name.

## Plugins

A plugin passes what it adds when the store opens:

```js
openPrivateStore({
	folder,
	plugins: [
		{
			owner: "@allons-y/course-kit-grading",
			migrations: readMigrations(new URL("./migrations/", import.meta.url)),
			committed: { criterion: { columns: ["id", "rubric_id", "version", "max_points"], sql: "CREATE TABLE c.criterion (…)" } },
			checks: [{ name: "score criterion", needs: ["criterion"], severity: "error", sql: "SELECT … AS at, … AS message …" }],
		},
	],
});
```

A plugin's `migrations` folder from the [plugin API](plugins.md) becomes its migrations with `pluginMigrations(collectContributions(plugins).migrations)`. Its migrations run after core's. Its committed tables are created empty each time the workspace is attached, and it fills them with `fillCommitted`. Its checks run with core's in `checkPrivateStore`, once the tables they need are filled. Backups carry plugin tables like any other.

## Joining committed data

`attachWorkspace(store, workspace)` loads institutions, LMSs, terms, courses, offerings, meeting times, meetings, grade categories, grade bands and attendance rules into an in-memory schema named `c`, so one query joins both stores:

```sql
SELECT st.name, m.on_date, a.status
FROM attendance a
JOIN enrollment e ON e.id = a.enrollment_id
JOIN student st ON st.id = e.student_id
JOIN c.meeting m ON m.id = a.meeting_id
WHERE e.offering_id = :offering;
```

Plugins add `c` tables for the committed records they own, such as assignments and rubric criteria (see [Plugins](#plugins)). Call `attachWorkspace` again after the workspace changes.

## Checks

`checkPrivateStore(store, workspace)` runs the workspace check, then SQLite's own integrity and foreign key checks, then the links between the stores: enrollments in missing offerings, unknown LMSs, and attendance for a missing or cancelled meeting or one in another offering. Then each plugin's checks run, such as the grading plugin's checks on assignments, rubric criteria and student files.

A plugin check whose committed tables are not filled yet is listed in `skipped`. Messages name record IDs only, never a student's name, so the output is safe to paste into a bug report. Run it before backup, export and handover.

## Backups

`createBackup(store, { passphrase })` writes one encrypted file with a snapshot of `private.db` and every student file. SQLite's online backup takes the snapshot, so the dashboard keeps working while it runs.

- **Encryption.** AES-256-GCM, with the key derived from the passphrase by scrypt (N = 2¹⁷, about a third of a second). The passphrase needs at least 12 characters. There is no way back in without it.
- **What is readable without the passphrase.** A small header: when it was made, the workspace ID, the migration versions, row counts per table, the number of files and the check summary. Student data is never in it. The header is authenticated with the body, so changing either is caught.
- **A wrong passphrase** fails at once, before anything is decrypted.
- **Where.** `backupFolder` in settings.local.json, or `backups/` in the private data folder when it is empty. A synced or external folder keeps a copy off the computer; the file is safe to sync because it is encrypted.
- **Checks never block a backup.** A backup of imperfect data beats none. The header records how many errors and warnings the check found.

`inspectBackup(file, { passphrase, compareWith: store })` decrypts to a temporary folder, verifies the backup and returns its header and row counts beside the current ones, for "restore with compare". The plaintext is removed when it returns.

`restoreBackup(file, { passphrase, folder })` replaces the private data folder's contents. Close the store first. Nothing changes until the whole backup decrypts, authenticates and passes SQLite's integrity check. What it replaced moves to `.before-restore-<time>/` in the same folder, so a restore can be undone. A backup made by a newer course-kit is refused.

### File format

```text
"CKBACKUP"  u8 format (1)  u32 header length  header JSON
AES-256-GCM ciphertext of: { u32 name length, name, u64 size, bytes }…  u32 0
16-byte GCM tag
```

Everything before the ciphertext is the GCM additional data. Entry names are `private.db` and `files/<path>`; restore rejects any name that would land outside the folder.

## Sample data

`seedSample(store, workspace)` fills an empty store with made-up students for every offering: names from a fixed list, `example.edu` emails, LMS IDs, a withdrawn student, attendance for the first eight meetings, notes, to-dos and one accommodation. One student takes every offering. The same seed makes the same data. It refuses a store that already holds students.

## Using it from code

```js
import { loadWorkspace } from "@allons-y/course-kit/workspace";
import { attachWorkspace, backupFolder, checkPrivateStore, createBackup, openPrivateStore, privateFolder } from "@allons-y/course-kit/private";

const workspace = await loadWorkspace(root);
using store = openPrivateStore({ folder: privateFolder(workspace) });
attachWorkspace(store, workspace);

const { issues, skipped } = checkPrivateStore(store, workspace);
const rows = store.all("SELECT COUNT(*) AS n FROM enrollment WHERE offering_id = ?", offeringId);
store.transaction(() => {
	store.run("UPDATE note SET done_at = ? WHERE id = ?", new Date().toISOString(), noteId);
});
await createBackup(store, { passphrase, to: backupFolder(workspace), workspace });
```

Every call is synchronous except the backup functions. Statements are prepared once and cached. `transaction` nests with savepoints and takes a synchronous function only. The database runs in WAL mode, so the dashboard can read while a write is in progress.

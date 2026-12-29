# Private store

Student data lives in `private.db`, a SQLite file in the private data folder on the instructor's computer. It is never in the workspace or a course repo. The kit opens it with Node's built-in [`node:sqlite`](https://nodejs.org/api/sqlite.html), so there is no database server and nothing to install.

```text
~/instructor-private/            privateDataFolder (settings.local.json)
  private.db                     students, enrollments, attendance, notes, and plugin tables
  submissions/…                  student files that plugins keep
  backups/                       encrypted backups, unless backupFolder points elsewhere
```

Opening the store makes the folder owner-only (`0700`, and `0600` for `private.db`), even if it already existed. Windows ignores these permissions. `privateFolder(workspace)` refuses a folder inside the workspace or a course, where git could commit it, and one that contains the workspace or the home folder. It follows links first.

`private.db` itself is not encrypted; only backups are. Turn on disk encryption (FileVault on a Mac, BitLocker or device encryption on Windows) so a lost laptop does not expose student data.

A folder that holds other files but no `private.db`, or an empty one, is refused rather than given a new database, because the data was probably lost. Pass `create: true` once the instructor confirms they want to start over.

## Tables

Core holds what every instructor needs, in [`lib/private/migrations/0001-initial.sql`](../lib/private/migrations/0001-initial.sql). Plugins add their own tables in their own migrations: the grading plugin adds submissions, scores and graders, the teaching assistant adds suggestions, and export bundles add exports and aliases. Every table is `STRICT`, foreign keys are on, and deleting a student removes their rows everywhere. Deleted rows are overwritten in the file (`secure_delete`), but older backups still hold them.

| Table | Holds |
| --- | --- |
| `student`, `student_lms_id` | Name, email and the student's ID in each LMS |
| `enrollment` | A student in one offering, enrolled or withdrawn |
| `accommodation` | What the instructor has to do, such as extra time. Never a diagnosis |
| `attendance` | One row per student and class meeting, so a lecture and a lab on the same day each count |
| `extension` | Hours granted per assignment. The limit is the `extensionLimit` setting; the grading plugin checks the assignment |
| `note` | Private notes. A to-do is a note with `todo = 1`; `done_at` marks it finished |
| `change_log` | Old values, so an edit can be undone. Set `student_id` on any row about a student, so it is deleted with them |

Columns such as `offering_id`, `meeting_id` and `lms_id` hold IDs of records in the committed workspace files. SQLite cannot enforce those links, so the [check](#checks) does.

## Migrations

Migrations are numbered SQL files, `0001-initial.sql`, `0002-….sql`, applied in order when the store opens. Each runs in a transaction with its row in `schema_migration`, so a failure leaves the database at the last good step.

- Never edit a migration that has shipped. The store refuses to open when an applied migration's checksum changed. Add a new one instead.
- A database migrated by a newer course-kit is refused, so an older version never writes to a schema it does not know.
- Plugins bring their own numbered files, tracked under their package name.

## Plugins

A plugin [declares its tables and checks](plugins.md#tables-and-checks) in its definition, and `privatePlugins` turns the loaded plugins into what the store takes:

```js
const { plugins } = await loadPlugins(workspace);
const store = openPrivateStore({ folder, plugins: privatePlugins(plugins) });
attachWorkspace(store, workspace);
fillCommitted(store, "grading_criterion", rows);
```

Each plugin's migrations run after core's. Its committed tables are created empty each time the workspace is attached, and `fillCommitted` fills them. Its checks run with core's in `checkPrivateStore`, named `<id>:<name>`, once the tables they need are filled. Backups carry plugin tables like any other.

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

A plugin check whose committed tables are not filled yet is listed in `skipped`. One that fails is reported as an error and the rest still run. Plugin checks cannot write to the database. Messages name record IDs only, never a student's name, so the output is safe to paste into a bug report. Run it before backup, export and handover.

## Backups

`createBackup(store, { passphrase })` writes one encrypted file with a snapshot of `private.db` and every student file, then reads it back before it reports success. SQLite's online backup takes the snapshot, so the dashboard keeps working while it runs.

- **Encryption.** AES-256-GCM, with the key derived from the passphrase by scrypt (N = 2¹⁷, about a third of a second). There is no way back in without the passphrase.
- **Passphrase.** At least 12 characters, and not one anyone would guess first. `passphraseProblem(text)` returns the sentence to show, and `generatePassphrase()` suggests a strong one.
- **What is readable without the passphrase.** A small header: when it was made, the workspace ID, the migration versions, row counts per table, the number of files and the check summary. Student data is never in it. The header is authenticated with the body, so changing either is caught.
- **A wrong passphrase** fails at once, before anything is decrypted. A damaged file is reported as damaged, not as a wrong passphrase. A wrong passphrase is a `WrongPassphraseError`.
- **Listing backups.** `readBackupHeader(file)` reads the header without the passphrase. Nothing has checked it yet, so use it only to list files.
- **Where.** `backupFolder` in settings.local.json, or `backups/` in the private data folder when it is empty. A synced or external folder keeps a copy off the computer; the file is safe to sync because it is encrypted.
- **What is left out.** System files such as `.DS_Store`, other backups, and the kit's own temporary files. Links and other entries that are not plain files are returned in `skipped`, so show that list.
- **Problems never block a backup.** `header.check` records how many errors and warnings the check found. `header.damaged` means the database itself was damaged. Show both.

`inspectBackup(file, { passphrase, compareWith: store })` verifies the backup and returns its header and row counts beside the current ones, for "restore with compare". It writes nothing to disk.

### Restoring

`restoreBackup(file, { passphrase, folder, backupFolder: backupFolder(workspace) })` replaces the private data folder's contents. To restore beside the current data instead, as the Settings page describes, pass a new, empty `folder`.

- Close the store first. A restore is refused while any program has it open.
- Nothing moves until the whole backup authenticates and passes SQLite's integrity check. If a move fails, everything goes back. If the computer stops partway, the next `openPrivateStore` puts it back.
- What it replaced moves to `.before-restore-<time>/` in the same folder, so a restore can be undone. These are full, readable copies. List them with `listReplaced(folder)` and let the instructor remove them with `deleteReplaced(folder, name)`.
- `filesOnly: true` restores the student files and leaves the database alone. It is the only way to restore a backup marked `damaged`; the damaged database lands in `private-damaged.db` for recovery.
- `pluginsOff` names plugins that have data in the backup but are not enabled here. The data is restored and shows once they are turned on.
- A backup made by a newer course-kit or plugin is refused.

### File format

```text
"CKBACKUP"  u8 format (1)  u32 header length  header JSON
SHA-256 of everything above
AES-256-GCM ciphertext of: { u32 name length, name, u64 size, bytes }…  u32 0
16-byte GCM tag
```

Everything before the ciphertext is the GCM additional data. Later formats keep the first two lines. Entry names are `private.db`, `private.db-wal` (damaged databases only) and `files/<path>`; restore rejects any name that would land outside the folder. The checksum finds accidental damage; the GCM tag is what stops tampering.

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
const { header, skipped } = await createBackup(store, { passphrase, to: backupFolder(workspace), workspace });
```

Every call is synchronous except the backup functions. Statements are prepared once and cached. `transaction` nests with savepoints and takes a synchronous function only. The database runs in WAL mode, so the dashboard can read while a write is in progress.

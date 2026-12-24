---
"@allons-y/course-kit": minor
---

Adds the private store at `@allons-y/course-kit/private`: student data in `private.db` over Node's built-in `node:sqlite`, outside the workspace in owner-only folders. Numbered SQL migrations (checksummed, never downgraded), `privatePlugins` to pass each plugin's declared tables and checks to the store, an in-memory `c` schema that loads the workspace so one query joins both stores, `checkPrivateStore` for every ID link between them, deterministic sample data, and encrypted backups (AES-256-GCM, scrypt passphrase) with inspect-and-compare and an undoable restore. Adds the machine-local `backupFolder` setting. See [Private store](docs/private-store.md).

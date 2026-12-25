/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/**
 * The private store: student data in private.db, outside the workspace. Plugins and the
 * dashboard reach it through these functions, never by opening the file themselves.
 * @module
 */

export { BACKUP_EXTENSION, BACKUP_FOLDER, backupFolder, createBackup, DAMAGED_DB, inspectBackup, MIN_PASSPHRASE, readBackupHeader, restoreBackup, WrongPassphraseError } from "./backup.js";
export { checkPrivateStore, CROSS_CHECKS } from "./check.js";
export { attachWorkspace, COMMITTED, fillCommitted } from "./committed.js";
export { coreMigrations, migrate, readMigrations, schemaVersions } from "./migrations.js";
export { privatePlugins } from "./plugins.js";
export { seedSample } from "./seed.js";
export { DB_FILE, expandHome, openPrivateStore, privateFolder, PrivateStore } from "./store.js";
export { deleteReplaced, listReplaced } from "./folder.js";
export { generatePassphrase, passphraseProblem } from "./passphrase.js";

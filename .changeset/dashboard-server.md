---
"@allons-y/course-kit": minor
---

`course-kit start` opens the Instructor Dashboard. Core now ships the built dashboard and its local server, exported as `startDashboard` from `@allons-y/course-kit/server`. The server listens on this computer only, answers only its own address, and needs a sign-in link made each time it starts. Welcome and Settings read and save real workspace files, backups can be made and restored beside current data, and pages from plugins appear in the menu. `@allons-y/course-kit/private` also exports `readBackupHeader` and `WrongPassphraseError`. See [Dashboard server](docs/dashboard.md).

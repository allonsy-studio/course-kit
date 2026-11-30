---
"@allons-y/course-kit": patch
---

✨ A class brief skill, `skills/class-brief`, briefs the instructor on tomorrow's class: what the lesson covers, how to teach its hard parts, what carried over from the taught log, and what students have due. It is written to be heard, and runs unattended from a scheduled task.

- `schedule.json` takes an optional `meetings.room`, and each lesson in the calendar carries it as `room`.
- The package now ships `skills/`, so a course can run a skill from `node_modules/@allons-y/course-kit/skills/` after a normal install.

---
"@allons-y/course-kit": patch
---

🐛 Without `institution.timezone`, the build logs a `[course-kit]` warning that "today" is judged in UTC. The class-brief and taught-log scripts now use UTC with the same warning, instead of stopping.

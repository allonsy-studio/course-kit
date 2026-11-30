---
"@allons-y/course-kit": patch
---

📝 Note the `notFound` copy namespace is now the kit's.

migration: A course whose own copy file defines a `notFound` namespace deletes it, or the build fails with "notFound is a shared namespace". The kit's wording is the same; override single keys in `strings.json`.

---
"@allons-y/course-kit": major
---

💥 `institution.lms` has no default. Without it, the syllabus and schedule leave out the "{lms} access is required" and "All assignments will be posted in {lms}" sentences, and lesson plans say "your LMS" (the new `lessonDetail.yourLms` copy key).

migration: If your course used Brightspace without setting it, add `lms: "Brightspace"` to the `institution` option in `eleventy.config.js`.

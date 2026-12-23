---
"@allons-y/course-kit": minor
---

🐛 The meeting line in the header and on the schedule page names the classroom (`schedule.meetings.room`), not the instructor's office.

- `<masthead>` and `<schedule-overview>` printed `instructor.office` after the meeting days and time, so a course's office read as the place class meets.
- They now print `meetings.room`, the optional field added in #82. Without it, the line ends with the time.
- `instructor.office` still shows in the instructor panel, where it belongs.

migration: A course that wants a location on the meeting line sets `meetings.room` in `_data/schedule.json`, such as `"room": "Science Hall 262"`. Nothing else changes.

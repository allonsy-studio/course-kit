# Teaching config

The skills in this folder that run on a schedule for an instructor (the [taught log](taught-log/SKILL.md), the [class brief](class-brief/SKILL.md)) read one small, private JSON file. It holds only what the course repositories do not: where each repository lives, the time zone fallback, and each skill's own settings.

Meeting days and times, term dates, holidays, recesses and substitution days are **not** in it. They live in each course's `_data` (`schedule.json` `meetings`, `dates.json` `start`, `end`, `holidays`, `substitutions`), and the skills build the lesson calendar from them to decide whether class met.

## Where it lives

| Run | Where the skill finds it |
|---|---|
| On the instructor's computer | `$COURSE_KIT_TEACHING`, or `~/.config/course-kit/teaching.json` when that is unset |
| In the cloud, with no access to that computer | Pasted into the scheduled task's prompt, with the same keys |

Keep it out of every repository. It names private repositories and local paths. [`taught-log/templates/teaching.json`](taught-log/templates/teaching.json) is a starting file to copy.

## Shape

```json
{
  "timezone": "America/New_York",
  "courses": [
    {
      "code": "CS-101",
      "aliases": ["CS 101", "CS101"],
      "repo": "example-college/cs101-curriculum",
      "folder": "~/courses/cs101",
      "deckUrl": "https://example-college.github.io/cs101-curriculum/slides/week-{week}-day-{day}/",
      "taughtLog": { "priorCourses": "AP CSP" },
      "classBrief": {}
    }
  ]
}
```

| Key | Required | What it is |
|---|---|---|
| `timezone` | No | IANA zone "today" is judged in, such as `America/New_York`. Skills read `institution.timezone` from the course's `eleventy.config.js` first, and fall back to this. A run with neither stops and says so. |
| `courses[].code` | Yes | The course code as the instructor writes it, such as `CS-101`. |
| `courses[].aliases` | No | Other spellings of the code, such as `CS 101`. |
| `courses[].repo` | Yes | `owner/name` of the course repository. |
| `courses[].folder` | No | A local checkout. Runs use it first, and clone `repo` when it is missing or unreachable. Ignored in the cloud. |
| `courses[].deckUrl` | No | The published deck address, with `{week}` and `{day}`. Defaults to the repository's GitHub Pages address plus `slides/week-{week}-day-{day}/`. |

## Skill settings

Each skill keeps its settings under its own key in a course entry, and documents them itself: `taughtLog` in the [taught log skill](taught-log/SKILL.md#settings), `classBrief` in the [class brief skill](class-brief/SKILL.md). A skill never reads another skill's key, and none adds a top-level key without updating this page.

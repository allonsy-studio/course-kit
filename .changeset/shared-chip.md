---
"@allons-y/course-kit": minor
---

✨ One shared `.chip` style for every small kind or status pill.

- The chip's parent sets its color with a custom property, read by style queries: `--context` (`test`, `reading`, `meeting`, `practice`) or `--tone` (`success`, `error`, `warning`, `muted`).
- The schedule's due chips, `<assigned-list chips>`, the glossary's tags and filter chips, the worksheet's results and its "not graded" note all use it.
- Due chips take the glossary's tag hues: tests amber, readings blue. Graded is neutral and practice is dashed.
- The component preview's Shared styles group documents the class.

migration: Replace `<span class="due-chip" data-kind="test">` with `<span class="chip">`, and set `style="--context: test"` on its parent (the `<dt>` or `<li>`).

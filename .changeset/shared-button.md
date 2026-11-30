---
"@allons-y/course-kit": minor
---

✨ One shared `.button` class for every action pill.

- `.button` on an `<a href>` or a `<button>` is the accent pill; `data-variant="secondary"` is the outlined one. Both have a 1px border.
- Check, Reset, Check answer, Try missed questions, the download button, the Today link and the booking link all use it, so they share one size, border, hover and focus style.
- The Today link is a pill, like every other primary action.
- A disabled `.button` is muted and shows a not-allowed cursor, in either variant.
- The component preview has a Shared styles group that documents the class.

migration: Replace `class="cta-button"` with `class="button"`.

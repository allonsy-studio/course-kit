---
"@allons-y/course-kit": minor
---

🐛 Polish fixes from the component review.

- A partial answer (blanks left, nothing wrong) shows in the warning tone with a "–" on the question card, the question list and the results pill, not the error color and a ✕.
- Screen readers no longer read the ✓, ✕ and – status glyphs aloud.
- Check, Reset, Check answer and Retry have hover states.
- The download button's hover fill paints (it used an undefined property).
- `card-list` cards have a plain border that turns the accent color on hover or focus, in place of the animated gradient border. Nothing in the kit uses the theme `gradient` now.
- One pill-radius token, `--radius-pill`. `--pill-border-radius` and the unused `--squircle-border-radius` are removed.
- Unused rules left from the Allons-y website are removed from `base.css`: `.headline`, `.signature`, `--signature-font`, and selectors for classes the kit never renders.

migration: Replace `var(--pill-border-radius)` with `var(--radius-pill)`, and `--squircle-border-radius` with a value of your own. A course that used the `.headline` or `.signature` classes styles them itself.

---
"@allons-y/course-kit": minor
---

✨ The page callout and the worksheet question card share one `.callout` status card.

- Its parent sets the color with `--tone` (`success`, `warning`, `error` or `muted`), read by style queries. `<callout type>` still takes `success`, `warn` and `error`, and now renders a `.callout-tone` wrapper that carries the tone.
- The card is square on its edge side and rounded 12px on the others (`--radius-card`), with a 4px edge.
- A checked question's feedback text, including the partial "–", reaches 7:1 on the card.
- The component preview's Shared styles group documents the class.

migration: Replace `<div class="callout warn">` (or `success`, `error`) with `<div class="callout-tone" style="--tone: warning"><div class="callout">`, or set `--tone` on an existing parent. Styles aimed at `.question` borders or backgrounds now go on `.question .callout`.

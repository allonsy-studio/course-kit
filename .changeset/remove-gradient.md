---
"@allons-y/course-kit": minor
---

🔥 The theme's `gradient` setting is gone. Nothing in the kit drew a gradient from it once the card-list border went, so `--color-gradient-1` to `-4`, `--gradient-stops` and the theme panel's Gradient fieldset are removed too. A `theme.json` that still lists `gradient` fails the build with a message saying to remove it.

migration: Delete the `gradient` key from `_data/theme.json`.

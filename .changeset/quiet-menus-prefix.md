---
"@allons-y/course-kit": minor
---

🐛 Label the home page Syllabus in the header menu, drop the empty eyebrow from a card with no code, and keep the site's path prefix on the home band's Coming up links.

- The header menu has one link for the home page, labeled Syllabus (`copy.nav.syllabus`), instead of Home plus a Syllabus link into the middle of the page. A course that wants a different label overrides `nav.syllabus` in `strings.json`.
- `<card-list>` draws an eyebrow only when a card has a `code`.
- `<course-now>` prefixes the Coming up links the script builds from JSON, so they work on a project site such as `/<repo>/`.

migration: A course that overrides `masthead.webc` only to drop the Syllabus link deletes the override. A course that wants the first link to read Home sets `"nav": { "syllabus": "Home" }` in `strings.json`.

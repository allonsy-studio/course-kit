---
"@allons-y/course-kit": patch
---

✨ Publish a 404 page at `/404.html`, with its topographic background.

- The page says the address was not found and lists the pages in the site menu. Hosts such as GitHub Pages and Netlify serve `404.html` for a missing address.
- The page text is the new `notFound` copy namespace. A course changes it in `strings.json`.
- A course that has its own `content/utilities/404.webc` keeps it, and one at `content/assets/images/topography.svg` keeps its image. A course whose own 404 page is elsewhere and also writes `/404.html` gets a duplicate-address build error, and moves its page to `content/utilities/404.webc` or deletes it.

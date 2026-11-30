---
"@allons-y/course-kit": minor
---

✨ Give worksheets the site header and footer, results by topic, a Hide results button and an `?embed` download for an LMS.

- The `worksheet` layout has the site's masthead, skip link and footer, as the base layout does. A course page that set `layout: "base"` on a worksheet to get them can drop it.
- The question list sits after the last section instead of before the first.
- The Results panel is compact (the score is a pill beside the heading) and lists the correct count for each section, linked to it.
- See results reads Hide results while the panel shows.
- `?embed` hides the masthead, navigation and footer and adds a Download for your LMS button. It saves the page as one self-contained HTML file, made in the browser.
- A term's definition also opens on hover after a short delay: with `interestfor` where the browser supports interest invokers, and with a script timer elsewhere. Click, tap, keyboard and Escape work as before.
- Code boxes that scroll are reachable by keyboard and named by question. Terms are 44px tall on touch screens, and a worksheet's reading text is at least 16px.
- New copy keys in `worksheet`: `hideResults`, `resultsByTopic`, `topicScore`, `codeForQuestion`, `embedDownload`, `embedHint`, `embedPreparing`, `embedFailed`.

migration: A worksheet page now shows the site header and footer. A course that supplied its own page script for any of these features removes it.

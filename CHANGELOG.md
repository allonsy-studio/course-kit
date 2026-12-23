# Changelog

## 0.12.1

📅 _Released 23 December 2026_

### Patch Changes

- 📝 `schedule.schema.json` says "the LMS" instead of Brightspace in the descriptions of a reading's `check`, a due item's date and its `url`, so they read right for a course on any LMS (`institution.lms`). (📝 [#105](https://github.com/allonsy-studio/course-kit/pull/105))

## 0.12.0

📅 _Released 23 December 2026_

### Minor Changes

- 🐛 The meeting line in the header and on the schedule page names the classroom (`schedule.meetings.room`), not the instructor's office. (📝 [#102](https://github.com/allonsy-studio/course-kit/pull/102))

  - `<masthead>` and `<schedule-overview>` printed `instructor.office` after the meeting days and time, so a course's office read as the place class meets.
  - They now print `meetings.room`, the optional field added in [#82](https://github.com/allonsy-studio/course-kit/issues/82). Without it, the line ends with the time.
  - `instructor.office` still shows in the instructor panel, where it belongs.

  **To upgrade:** A course that wants a location on the meeting line sets `meetings.room` in `_data/schedule.json`, such as `"room": "Science Hall 262"`. Nothing else changes.

## 0.11.4

📅 _Released 1 December 2026_

### Patch Changes

- 🐛 The taught-log skill rebuilds the day's entry when its uncommitted edit or branch is gone by the time the instructor replies or the follow-up fires, such as after a cloud session's files are cleared. (📝 [#88](https://github.com/allonsy-studio/course-kit/pull/88))
- 🐛 Without `institution.timezone`, the build logs a `[course-kit]` warning that "today" is judged in UTC. The class-brief and taught-log scripts now use UTC with the same warning, instead of stopping. (📝 [#88](https://github.com/allonsy-studio/course-kit/pull/88))

## 0.11.3

📅 _Released 1 December 2026_

### Patch Changes

- 📝 The starter course is now CS101 Introduction to Computing: new description, outcomes, schedule topics and readings, and a first deck about input, processing and output. The test generator's templates and the component preview use the same fictional course, with Python examples in place of HTML. (📝 [#86](https://github.com/allonsy-studio/course-kit/pull/86))
- ✨ Add the taught-log skill: after class it records the meeting in the course's taught log on a branch, asks the instructor what landed, and drafts a class summary from the reply, ready to post or email. Its `scripts/today.js` reads the course's own calendar to say whether class met, and its settings live in a private [teaching config](skills/teaching-config.md) shared with the other teaching skills. (📝 [#83](https://github.com/allonsy-studio/course-kit/pull/83))

## 0.11.2

📅 _Released 30 November 2026_

### Patch Changes

- ✨ A class brief skill, `skills/class-brief`, briefs the instructor on tomorrow's class: what the lesson covers, how to teach its hard parts, what carried over from the taught log, and what students have due. It is written to be heard, and runs unattended from a scheduled task. (📝 [#82](https://github.com/allonsy-studio/course-kit/pull/82))

  - `schedule.json` takes an optional `meetings.room`, and each lesson in the calendar carries it as `room`.
  - The package now ships `skills/`, so a course can run a skill from `node_modules/@allons-y/course-kit/skills/` after a normal install.

## 0.11.1

📅 _Released 30 November 2026_

### Patch Changes

- The test generator takes the final-exam layouts and checks: a scan key, a marking guide, bonus boxes, bank checks, Python error and wrong-choice checks, and new item helpers (`completeLine`, `partMatch`, `outputGrid`, `traceTable`, `resultGrid`, `dataTable`, file figures). (📝 [#81](https://github.com/allonsy-studio/course-kit/pull/81))

## 0.11.0

📅 _Released 30 November 2026_

### Minor Changes

- ✨ The page callout and the worksheet question card share one `.callout` status card. (📝 [#77](https://github.com/allonsy-studio/course-kit/pull/77))

  - Its parent sets the color with `--tone` (`success`, `warning`, `error` or `muted`), read by style queries. `<callout type>` still takes `success`, `warn` and `error`, and now renders a `.callout-tone` wrapper that carries the tone.
  - The card is square on its edge side and rounded 12px on the others (`--radius-card`), with a 4px edge.
  - A checked question's feedback text, including the partial "–", reaches 7:1 on the card.
  - The component preview's Shared styles group documents the class.

  **To upgrade:** Replace `<div class="callout warn">` (or `success`, `error`) with `<div class="callout-tone" style="--tone: warning"><div class="callout">`, or set `--tone` on an existing parent. Styles aimed at `.question` borders or backgrounds now go on `.question .callout`.

## 0.10.0

📅 _Released 30 November 2026_

### Minor Changes

- 🔥 The theme's `gradient` setting is gone. Nothing in the kit drew a gradient from it once the card-list border went, so `--color-gradient-1` to `-4`, `--gradient-stops` and the theme panel's Gradient fieldset are removed too. A `theme.json` that still lists `gradient` fails the build with a message saying to remove it. (📝 [#76](https://github.com/allonsy-studio/course-kit/pull/76))

  **To upgrade:** Delete the `gradient` key from `_data/theme.json`.

- ✨ One shared `.chip` style for every small kind or status pill. (📝 [#74](https://github.com/allonsy-studio/course-kit/pull/74))

  - The chip's parent sets its color with a custom property, read by style queries: `--context` (`test`, `reading`, `meeting`, `practice`) or `--tone` (`success`, `error`, `warning`, `muted`).
  - The schedule's due chips, `<assigned-list chips>`, the glossary's tags and filter chips, the worksheet's results and its "not graded" note all use it.
  - Due chips take the glossary's tag hues: tests amber, readings blue. Graded is neutral and practice is dashed.
  - The component preview's Shared styles group documents the class.

  **To upgrade:** Replace `<span class="due-chip" data-kind="test">` with `<span class="chip">`, and set `style="--context: test"` on its parent (the `<dt>` or `<li>`).

### Patch Changes

- ♻️ Every small-caps label shares one `.eyebrow` style: muted, semi-bold, spaced 0.08em, at `--font-size-6`. Labels that used 0.05em or 0.06em spacing, a medium or regular weight, or a slightly different size now match. Table headers share it too. Documented in the preview's Shared styles group. (📝 [#73](https://github.com/allonsy-studio/course-kit/pull/73))
- ♻️ The letter badge on choices, match banks and the answer key is one `.letter` class in the base stylesheet, documented in the preview's Shared styles group. (📝 [#70](https://github.com/allonsy-studio/course-kit/pull/70))

## 0.9.0

📅 _Released 30 November 2026_

### Minor Changes

- ✨ One shared `.button` class for every action pill. (📝 [#67](https://github.com/allonsy-studio/course-kit/pull/67))

  - `.button` on an `<a href>` or a `<button>` is the accent pill; `data-variant="secondary"` is the outlined one. Both have a 1px border.
  - Check, Reset, Check answer, Try missed questions, the download button, the Today link and the booking link all use it, so they share one size, border, hover and focus style.
  - The Today link is a pill, like every other primary action.
  - A disabled `.button` is muted and shows a not-allowed cursor, in either variant.
  - The component preview has a Shared styles group that documents the class.

  **To upgrade:** Replace `class="cta-button"` with `class="button"`.

## 0.8.0

📅 _Released 30 November 2026_

### Minor Changes

- 🐛 Polish fixes from the component review. (📝 [#66](https://github.com/allonsy-studio/course-kit/pull/66))

  - A partial answer (blanks left, nothing wrong) shows in the warning tone with a "–" on the question card, the question list and the results pill, not the error color and a ✕.
  - Screen readers no longer read the ✓, ✕ and – status glyphs aloud.
  - Check, Reset, Check answer and Retry have hover states.
  - The download button's hover fill paints (it used an undefined property).
  - `card-list` cards have a plain border that turns the accent color on hover or focus, in place of the animated gradient border. Nothing in the kit uses the theme `gradient` now.
  - One pill-radius token, `--radius-pill`. `--pill-border-radius` and the unused `--squircle-border-radius` are removed.
  - Unused rules left from the Allons-y website are removed from `base.css`: `.headline`, `.signature`, `--signature-font`, and selectors for classes the kit never renders.

  **To upgrade:** Replace `var(--pill-border-radius)` with `var(--radius-pill)`, and `--squircle-border-radius` with a value of your own. A course that used the `.headline` or `.signature` classes styles them itself.

## 0.7.0

📅 _Released 30 November 2026_

### Minor Changes

- 🐛 Label the home page Syllabus in the header menu, drop the empty eyebrow from a card with no code, and keep the site's path prefix on the home band's Coming up links. (📝 [#60](https://github.com/allonsy-studio/course-kit/pull/60))

  - The header menu has one link for the home page, labeled Syllabus (`copy.nav.syllabus`), instead of Home plus a Syllabus link into the middle of the page. A course that wants a different label overrides `nav.syllabus` in `strings.json`.
  - `<card-list>` draws an eyebrow only when a card has a `code`.
  - `<course-now>` prefixes the Coming up links the script builds from JSON, so they work on a project site such as `/<repo>/`.

  **To upgrade:** A course that overrides `masthead.webc` only to drop the Syllabus link deletes the override. A course that wants the first link to read Home sets `"nav": { "syllabus": "Home" }` in `strings.json`.

- ✨ Give worksheets the site header and footer, results by topic, a Hide results button and an `?embed` download for an LMS. (📝 [#61](https://github.com/allonsy-studio/course-kit/pull/61))

  - The `worksheet` layout has the site's masthead, skip link and footer, as the base layout does. A course page that set `layout: "base"` on a worksheet to get them can drop it.
  - The question list sits after the last section instead of before the first.
  - The Results panel is compact (the score is a pill beside the heading) and lists the correct count for each section, linked to it.
  - See results reads Hide results while the panel shows.
  - `?embed` hides the masthead, navigation and footer and adds a Download for your LMS button. It saves the page as one self-contained HTML file, made in the browser.
  - A term's definition also opens on hover after a short delay: with `interestfor` where the browser supports interest invokers, and with a script timer elsewhere. Click, tap, keyboard and Escape work as before.
  - Code boxes that scroll are reachable by keyboard and named by question. Terms are 44px tall on touch screens, and a worksheet's reading text is at least 16px.
  - New copy keys in `worksheet`: `hideResults`, `resultsByTopic`, `topicScore`, `codeForQuestion`, `embedDownload`, `embedHint`, `embedPreparing`, `embedFailed`.

  **To upgrade:** A worksheet page now shows the site header and footer. A course that supplied its own page script for any of these features removes it.

### Patch Changes

- ✨ Publish a 404 page at `/404.html`, with its topographic background. (📝 [#63](https://github.com/allonsy-studio/course-kit/pull/63))

  - The page says the address was not found and lists the pages in the site menu. Hosts such as GitHub Pages and Netlify serve `404.html` for a missing address.
  - The page text is the new `notFound` copy namespace. A course changes it in `strings.json`.
  - A course that has its own `content/utilities/404.webc` keeps it, and one at `content/assets/images/topography.svg` keeps its image. A course whose own 404 page is elsewhere and also writes `/404.html` gets a duplicate-address build error, and moves its page to `content/utilities/404.webc` or deletes it.

- 📝 Note the `notFound` copy namespace is now the kit's. (📝 [#64](https://github.com/allonsy-studio/course-kit/pull/64))

  **To upgrade:** A course whose own copy file defines a `notFound` namespace deletes it, or the build fails with "notFound is a shared namespace". The kit's wording is the same; override single keys in `strings.json`.

## 0.6.0

📅 _Released 26 November 2026_

### Minor Changes

- ✂️ The home band drops its This week panel. The Next class card links to its week instead of to its slides. (📝 [#57](https://github.com/allonsy-studio/course-kit/pull/57))

  - `<course-now>` shows the next class and Coming up. The week panel repeated the next class's topic whenever the next class opened the week, as it does over every weekend and break.
  - The card's one link is "See the week", to that class's week on the schedule. "Open the slides" is gone: the slides are a click away from the schedule and the menu.
  - "See the week" is rendered with the schedule's URL, so it keeps a site's path prefix; the week panel's link, set by the script, did not.
  - Removed copy keys: `home.openSlides`, `home.weekThis`, `home.weekNext`, `home.weekFirst`, `home.weekWhen`, `home.weekWhenDay`.

  **To upgrade:** See [Migrating to 0.6.0](docs/migrating/0.6.0.md). A course that overrides one of the removed keys in `strings.json` deletes it, or the build fails with "not a copy key".

## 0.5.0

📅 _Released 26 November 2026_

### Minor Changes

- ✨ Give the home page band a This week panel, put the booking link in the header, group menu pages under a parent, and drop the rule above section headings. (📝 [#50](https://github.com/allonsy-studio/course-kit/pull/50))

  - `<course-now>` shows This week, the next class and Coming up, side by side as space allows. Coming up leads with each date and has no kind chips. The words under the progress bars are for a screen reader only.
  - With `instructor.booking` set, the header carries the booking link on every page and the top menu leaves Contact to the footer.
  - A page named as another page's `eleventyNavigation.parent` is a menu group: a label with its children under it.
  - An `h2` in the page body opens with space alone: no hairline, no accent bar.
  - Selected text is visible: `::selection` is a wash of the accent, not the page color.
  - `<schedule-overview>` puts more space between "Jump to" and the month links: 1.5 times the content space beside them, and 0.5rem above them when the row wraps. Hide past weeks is a switch: a small track and a muted label, so it no longer outweighs the month links.
  - `<schedule-weeks>` mutes a past week instead of marking it "Done" (the word stays for a screen reader), puts each week's dates and each item's badge at the end of the row, lines the column heads up with their columns, and labels the footer "Resources". The copy key `schedule.weekResources` is renamed `schedule.resources`.
  - `<assigned-list>` puts each chip after its title, at the end of the row, as the schedule weeks do, and every title row is 44px tall, linked or not, so the items are spaced alike.
  - The `.separators` dot is drawn in CSS, not the `⏺` character, which Safari showed as a blue emoji button and screen readers read aloud. The deck's copy of the rule matches.
  - The "Send me a message" icon is a centered speech bubble.

  **To upgrade:** See [Migrating to 0.5.0](docs/migrating/0.5.0.md). Nothing is required; a course that overrides `course-now.webc`, `masthead.webc` or `nav-links.webc` re-merges its copy.

### Patch Changes

- 🐛 Give a code block its own top and bottom padding and sideways scrolling, and line its text up with the title bar. (📝 [#50](https://github.com/allonsy-studio/course-kit/pull/50))

  - The block's `pre` sets its own padding and `overflow-x: auto`, so a page whose reset clears the base `pre` rule no longer shows lines touching the borders or cut off at the edge.
  - The lines are set at a line height of 1.2, up from 1 (`--code-line-height`, still settable per block). Code outside a code block, such as a slide's, keeps 1.
  - Numbered and unnumbered blocks start their text at the same edge as the title bar's label. The number column is as wide as the last line's number (`--line-digits`, written by the Markdown renderer), so a seven-line block no longer leaves an empty column before its numbers.

- ✨ Build a slide figure in steps. In a deck's inline SVG, a `<g class="step">` stays hidden until the next-slide key, in the same sequence as `::: answer` blocks, and a `<path>` or `<line>` marked `draw`, with `pathLength="1"`, inside it draws on from its start, with its `marker-end` arrowhead arriving last. `<g class="answer">` and `.pop` work as before, and `.pop` now works inside a step too. Motion runs only under `prefers-reduced-motion: no-preference`; print shows every step. The starter's deck ends with a figure that uses all three. See "SVG reveals" in [docs/slides.md](https://github.com/allonsy-studio/course-kit/blob/main/docs/slides.md). (📝 [#49](https://github.com/allonsy-studio/course-kit/pull/49))

## 0.4.3

📅 _Released 19 November 2026_

### Patch Changes

- 🐛 Set code block line height to 1 through `--code-line-height`, instead of inheriting the Prism theme's 1.5. A block can set the property for itself. At 1, directory-tree box-drawing characters connect. (📝 [#47](https://github.com/allonsy-studio/course-kit/pull/47))

## 0.4.2

📅 _Released 17 November 2026_

### Patch Changes

- fix(schedule-overview): mark the month a link lands on, not the one before it (📝 [#44](https://github.com/allonsy-studio/course-kit/pull/44))

## 0.4.1

📅 _Released 17 November 2026_

### Patch Changes

- 🐛 Make every deck and speaker-notes link in `<slide-timetable>` a 44px target. Each link sits in a paragraph inside its cell, so the table-wide cell-link rule never reached it and the links stayed at text height. (📝 [#41](https://github.com/allonsy-studio/course-kit/pull/41))

## 0.4.0

📅 _Released 16 November 2026_

### Minor Changes

- ✨ Add a short date format and the `dateFormats` option, an instructor booking button (`instructor.booking`), and the document contents list after the page on a phone. The rubric's Due column now writes "Fri, Oct 23, 12:00PM" instead of "Friday, October 23, 2026, 12:00PM", so a due date stays on two lines in a narrow column; `<table-rubric date-style="full">` keeps the long form. `<instructor>` renders a button from `instructor.booking` (`{ url, label }`) as the last line of the panel, in both variants, with the new `.cta-button` style. Below 900px the document layout's Contents list follows the page instead of coming first, so the h1 is the first thing on a phone. A `.separators.print-only` row is hidden on screen, and every link directly inside a `.table-light` cell is a 44px target, not only a lone one. (📝 [#38](https://github.com/allonsy-studio/course-kit/pull/38))

  **To upgrade:** A course that overrides `instructor.webc` only to add `<book-appointment>` sets `instructor.booking` and deletes the override; one that overrides `table-rubric.webc` takes the short Due column from the kit's copy. See [docs/migrating/0.4.0.md](https://github.com/allonsy-studio/course-kit/blob/main/docs/migrating/0.4.0.md).

## 0.3.0

📅 _Released 16 November 2026_

### Minor Changes

- ✨ Remove the eyebrow that repeated the masthead's term and course code from the glossary, schedule, practice worksheet and lesson plans pages. The worksheet keeps its own `eyebrow` label when it sets one. The syllabus's print-only line stays, because the masthead does not print. The copy key `glossary.glossary` is gone. (📝 [#37](https://github.com/allonsy-studio/course-kit/pull/37))

  **To upgrade:** A course that overrides the glossary, `schedule-overview`, `practice-worksheet` or `layouts/lesson.webc` removes its term and course code eyebrow, and one that sets `glossary.glossary` in `strings.json` deletes it. See [docs/migrating/0.3.0.md](https://github.com/allonsy-studio/course-kit/blob/main/docs/migrating/0.3.0.md).

- ♻️ Every page follows the system's light or dark setting, with nothing to override it. The slide deck loses its theme button, its `T` shortcut and the choice it saved in `localStorage`, and the `theme-restore.js` script that applied it goes too. The site, worksheets and notes already followed the system, so nothing changes there. The `deck.cycleColorTheme` copy key is gone with the button. (📝 [#35](https://github.com/allonsy-studio/course-kit/pull/35))

  **To upgrade:** A course that overrides `deck.cycleColorTheme` in `strings.json` must delete that entry, or the build stops with "is not a copy key". A course that copied `deck.webc` or `theme-restore.js` to keep them can delete the copy. A browser keeps its old `theme` entry in `localStorage`; nothing reads it any more.

- ✨ Set the header menu in two columns when it has more than 3 links, so a long menu keeps the header short instead of making it tall. It is on by default, which changes the header of every site with a menu that long; fix it either way with `"navColumns": 1` or `2` in `course.json`, or `nav-columns` on `<masthead>`. The instructor's Contact link counts toward the 3. (📝 [#34](https://github.com/allonsy-studio/course-kit/pull/34))

  **To upgrade:** A site with more than 3 menu links gains two columns; set `"navColumns": 1` to keep a single stack. A course that overrode `nav-links.webc` or `masthead.webc` only to set the menu in two columns can delete the override.

- ✨ Rework the schedule page's "Jump to" row. It drops the Today link, underlines the month on screen as the page scrolls (`aria-current="location"`), carries the Hide past weeks toggle and its status at its end, and is pinned to the top from 640px wide (static below, where it would fill a phone). The key above the weeks no longer prints "graded" after the Test, Graded and Reading check chips; Practice still says "not graded". The copy key `schedule.graded` is gone. (📝 [#37](https://github.com/allonsy-studio/course-kit/pull/37))

  **To upgrade:** A course that overrides `schedule-overview` or `schedule-weeks` removes its Today link, moves the toggle (`data-schedule-tools`, `data-hide-past`, `data-schedule-status`) into the row and drops the toolbar over the weeks, and adds the month mark; a course that sets `schedule.graded` in `strings.json` deletes it. See [docs/migrating/0.3.0.md](https://github.com/allonsy-studio/course-kit/blob/main/docs/migrating/0.3.0.md).

### Patch Changes

- 🐛 Stop printing the `CSSNANO_INSTALLED_PRESET` warning on every build: the minifier now gets the advanced preset as an imported function, not by name. (📝 [#37](https://github.com/allonsy-studio/course-kit/pull/37))

  **To upgrade:** None.

- 🐛 Put the page first and the contents list after it in the document layout's source, so a screen reader reaches the page's h1 before the navigation. The grid still shows the contents beside the page, or above it on a narrow screen. (📝 [#37](https://github.com/allonsy-studio/course-kit/pull/37))

  **To upgrade:** A course that overrides `layouts/document.webc` takes the new order from the kit's copy, and a course stylesheet that selected `.doc-contents + .content-column` selects `.content-column + .doc-contents` now. See [docs/migrating/0.3.0.md](https://github.com/allonsy-studio/course-kit/blob/main/docs/migrating/0.3.0.md).

- 🐛 Make `<download-button>` read only a string as its `url`, so a page that does not give one can no longer print Eleventy's `url` filter as the link, and show no link at all when there is no file. (📝 [#37](https://github.com/allonsy-studio/course-kit/pull/37))

  **To upgrade:** None. Call it as `<download-button :@url="$data.demo.download">`; see docs/components-reference.md.

- 🐛 Treat a `lessonDemos` that is not a list as no demos. Eleventy passes a computed key as the string "" while it scans a page's dependencies, which made the lesson pages fail unless a course defined `lessonDemos: []`. `lessonDemos` is now documented. (📝 [#37](https://github.com/allonsy-studio/course-kit/pull/37))

  **To upgrade:** None. A course can delete its `lessonDemos: []` workaround.

- 🐛 Fix the printed syllabus and the syllabus PDF: the `@page` margins now match the PDF's, so the page footer no longer prints over the last line; paragraphs, list items and definitions use the full width of the page (the on-screen 68ch reading cap is lifted in print); and headings and run-in labels print in the hosted text face instead of whichever serif the build machine has. `yarn check:pdf` checks a built PDF. (📝 [#37](https://github.com/allonsy-studio/course-kit/pull/37))

  **To upgrade:** None. A course whose own print stylesheet sets `@page` margins keeps them.

- ✨ Add the `institution.sourceUrl` option: a web address that, when set, adds an "Open source" link to every page's footer (the `nav.openSource` copy key). It is off by default, so nothing changes until a course sets it. (📝 [#37](https://github.com/allonsy-studio/course-kit/pull/37))

  **To upgrade:** None. A course that added its own footer link to a repository sets `institution: { sourceUrl }` and deletes it. See [docs/migrating/0.3.0.md](https://github.com/allonsy-studio/course-kit/blob/main/docs/migrating/0.3.0.md).

- 🐛 Make three more kinds of link 44px targets (WCAG 2.5.5): a link that is a whole cell of a `.table-light` table (the practice index, a course's demo listing), a link that is a whole paragraph of a disclosure (a policy's full-text link), and the footer's course name, which also reads as one run of text again ("CS101: Introduction…") instead of breaking at each span. (📝 [#37](https://github.com/allonsy-studio/course-kit/pull/37))

  **To upgrade:** None.

- 🐛 Make the kit's own navigation links 44px targets (WCAG 2.5.5): the home band's Coming up links, the This week card's week and reading links, the document layout's Contents rail, the lesson plan's outline, rail and previous/next/all-lessons links, and the lesson index's links, which are now a list per row. (📝 [#37](https://github.com/allonsy-studio/course-kit/pull/37))

  **To upgrade:** None. A course that overrides `layouts/lesson.webc` takes the list markup from the kit's copy. See [docs/migrating/0.3.0.md](https://github.com/allonsy-studio/course-kit/blob/main/docs/migrating/0.3.0.md).

- 📝 Add `order` to the worksheet schema: the number `<practice-index>` sorts the Practice page by, which the schema was missing. (📝 [#37](https://github.com/allonsy-studio/course-kit/pull/37))

  **To upgrade:** None.

## 0.2.0

📅 _Released 16 November 2026_

### Minor Changes

- ✨ Show a contents list in the syllabus: a row of links above it, and from 1100px a sticky column beside it that marks the part on screen. It is on by default, which changes the layout of every site's syllabus; leave it out with `"syllabusContents": false` in `course.json` or `<syllabus contents="false">`. (📝 [#32](https://github.com/allonsy-studio/course-kit/pull/32))

  **To upgrade:** A course that overrides `syllabus.webc` only for the contents list can delete the override and its `syllabusExtra` copy keys. See [docs/migrating/0.2.0.md](https://github.com/allonsy-studio/course-kit/blob/main/docs/migrating/0.2.0.md).

### Patch Changes

- ✨ Show the instructor's email, message link and blog as icon links in the corner of the panel, with `"contactLinks": "icons"` in `instructor.json` or `contact-links="icons"` on `<instructor>`. It is off by default, so nothing changes until a course turns it on. (📝 [#32](https://github.com/allonsy-studio/course-kit/pull/32))

  **To upgrade:** None. A course that overrides `instructor.webc` only for these icons can delete the override; see [docs/migrating/0.2.0.md](https://github.com/allonsy-studio/course-kit/blob/main/docs/migrating/0.2.0.md).

- 🐛 Stop exposing `$schema` from data files to templates. A loop over `scale`, `policies` or any other JSON data object no longer yields a `$schema` entry; editors still read the key to validate the file. (📝 [#32](https://github.com/allonsy-studio/course-kit/pull/32))

  **To upgrade:** None. A page that skips the `$schema` key by hand can drop that check.

## 0.1.1

📅 _Released 16 November 2026_

### Patch Changes

- 📝 Point the install instructions at the published package: `npm install @allons-y/course-kit`, pinned with `~0.1.0`, and Node 24 or later. (📝 [#30](https://github.com/allonsy-studio/course-kit/pull/30))

## 0.1.0

📅 _Released 13 November 2026_

### Minor Changes

- ✨ Adopt the Course Reader palette, code block and screen patterns, and bring every component to WCAG 2.2 AAA. The markup, class names, data attributes, copy keys and script behavior now match the two course sites, so a course can drop its local copy of a component and take the kit's. (📝 [#26](https://github.com/allonsy-studio/course-kit/pull/26))

  **To upgrade:** Set `institution.timezone`, move wording changes to `_data/strings.json`, and check any color override at 7:1. The full list of breaking changes and steps is in [docs/migrating/0.1.0.md](https://github.com/allonsy-studio/course-kit/blob/main/docs/migrating/0.1.0.md).

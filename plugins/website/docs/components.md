# Components

WebC components in `components/`, in three folders. Component names are global, so a folder is for people: a course overrides a component by file name, whatever folder the package keeps it in.

| Folder | Rule |
|---|---|
| `ui/` | Props and slots only. Never reads `$data`. Reusable on any page. |
| `practice/` | The worksheet's question widgets. They read the prepared `q` and `$data.worksheet.copy`. A worksheet's answers are graded, saved and restored in the browser by `practice.js`. |

A worksheet page uses the `worksheet` layout, which has the site's masthead and footer like any page. Add `?embed` to its address to hide them and show a Download for your LMS button: it saves the page as one self-contained HTML file, made in the browser, so it needs no build step. The page already carries its styles, fonts and scripts, so the file drops the site chrome and makes links absolute against the address it was opened from. Open the page from the published site to get links to the published site. After See results, the Results panel lists the correct count for each section, and the button reads Hide results while the panel shows.
| `site/` | Sections of a course site. They read `site`, `term`, `course`, `lessons` and the other globals. |

Every component also needs an example in the [preview](preview.md): `preview/stories/<folder>/<name>.stories.js`.

**Question kinds register themselves.** `practice.js` keeps the delegated listeners, saved answers, tally, results and question list, and grades nothing itself. Each kind's component carries a script that sets `window.ckPractice.kinds[kind] = { grade(question, key, id, helpers), enhance?(question, helpers) }` (`choice-list`, `practice-match`, `practice-fill`, `practice-tree` as a fill, `practice-grid`, `practice-judge`; `selfcheck` has none and is left to the student). The core reads the registry when it needs it and again once the page has loaded, so script order does not matter. A new kind is a component and its script, with no change to `practice.js`.

**Two ways to give a list.** `assigned-list`, `link-list`, `card-list` (its `cards` slot) and `nav-links` take their data as a prop, or the same list as a `<ul>` or `<dl>` in a slot. The prop wins when it has items; when it is missing or empty the slot is rendered, so the list shows if the data does not load. See the [backlog](backlog.md) for the components that do not yet.

**Contributor rules.** A new or changed component meets WCAG 2.2 AAA and ships with what the [definition of done](accessibility.md#definition-of-done-for-a-component) lists: copy keys, roles and states, focus order, forced-colors and reduced-motion rules, 44px targets, a story for every variant, and a test. Two rules are easy to miss: **every variant is demoed** (each `options` value, each boolean on and off, a long title, a missing optional field), and **a prop that takes a list or an object also accepts semantic markup** in the default slot (`<dl>`, `<ul>`, `<table>`) that reads well with no styles or script. A prop with a camelCase name is written kebab-case in an attribute (`dueOn` is `@due-on`), because HTML lowercases attribute names and `@dueOn` would arrive as `dueon`. A boolean prop is set by a bare `@name`, which WebC passes as an empty string, so test it as "present and not `false`", never as truthy.

`yarn test` holds the rules: every component opens with a JSDoc header in a `<script webc:setup>` (the props and slots it takes), `ui/` does not read `$data`, a component's CSS has no color literals, and nothing sits outside the three folders.

## Building blocks

Pages compose these instead of repeating their markup.

| Component | What it is |
|---|---|
| `<arrow-link href>` | A link with a trailing arrow. The label is the slot. |
| `<week-block number label dates level>` | A bordered week with a tinted header band. The slot is its body. |
| `<meeting-card :meeting>` | One meeting row: the date beside the slot. Slot `when` adds lines under the date. |
| `<meeting-decks :meeting slidesLabel addendumLabel>` | A meeting's Slides and Addendum links. |
| `<assigned-list label items dueOn chips kinds>` | A labelled list of readings or deadlines with their due labels; with `chips`, a `.chip` for each item's `kind`. |
| `<link-section title items empty>` | A heading and a list of links, each with an optional note. |
| `<today-marker>` / `<today-link label>` | Flag today's meeting, and the button that jumps to it. |

`<schedule-weeks>`, `<demo-weeks>`, `<slide-timetable>` and `<schedule-overview>` build their data from the page (`lessons`, `schedule`, `collections.deck`, `demos`) when called with no props, so a page is one tag: `<schedule-weeks></schedule-weeks>`. Pass `:@weeks`, `:@timetable` or `:@groups` to override.

### Marking today

A component that lists meetings renders `<today-marker>` once, puts `data-today-host="meetings"` (a list) or `"timetable"` (a grid) on its root, and puts `data-date` on what it lists. `data-today-scope` marks the element that carries the highlight when it is not the dated element itself. The script reads the campus date from `<html data-timezone>`.

### Wording

`ui/` components take their strings as props (`label`, `slidesLabel`, a `copy` table) and a `site/` component passes them from `$data.copy`. Every other string is a copy key: see [Changing the wording](configuration.md#changing-the-wording). Components and scripts hold no student-facing English.

**Scripts.** `assets/scripts/` holds behavior that is not tied to one component, named for what it does (`copy.js`, `email.js`, `deck.js`). A script that serves one component lives in that component's `.webc`, in a `<script>` tag: WebC hoists it into the page's `js` bundle once however often the component appears, so it wraps its code in a function and keeps no top-level names (bundled scripts share one module scope).

### The home band and the schedule

`<course-now>` is the home page's opening band: the next class (labelled "Today's class", "Next class" or, before the term, "First class") with a "See the week" link to its week on the schedule, what is due soon (date first), and one bar per week. It builds its weeks from the page (`:@weeks` and `scheduleUrl` are optional), carries its data as JSON in the page, and stays hidden until its script has judged "today" in the campus zone. The deadlines come from the `courseDeadlines` filter: every dated item of a meeting, every dated reading, every `Test n` meeting and the final exam.

`<schedule-weeks>` renders every week as `section.week`, one `li.meeting` per class, a "This week" card, a key to the chips above the first week and one "Hide past weeks" button, drawn as a switch (`aria-pressed` carries the state; it is not saved). Each item with a kind sets `--context` (`test`, `graded`, `reading`, `practice`) and holds a shared `.chip` (see [Chips](#chips)).

### The switch

`.switch` is one pill track of two to four options, styled in the base stylesheet. Group by is a `fieldset.switch[data-switch="radio"]` of native radios; Review / Flashcards is a `div.switch[data-switch="tabs"]` with a roving tabindex. The selected option is `:has(:checked)` or `[aria-selected="true"]`.

### Buttons

`.button` is the action pill, styled in the base stylesheet: an accent fill on an `<a href>` or a `<button>`, 44px tall. Add `data-variant="secondary"` for the outlined pill beside a primary action. `<download-button>`, `<today-link>`, `<check-controls>` and the booking link use it. The preview's Shared styles group shows every variant.

### Letter badge

`.letter` is a choice's or bank entry's letter in a small mono tile, styled in the base stylesheet. `<choice-list>`, `<practice-match>` and the worksheet's answer key use it.

### Labels

`.eyebrow` is the small-caps label (semi-bold, `--font-size-6`, 0.08em letter-spacing), styled in the base stylesheet with the other labels it matches. `<eyebrow>` renders one.

### Chips

`.chip` is the small pill that names a kind or a status, styled in the base stylesheet. The chip's parent sets its color with a custom property, which the chip reads with a style query:

- `--context: test`, `reading` or `meeting` tints it with that tag hue; `practice` dashes it (not graded); `graded` and anything else is the neutral outline.
- `--tone: success`, `error`, `warning` or `muted` colors a status; warning and muted are dashed (not counted).

```html
<li style="--context: test">Test 1 <span class="chip">Test</span></li>
```

The schedule's due chips, `<assigned-list chips>`, the glossary's tags and filter chips, the worksheet's results and its "not graded" note use it.

### Status card

`.callout` is the status card, styled in the base stylesheet: a 4px edge on the inline-start side and a 10% wash of the edge color, square on the edge side and rounded (`--radius-card`, 12px) on the others. Its parent sets the color with `--tone`, which the card reads with a style query:

- `success`, `warning` or `error` colors the edge and wash, and sets `--callout-ink`, a 7:1 color for status text inside.
- `muted` is the neutral card. With no tone, it's the accent color.

```html
<div class="callout-tone" style="--tone: warning"><div class="callout">…</div></div>
```

`.callout-tone` has `display: contents`, so the wrapper adds no box. `<callout>` renders one from its `type`. Each worksheet question sets `--tone` on itself around its card: muted until it's checked, and dashed when partial. Slides keep their own callout in the deck stylesheet.

### Navigation

The top menu is Syllabus (the home page, labeled `copy.nav.syllabus`), then every page with an `eleventyNavigation` that has not set `menu: false`, in `order`: Schedule 3, Slides 4, Practice 5, Glossary 6, Projects 7, Demos 8. A page that other pages name as their `eleventyNavigation.parent` is a group: the menu shows its link as a small label with its children under it, in the second column of the header, and the page itself is where the label goes. The footer lists every page, `menu: false` ones and the instructor's Lesson Plans (9) included, with a group's children after it in one flat list. `<practice-index>` lists `collections.practice` for the Practice page.

## The lesson page

`glue/lesson-day.data.js` computes `lessonDecks` and `lessonMaterials` with `eleventyComputed`, so `lesson-detail` loops over ready sections and calls no filters. The shaping is in `lib/lesson-materials.js`, which has unit tests. A course that runs demos supplies `lessonDemos` for each lesson page (a list of `{ title, slug, description }`, linked as `/demo/<slug>/`); without it the "Demos from this meeting" section is left out, and a value that is not a list counts as none.

## The glossary

`glossary` is the page. `glossary-panel` wraps the static list and carries the stylesheet, which also styles what the script builds. `glossary-entry` is one term. The script at the foot of `glossary-panel.webc` defines `<glossary-app>`, which mounts on its own element. The tag hues are the `tag-test`, `tag-reading` and `tag-meeting` theme tokens; each chip's tints derive from its hue (see [Chips](#chips)).

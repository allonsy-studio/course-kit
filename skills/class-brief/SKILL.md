---
name: class-brief
description: Brief an instructor on tomorrow's class for a course built on the course kit, written to be heard while driving. Covers what the lesson does, how to teach the hard parts to beginners with metaphors and board sketches, what carried over from last class, and what students have due. Use when asked for a pre-class brief, or from a scheduled evening task. Runs unattended and changes nothing in the course repo.
---

# Class brief

The evening before class, read tomorrow's deck, the taught log and the lesson calendar, and send the instructor a colleague's briefing. Assume they have not read the deck, or read it weeks ago, and may not have written it. They listen to the brief on the way in, so most of it is written to be heard.

The sources are the slides, the taught log and the calendar. Decks may not carry speaker notes: do not look for `::: notes` blocks, do not say they are missing, and never suggest adding them. This brief takes their place.

## The rules

1. **Unattended.** Ask nothing while running. Collect questions and suggested changes for the final message (step 7).
2. **Read only.** Never change anything in a course repo. Propose changes in the final message.
3. **Facts come from the repo.** Dates, deadlines, file names, week and day numbers and what the deck covers come only from steps 3 and 4. Never invent a deadline or a test. When a source is unclear, say "check this before class".
4. **Teaching guidance is yours.** Metaphors, sketches and error patterns are the point of the brief. Keep them grounded in what the deck covers.
5. **No student records.** Never put a student's name, grade or ID in the brief or the final message, even when the repo shows one.
6. **One brief per course that meets, then one final message.** Failure paths in steps 1 to 4 send only their one line.

## Settings

The skill reads the same teaching settings as the other instructor skills; see [teaching settings](../teaching-config.md). A local run reads the file at `$COURSE_KIT_TEACHING` (default `~/.config/course-kit/teaching.json`). A cloud run has no such file, so its prompt pastes the same JSON. It uses:

| Key | Use |
|---|---|
| `courses[].code` | The course, as the instructor says it (`CS-101`). |
| `courses[].repo` | `owner/name` of the course repo. |
| `courses[].deckUrl` | Optional. A deck address with `{week}` and `{day}`. Default: the repo's GitHub Pages address plus `/slides/week-{week}-day-{day}/`. |
| `courses[].classBrief.emailTo` | Optional. Where to email the brief, through the mail connector the run has. Without it, the brief goes in the final message. |
| `timezone` | Only when the course's `eleventy.config.js` sets no `institution.timezone`. |

Everything else comes from the course repo: the code and name from `course.json`, the meeting days, time and room from `schedule.json` (`meetings.room`), the term, holidays and substitution days from `dates.json`. Never put a personal address in a course repo.

## Steps

### 1. Find the course repos

For each course in the settings:

1. Get a clone of `repo` on its default branch. In a cloud session the repos are usually private: attach each with the session's repository tool (read access) and clone it with a generous timeout (about 10 minutes); never use raw GitHub URLs or a web fetch. Then fetch every branch, so step 4 can find an unmerged deck: `git fetch --depth=1 origin '+refs/heads/*:refs/remotes/origin/*'`.
2. Install: `corepack enable`, then `PUPPETEER_SKIP_DOWNLOAD=1 yarn install --immutable`. Warnings are fine.
3. If the repo can't be reached or installed, and the course might meet tomorrow, send one line: "<Course> may meet tomorrow (<date>) but I couldn't reach the course repo (<reason>)." Skip that course.

### 2. Work out tomorrow, in the course's time zone

From the clone's root:

```sh
node node_modules/@allons-y/course-kit/skills/class-brief/scripts/context.js --repo . > brief-context.json
```

Never take the date from a UTC clock: an evening run is already tomorrow in UTC. The script judges the date in the course's time zone (`institution.timezone`, or `--timezone`), and treats a run before 4 AM as delayed past midnight, so "today" is the evening before. It prints `today`, `tomorrow`, `lateRun` and a `status`:

| `status` | Do |
|---|---|
| `no-meeting` | The course doesn't meet tomorrow. Send nothing for it. |
| `no-class` | Send "No <course> class tomorrow (<lesson.noClass>)." and skip it. |
| `no-entry` | Tomorrow is a meeting day but the calendar has no entry. Send "<Course> meets tomorrow (<date>) but the lesson calendar has no entry for it. Check the course repo." and skip it. |
| `class` | Write the brief. |

If no course has `class`, and none failed, send nothing at all and stop.

### 3. Read the calendar

For a `class` course, the context holds:

- `lesson`: tomorrow's entry. Use its `week` and `day` exactly; never calculate them. `time` and `room` are the meeting's. When `substitution` is set, the brief's opening says "This class runs on a <substitution> schedule."
- `deck`, `previous`, `next`: each meeting's deck path, `title`, `draft`, `addendum`, `topics` and `url`. `missing: true` means the deck is not on the default branch.
- `window`: every calendar entry in the next 21 days, with `topics`, `testWeek`, `due` (graded work and project milestones, each with `due` and `dueTime`) and `meetingReadings` (a reading with a `check` is a reading check).
- `deadlines.students`: `dates.json` deadlines for students in the window, such as the withdraw date. `deadlines.finalExam`: the exam slot from `schedule.json`.

### 4. Read the sources

1. **Tomorrow's deck** (`deck.path`, and `deck.addendum` when set). Read the slide content only. If `deck.missing`, look on the other branches: `git log --remotes --format='%cs %D' -- <path>`, and if that shows nothing, `git ls-tree -r --name-only <branch> content/slides/` for each `origin/*` branch. Read the newest copy with `git show <branch>:<path>`, and open the brief with "Tomorrow's deck is on the unmerged branch <branch>, not the default branch." If there is no copy anywhere, send one line saying so and skip the course. When `deck.draft` is true, say so in the opening.
2. **The previous and next decks' titles**, from the context. When the next deck doesn't exist yet, use its `topics`.
3. **The taught log**, `content/lessons/taught-log.md`. Take the most recent entry dated before tomorrow whose Status starts with `taught` (for example `taught`, `taught · unverified` or `taught · confirmed <date>`). Pull what is under "Didn't land" and "They already knew", and anything cut, parked or not reached. Ignore entries still `planned`. With no log, there is no carryover.
4. **Deadlines**, from these sources only: the `window` (tests, every `due` item, every `meetingReadings` item with a `due` date), `deadlines.students` and `deadlines.finalExam`. Do not read reading-check question banks or answer keys. The run can't see the LMS, so the brief says once: "The LMS wasn't checked; these dates come from the course repo." Name the LMS when the settings or `institution.lms` give one.

### 5. Think before writing

Work out:

- The one idea a student must leave with, in one sentence.
- How the lesson unfolds: the deck's main movements (opening, instruction, practice or lab, wrap-up), what students do with their hands, and anything graded in class.
- Why it comes now: what it needs from the previous class and what the next class needs from it.
- The 2 to 4 concepts that carry the lesson, ranked by how likely a first-time learner is to struggle, and the typical error for each, stated as a pattern of error, not a claim about what students think.
- For each concept, one simple board sketch (boxes, arrows, a table, a timeline).

### 6. Write and deliver the brief

Subject: "<Course> brief: <Weekday>, <Month> <D>" (for example "CS-101 brief: Thursday, September 3"). Plain text, no markdown. When `classBrief.emailTo` is set, send one email to it through the mail connector, as a note to self; otherwise it goes in the final message. Three parts, in this order.

#### Part 1: the spoken script (700 to 1,000 words)

Read aloud while the instructor drives. Write it the way a colleague talks:

- Second person, plain, direct, calm. Short sentences.
- No headers, bullets, bold, symbols, links or URLs. Use spoken transitions ("Now, deadlines.", "Next, the hard parts.").
- Never read code aloud. Say what it does ("a loop that adds each price to a running total").
- Dates and times as they are said: "Thursday, September 3, at 10 AM".

Cover, in order:

1. **Opening.** The course, tomorrow's weekday and date, the time, the room (when `room` is set), the week and day, and the topic. Put any warning from steps 2 to 4 here (unmerged branch, draft deck, substitution schedule).
2. **The lesson in brief.** Four to six sentences for someone who hasn't seen the deck: what it covers, how class runs from start to finish, what students do during practice, anything graded before they leave, and where it sits between last class (<previous title>) and next class (<next title>). End with the one idea students must leave with.
3. **Deadlines and tests.** Everything due in the next 21 days, soonest first, with weekday and date. Say "test", "exam" or "graded in class" for those. For anything due within two days of tomorrow's class, say "coming up soon" first: students will likely ask. If nothing is due, say "Nothing is due in the next three weeks" and name the sources checked.
4. **How to teach the hard parts.** For each core concept: what it is, in one or two plain sentences. A framing to try: an everyday comparison that fits a true beginner, and one line on where it breaks down. The common stumble: the typical error, and a quick way to surface it in class (a question to ask, an example to predict, a deliberate bug to fix), in words. Say that a board sketch for each is at the bottom.
   Metaphors are original, concrete and accurate. Prefer daily life (kitchens, mail, libraries, forms, receipts, filing cabinets) to other technical fields. Never use one that teaches something false about how the code works.
5. **Carryover from last class.** From the taught log: what didn't land, what they already knew, anything cut or parked, and one sentence on where tomorrow's deck gives a natural spot to pick it up. If nothing, say "Nothing carried over from last class."
6. **Before you walk in.** Up to five things to have ready that the deck names (demos, files, repos, setup), in words. Their links go in part 2.

#### Part 2: links for the start of class

A line reading "Links for the start of class", then one link per line with a short label: the deck (`deck.url`, or `deckUrl` from the settings) first, then any repo, demo, starter file or page the deck names for use in class. Don't fetch them.

#### Part 3: at the board

A line reading "At the board", then one short block per core concept: its name, then two to four plain sentences on what to draw and how to label it, so it can be drawn from memory ("Draw three boxes in a row labeled name, age, email. Under them draw one row of values. Circle the row and label it one record.").

### 7. The final message

After the briefs are delivered, send one message (and make it your final reply):

- One line per brief: "<Course> brief for <Weekday>, <Month> <D> emailed." If a send failed, say why and paste that brief in full instead. Without `emailTo`, the brief itself goes here.
- A section "Questions and suggested changes": questions you couldn't resolve, "check this before class" items, and changes you'd propose to the course repo (a deadline two sources disagree on, a missing deck). Never propose speaker notes. If there are none, write "None."

## Style

- Anything the instructor might say aloud stays neutral: no "the scariest thing", no claims about what students think or feel.
- Summarize the deck; don't walk it slide by slide or give minute timings.
- No em dashes; use colons, commas, semicolons or periods. US spelling.
- No closing line, sign-off or attribution footer in the brief or the final message.

## If something fails

| Message | Meaning |
|---|---|
| `institution.timezone is not set` | A warning, not a failure: the run used UTC. Say so once in the final message. The fix is `institution.timezone` in the course's `eleventy.config.js`, or `--timezone` from the settings' `timezone`. |
| `course.json says the term is …` | `course.json`'s term isn't in `dates.json`. Report it in the final message; don't fix it. |
| `Cannot find module …/skills/class-brief/…` | The course's kit predates this skill. Propose updating `@allons-y/course-kit` in the final message, and read the skill from the kit's repo for this run. |

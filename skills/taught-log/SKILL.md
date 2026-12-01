---
name: taught-log
description: Record each class meeting in a course's taught log, ask the instructor what landed, and draft a class summary for students from the answer, ready to post or email. Use when asked to update a taught log, or as a once-a-weekday scheduled task after class for courses built on the course kit. Never publishes anything to students.
---

# Taught log

Runs once each weekday, after the day's last class. For each course that met today it:

1. records the meeting in the course's taught log as taught but unverified, on a branch;
2. asks the instructor one question: what did not land, what students already knew, where they stopped, what students should do next;
3. on a reply, records it as confirmed and drafts a class summary the instructor can post or email;
4. with no reply after about a day, commits the unverified entry anyway.

Every change goes through a pull request. Nothing reaches students unless the instructor sends it.

## The rules

1. **The course's own calendar decides whether class met.** Never count meetings or guess a week and day. `scripts/today.js` builds the calendar from the course's `_data` (term dates, holidays, substitution days, meeting days) and says.
2. **Match the log that is there.** Each course's log has its own fields. Read the top of the file and its last three entries and copy their shape exactly. Never carry a format from one course to another.
3. **The instructor's words go in as written.** Do not rephrase, expand or interpret them. The one change: if the reply names a student, write "a student" instead, and say so in your reply.
4. **Never commit to `main`.** One branch per day: `taught-log/<YYYY-MM-DD>`.
5. **Never post, email or send the class summary.** Give the instructor the text.
6. **FERPA.** No student names, grades or IDs in the log, the pull request, the class summary or any message.
7. **Do the steps in order, and add none.** Leave a step out only where a step says to stop or skip ahead. Ask one question per class, never a second.

## Settings

Read the [teaching config](../teaching-config.md) first. This skill uses `timezone`, and for each course `code`, `repo`, `folder`, `deckUrl`, plus its own `taughtLog` key:

| `taughtLog` key | Default | What it is |
|---|---|---|
| `file` | `content/lessons/taught-log.md` | The taught log, from the repository root. |
| `priorCourses` | none | Courses students may have taken first, such as `AP CSP`. Adds "or anything they already knew from …" to the question, and makes **They already knew** the field to record word for word. |
| `askMessage` | see [step 7](#7-ask-the-instructor-then-schedule-the-commit) | The whole question, to replace the default. |
| `commitAuthor` | the checkout's git identity | `Name <email>` to author commits as. |
| `summaryExample` | [the reference example](reference/class-summary.md#example) | A path, in the private config's folder, to a summary the instructor wrote, for shape and voice. Local runs only; a cloud run uses the reference example. |
| `enabled` | `true` | `false` skips the course. |

Below, COURSE is one entry in `courses`, CODE its `code`, and LOG its `taughtLog.file`.

## Steps

### 1. Rule out the weekend

Use the config's `timezone`; if it has none, use `institution.timezone` from the first enabled course's `eleventy.config.js` (read it on GitHub, or after step 2 for that course). If neither is set, skip this step: step 3 still stops for a weekend. Run `TZ=<zone> date '+%A'`. Never use UTC's date. On Saturday or Sunday, stop and send nothing.

Then do steps 2 to 9 once for each enabled course, one course at a time. Each course's TODAY comes from step 3, in that course's own time zone.

### 2. Open the repository

The repository is usually private, so a raw URL or a plain web fetch fails.

1. Use COURSE's `folder` on the instructor's computer when it can be reached. Update `main` there (`git fetch`, then `git pull` on `main`).
2. Otherwise clone `repo` with the access the session has.
3. If neither works, send `CODE: I couldn't reach the course repository (<what failed>), so the taught log was not updated.` and go to the next course.
4. Install from the repository root: `corepack enable`, then `PUPPETEER_SKIP_DOWNLOAD=1 yarn install --immutable`. Warnings are fine. The calendar script and `yarn lint` need it.

KIT below is `node_modules/@allons-y/course-kit`.

### 3. Decide whether class met

```sh
node KIT/skills/taught-log/scripts/today.js --timezone <the config's timezone>
```

Leave `--timezone` off when the config has none. The script judges the day in `institution.timezone` from the course's `eleventy.config.js`, falls back to `--timezone`, and uses UTC when neither is set. In that case it prints a warning on stderr: keep going, and put `CODE: <warning>` on its own line at the top of your next message to the instructor. Its `date` is TODAY for the rest of the steps. It prints JSON with a `status`:

| `status` | What to do |
|---|---|
| `met` | Continue. `lesson` holds `week`, `day`, `weekday`, `topics`, `meetingReadings`, `due`, `substitution`. |
| `missing` | Today is a meeting day in the term but the schedule has no entry. Send `CODE: today (<TODAY>) isn't in the lesson calendar, so I didn't touch the taught log.` and go to the next course. |
| `no-class`, `not-meeting-day`, `outside-term` | Stop for this course. Send nothing, create nothing. `reason` names a holiday or substitution day. |

Copy `lesson.week` and `lesson.day` exactly. The output also has `next` (the next meeting) and `dueBy` (everything due on or before it), for the class summary.

If the script fails to load the kit, run the install from step 2 once and try again.

### 4. Make the branch

1. Run `git branch --list taught-log/<TODAY>` and `git ls-remote --heads origin taught-log/<TODAY>`. If either shows the branch, an earlier run has today: stop for this course and send nothing.
2. From `main`, create `taught-log/<TODAY>`. Every commit goes on it.

### 5. Update the log

Open LOG and read its top (any "entry format" section there is canonical) and its last three entries. Learn from them: the heading shape, the fields and their order, the `**Label:**` style, blank lines, the empty-field mark (often `—`), and how the file writes the two states in [log formats](reference/log-formats.md): UNVERIFIED (taught, not yet confirmed) and CONFIRMED (taught, confirmed on a date).

Then do one of these:

- **A.** Today has an entry whose status is `planned`: set it to UNVERIFIED. Change nothing else.
- **B.** Today has an entry with any other status: change nothing. Skip to step 7.
- **C.** Today has no entry: append one at the bottom, UNVERIFIED, in the file's format:
  - the heading with TODAY, the week and day from step 3, and the weekday spelled as recent entries spell it;
  - the content fields (such as Concept, Covered, and any others the file uses, like an activity or lab field) from `content/slides/week-<week>-day-<day>.md` and any `-addendum.md` beside it, `::: notes` included, each as long as the same field in recent entries;
  - if there is no deck, the first content field is today's topic from the calendar followed by `(inferred from schedule; deck not found)`, and the other content fields are empty;
  - the feedback fields (such as Parked, Didn't land, They already knew) empty.

### 6. Lint

Run `yarn lint`. Fix only what your edit caused in LOG, and change no other file. If it fails for another reason, note it for the pull request. Do not commit yet.

### 7. Ask the instructor, then schedule the commit

Send `askMessage`, or this, and nothing else:

> CODE today: anything not land, or anything they already knew[ from `priorCourses`]? Which slide did you stop on, and anything students should do before next class? One line is plenty; I'll draft the class summary from it. Ignore this and I'll leave it recorded as taught as planned.

Then schedule a follow-up about 23 hours out (`send_later`, 1380 minutes, where the session has it) with: `CODE taught log follow-up: commit for <TODAY>. Proceed to step 9.` Keep its id for step 8. End the turn.

### 8. If the instructor replies before the follow-up

1. If the branch or today's uncommitted entry is gone, rebuild it as in [step 9](#9-when-the-follow-up-fires), item 2.
2. On `taught-log/<TODAY>`, in today's entry: put what did not land in the "didn't land" field and what they already knew in the "already knew" field, in the instructor's words. Leave a field alone when the reply says nothing about it. When `priorCourses` is set, record prior knowledge verbatim, not summarized.
3. Set the entry to CONFIRMED with TODAY. The slide they stopped on and any homework go in the class summary, not the log.
4. `yarn lint`; fix only what your edit caused.
5. Commit LOG alone as `docs(taught-log): confirm <TODAY>`, push the branch, and open a pull request against `main` titled `docs(taught-log): <TODAY>` with one or two plain sentences on what was recorded. Follow [commits](#commits-and-pull-requests).
6. Cancel the follow-up from step 7.
7. Draft the [class summary](reference/class-summary.md).
8. Reply as in [the reply](reference/class-summary.md#the-reply), first line `Recorded. PR opened: <PR URL>`. End the turn.

### 9. When the follow-up fires

Take CODE and the date from the follow-up message.

1. Run `git fetch origin`, then `git log --oneline origin/main..origin/taught-log/<DATE> --grep "<DATE>"`. If it lists a commit, step 8 ran. Reply `Already committed and PR open: <PR URL>. Nothing to do.` and end.
2. If the branch `taught-log/<DATE>` is missing here, or LOG on it has no uncommitted change for DATE (the session's files were cleared during the wait), rebuild the entry: do step 2, create `taught-log/<DATE>` fresh from `main` (skip step 4's check), then do steps 5 and 6. Use `today.js --date <DATE>` for the week and day in place of step 3, and DATE wherever a step says TODAY. The rebuilt entry is UNVERIFIED.
3. Read the entry: CONFIRMED commits as `docs(taught-log): confirm <DATE>`, UNVERIFIED as `docs(taught-log): record <DATE> as taught`.
4. Commit LOG alone, push, and open a pull request titled `docs(taught-log): <DATE>` saying what was recorded and whether it is confirmed or awaiting confirmation. Follow [commits](#commits-and-pull-requests).
5. Reply with one line, `Committed. PR opened: <PR URL>`, and end. No class summary: it waits for the instructor's feedback.

### 10. If the instructor replies after the pull request is open

1. If the pull request is still open, use its branch. If it was merged or closed, branch `taught-log/<DATE>-confirm` from `main`.
2. Fill the feedback fields and set CONFIRMED with DATE, as in step 8. `yarn lint`.
3. Commit as `docs(taught-log): confirm <DATE>` and push. An open pull request updates itself; otherwise open one titled `docs(taught-log): confirm <DATE>` with one sentence.
4. If step 8 did not draft a class summary for DATE, draft it. "Before next class" means before the next meeting after DATE.
5. Reply as in [the reply](reference/class-summary.md#the-reply), first line `Recorded. PR updated: <PR URL>` (or `Recorded. New PR opened: <PR URL>`). With no class summary, reply with that line only. End.

Ask no second question, and add nothing to the reply.

## Commits and pull requests

- Author commits as `commitAuthor` (`git -c user.name=… -c user.email=… commit`), or the checkout's identity.
- No `Co-authored-by`, session links, or "Generated by" lines in commits, titles or bodies.
- After pushing, read back `git log -1 --format='%an <%ae>%n%B'` and the pull request body. Fix and force-push the branch, or edit the body, if either breaks these rules.
- If the shell cannot authenticate to push, push from the instructor's computer another way the session has, such as its terminal.

## If something fails

| Message | Meaning |
|---|---|
| `Cannot find module …course-kit…` | The course is not installed. Run the install in step 2. |
| `course.json says the term is …` | The course's `course.json` `term` names a term `dates.json` lacks. Tell the instructor; change nothing. |
| `status: missing` on a day class met | `schedule.json` has fewer weeks than the term. Tell the instructor. |
| Lint fails in files you did not touch | Leave them, and say so in the pull request. |

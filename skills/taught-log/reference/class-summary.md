# Class summary

A short note telling students what happened in class, with links, so everyone leaves with the same picture. Written only after the instructor replies (steps 8 and 10), as plain text the instructor can post as an announcement or send as an email. The skill only drafts it: it never posts it, emails it, or sends it to students any other way.

## Gather the facts

Use only these. Never invent a link, deadline, reading or slide number.

- **The reply:** the slide they stopped on, anything students should do, anything to add.
- **Today's deck:** `content/slides/week-<week>-day-<day>.md` and any `-addendum.md`, `::: notes` included: the main idea, the tools, sites, starter files and demos used with their URLs, supplements it points to, and any homework or "before next class" slide.
- **Today's log entry:** its content fields.
- **The calendar:** `next` and `dueBy` from `scripts/today.js` (rerun with `--date <DATE>` for step 10): the next meeting's weekday, date and topics, its `meetingReadings` (title, link, `check`, `due`, `dueTime`), and everything due on or before it.
- Never read reading-check questions and answers kept for the instructor. Only a reading's student-facing `check` line may appear.

## Write it

Parts, in order, one paragraph each:

1. **Opening**, only when the instructor's reply says this is the first summary: "Going forward, I'm planning to post a quick summary of what we did in class along with links so that we can make sure we're walking away with the same understandings." Otherwise leave it out.
2. **Today in class we…**: the main idea in one or two plain sentences.
3. **Slides: <deck URL>**: `deckUrl` with today's week and day. Add "(we got to #<N> before we stopped for the day)" only when the reply gives a slide number.
4. **One line per tool, site, starter file or resource used in class**: its URL as the deck links it, and what it is for. Only ones in the deck or the reply.
5. **Before next class, …**: homework from the reply or the deck, the next meeting's readings and reading check, and everything due by then with weekday and date. End with a warm line naming the next meeting's weekday, such as "Looking forward to hearing all about it on Thursday!" If nothing is due, say what next class covers.
6. **P.S.** lines for supplements the deck points to, if any.

Title (the announcement title or the email subject): `<Weekday>, <Month> <D>: <topic in a few words>`, such as `Tuesday, September 15: Binary numbers`.

### Voice

- The instructor's: first person, warm, direct, short, plain. Explain any acronym the course has not taught yet.
- No em dashes; use colons, commas, semicolons or periods. US spelling.
- Nothing that presumes what students think or feel ("the scariest part"), and no hedging signposts.
- Run the humanizer skill on it if the session has one. These rules win where they disagree.
- No student names, grades or IDs.
- Leave a `[bracket]` for any fact you lack rather than guessing.

When `taughtLog.summaryExample` names a file, follow its shape and voice, not its content. Otherwise follow the example below.

### Example

```text
Going forward, I'm planning to post a quick summary of what we did in class along with links so that we can make sure we're walking away with the same understandings.
Today in class we looked at how a computer stores every number, letter and picture as binary: a pattern of ones and zeros.
Slides: https://example-college.github.io/cs101-curriculum/slides/week-4-day-1/ (we got to #18 before we stopped for the day)
We used https://www.csunplugged.org/en/topics/binary-numbers/, a set of card activities that show how counting in binary works.
To check your conversions, the starter worksheet is at https://example-college.github.io/cs101-curriculum/practice/binary-starter/. Try a few numbers by hand first, then check them.
Before next class, finish the binary worksheet and read "How Computers Store Text" (linked on the schedule), then answer its reading check by Thursday, September 17. Looking forward to hearing how it went on Thursday!
P.S. Here's the link to the powers-of-two cheat sheet: https://example-college.github.io/cs101-curriculum/practice/powers-of-two/
```

## The reply

After the first line from step 8 or 10:

- `Class summary, ready to post or email:`
- Then the title on its own line, and the full text as plain text in a code block.
- Then one line listing any `[brackets]` to fill, only if there are some.

Nothing else.

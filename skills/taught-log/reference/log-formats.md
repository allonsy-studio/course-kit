# Log formats

A taught log is a Markdown file with one entry per meeting, oldest first. Courses differ in their fields, so the file is the spec: read its top and its last three entries before each edit, and copy them. If the top has an "entry format" section, it wins over the entries.

## What every log has

- A heading per meeting: `## YYYY-MM-DD · Week <n> Day <n> · <weekday>`, then a blank line.
- Fields as `**Label:** value`, one per line, in a fixed order.
- A status, which is `planned` before the class and moves on once it is taught, or `cancelled — <reason>`.
- An empty-field mark, usually `—`.
- New entries go at the bottom. Never reorder.

## The two states

The skill writes one of two states. How a log spells them depends on its fields:

| Log has | UNVERIFIED (taught, no reply yet) | CONFIRMED (the instructor replied) |
|---|---|---|
| A status only | `**Status:** taught · unverified` | `**Status:** taught · confirmed YYYY-MM-DD` |
| A status and a **Confirmed** field | `**Status:** taught` and `**Confirmed:** —` | `**Status:** taught` and `**Confirmed:** YYYY-MM-DD` |

Never write the "status only" spelling in a log that has a **Confirmed** field, or the other way round.

## Two example shapes

A status-only log with an extra activity field:

```md
## 2026-09-15 · Week 4 Day 1 · Tuesday

**Status:** taught · unverified
**Concept:** —
**Covered:** —
**Activity:** —
**Parked:** —
**Didn't land:** —
**They already knew:** —
```

A log with a **Confirmed** field:

```md
## 2026-09-14 · Week 4 Day 1 · Monday

**Status:** taught
**Confirmed:** —
**Concept:** —
**Covered:** —
**Parked:** —
**Didn't land:** —
**They already knew:** —
```

These show the two families, not the field lists to use. Match the file.

## Fields

| Field | Filled from | When |
|---|---|---|
| Concept, Covered, and any other content field | Today's deck and its `::: notes`, or the calendar topic when there is no deck | When the entry is created |
| Parked, Didn't land, They already knew | `—` | When the entry is created |
| Didn't land, They already knew | The instructor's reply, word for word | When confirmed |

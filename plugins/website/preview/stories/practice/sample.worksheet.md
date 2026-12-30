---
title: Sample practice worksheet
description: One question of every kind, for the component preview.
eyebrow: Practice
heading: Sample worksheet
lede: One question of every kind.
---

Every question here is checked in the browser, and nothing is sent anywhere.

::: terms
- **binary** — A number system with only two digits, 0 and 1. [Week 1 slide 2](1/1#s2)
:::

## 1. Choice and match

::: choice 1.1
Which part of a computer carries out a program's instructions?

source: [Week 1 slide 2](1/1#s2)
why: The processor runs each instruction in turn; memory only holds them.

- [ ] Memory
- [x] Processor
- [ ] Keyboard
:::

::: match 1.2
Match each part to what it does.

why: Each part has one job in the input, processing and output cycle.

::: bank drag
- A. Takes information in
- B. Shows the result
:::

1. Keyboard — A
2. Screen — B
:::

## 2. Fill, grid and tree

::: fill 2.1
Complete the program so it prints 5.

```python
total = 2 + 3
print(total)
```

why: A variable holds the sum, and `print` shows it.

::: bank drag
total · print
:::

1. The variable's name — `total`
2. The function that shows it — `print`
:::

::: grid 2.2
Which column does each value belong in?

why: A whole number has no decimal point.

| Value | Whole number | Decimal |
|---|---|---|
| `7` | x | |
| `2.5` | | x |
:::

::: tree 2.3
Fill in the tree for this expression.

```python
(2 + 3) * 4
```

why: A tree shows each operation above the values it combines.

- times
  - ?`+` — the addition, done first
:::

## 3. Judge and self-check

::: legend
- A. Correct
- B. Has a bug
:::

::: judge 3.1
Does this program print 10?

verdict: B
why: `range(1, 4)` stops before 4, so it adds only 1, 2 and 3.

```python
  total = 0
! for n in range(1, 4):
      total = total + n
  print(total)
```
:::

::: selfcheck 3.2
Explain why a computer stores everything as binary.

::: reveal
- Its circuits have two states, on and off, so two digits are enough to describe them.
:::

::: check
- I mentioned the two states.
:::
:::

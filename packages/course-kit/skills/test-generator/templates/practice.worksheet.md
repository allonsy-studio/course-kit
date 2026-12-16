---
title: __TEST__ practice
description: Practice for __TEST__. Different questions, same topics and kinds of questions.
eyebrow: Practice
heading: __TEST__ practice
lede: Questions in the same shape as the test, on the same topics. Check yourself as you go.
---

<!-- Every question here is new. Reuse no test wording: `node skills/test-generator/lib/guard.js overlap <stems.json> <this file>`. -->

::: terms
- **bit** — A single binary digit, 0 or 1. [Week 2 slide 2](2/1#s2)
:::

## 1. Multiple choice

::: choice 1.1
How many different values can two bits hold together?

source: [Week 2 slide 2](2/1#s2)
why: Each bit doubles the count, so two bits give 2 × 2 = 4 values.

- [ ] 2
- [x] 4
- [ ] 8
:::

## 2. Match and fill

::: match 2.1
Match each term to its definition.

why: Each definition names one term.

::: bank
- A. The chip that carries out instructions
- B. Memory that holds what a running program is using
:::

1. CPU — A
2. RAM — B
:::

::: fill 2.2
Complete the program so it prints 0.

```python
count = 0
print(count)
```

why: A variable holds the value, and `print` shows it.

1. The variable's name — `count`
2. The function that shows it — `print`
:::

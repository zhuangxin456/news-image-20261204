[![make.fun · news-image-20261204](https://make.fun/badge/news-image-20261204.svg)](https://make.fun/bounty/news-image-20261204?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261204)
[![rank](https://make.fun/badge/news-image-20261204/zhuangxin456/news-image-20261204/rank.svg)](https://make.fun/bounty/news-image-20261204/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261204)
[![reward](https://make.fun/badge/news-image-20261204/zhuangxin456/news-image-20261204/reward.svg)](https://make.fun/bounty/news-image-20261204?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261204)

# The World In One Day — 4 December 2026

An entry for the make.fun bounty **"Sum up 4 December's world news in one
image"** (news-image-20261204).

`main.ts` is a dependency-free Node program that draws an entire newspaper
front page for Friday, 4 December 2026 — pixel by pixel, with its own
PNG encoder and a hand-made 5x7 bitmap font — and writes it to
`entry.png` in the output directory. No image files, no network, no
libraries beyond the Node standard library.

The front page:

- **Lead:** An explosion and fire at Russia's Federal Nuclear Centre in
  Sarov — the country's top nuclear weapons research site — kills five
  staff; officials say radiation levels are normal and nothing leaked.
- Moscow summons the British and French envoys over a purported
  Macron–Burnham call transcript that London and Paris call a fake.
- Iran says oil tankers struck mines in the Strait of Hormuz.
- Kyiv mourns after another night of deadly Russian strikes.
- The UN warns the strongest El Niño on record will persist well into
  next year.
- US payrolls shrink by 6,000 in November, missing forecasts.
- France returns the remains of six Indigenous people exhibited in a
  Paris "human zoo", 134 years on.
- An "also today" strip: Haiti, Venezuela, India, the EU and Meta.

Run it:

```
MAKEFUN_OUTPUT_DIR=out node main.ts
```

Output: a 1024x1024 PNG, well under the 1 MiB cap.

# Current Handoff

## Last Updated

2026-08-30

## Last Agent

Claude Code, after the four-model sweep

## Current Goal

**Read this benchmark on resources at held recall.** Matrix `e8fa9e2191a8` —
`control` against `v2` on `haiku`, `sonnet`, `opus` and `claude-fable-5`, two
tasks, three repetitions, 48 of 48 valid, $53.47, every run reconciling to what it
was billed. Three of four models hold recall exactly while cost moves up to 64%.
Recall is the column that should stand still; leading with it is why six documents
from 7 KB to 58 KB read as one band.

The measured quantity is **passes**. On the only separated trap result, tokens fall
58.5% while bytes read fall 10.8% and files read rise: cache read is 75% of the
saving and cache read is passes × context, not document size.

## What the document costs

- All 48 runs: **$29.40 without it, $24.07 with it — 18.1%**. Excluding `haiku`,
  where the saving cost half the recall, **17.3%**.
- **Two of eight model/task comparisons survive their own spread.** `opus` on the
  floor +64.3% ($0.777/$0.916/$0.828 → $0.307/$0.310/$0.284) and `fable` on the
  trap +26.8% ($4.106/$3.594/$4.732 → $2.855/$2.762/$3.480). The other six are
  smaller than three repetitions of one cell.
- The saving scales with the model's price: `opus` 18.2% and `fable` 25.7% per leg
  is $12 against $111 per hundred trap runs.
- **The document costs nothing to install.** 13,231 bytes, cache write flat at
  115.0k → 113.6k — control writes as much from files it opens itself.
- `sonnet` is dearer with it on both tasks, −7.0% and −30.1%, with thinking +46%
  and wall clock +18%. Inside the spread, so a direction, not a result.

## Withdrawn

"11 of 24 answer files never named by anyone; the 54.2% ceiling", recorded earlier
the same day. Union of what each model ever named across six trap runs: `haiku`
**21/24**, `sonnet` 12/24, `opus` 12/24, `fable` 12/24. Unreached by the arms
bought, not unreachable.

**The per-file detail may not be used to extend the Feature Model** — it is a
report of what an arm reached, which the 2026-08-28 rule forbids as an input.

## Instrument

- `--only-model` beside `--only-arm` in `sweep.mjs`: legs differ tenfold in price,
  so a four-model matrix in one command is one unstoppable purchase priced by its
  dearest leg. Per leg, `--budget` matches that leg.
- Pricing extracted to `scripts/bench/price.mjs`. It could price two of twelve cell
  kinds on this matrix, and inside the driver it was unreachable from a test.
- The sweep's progress label now carries the model; without it a multi-model matrix
  prints two different cells identically.
- Both files are outside every identity. `conditionSha256` stayed `ff473341ffbf`.

## Failures retained as evidence

Eleven rejected attempts. Ten `opus` cells died on the account's session limit —
nine free, one burned $1.77 across 46 turns with no answer. One `haiku` run ended a
37-turn, $0.376 session without ever calling `StructuredOutput`; its eleven
siblings honoured the contract and no other model failed this way in 36 cells.

## Suggested next step

`sonnet` is the counter-example worth understanding before any more documents are
bought: it is handed the answer and deliberates 46% harder. Nothing about document
layout addresses that, and it is the one model whose behaviour contradicts the
premise that system visibility reduces work.

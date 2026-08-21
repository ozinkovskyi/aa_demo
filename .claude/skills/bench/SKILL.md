---
name: bench
description: Run the AntAtlas Feature Model benchmark on trigger.dev — measures whether handing an AI agent the hand-built Feature Model helps it locate where a change belongs, compared with searching the repository alone. Use when the user asks to run the benchmark, run a sweep, add benchmark runs, re-score existing runs, or see the benchmark report. Accepts which tasks, arms, models and repetitions to run.
---

# Feature Model benchmark

Answers one question: **does giving an agent the Feature Model make it better at
finding where a change belongs than letting it search the repository itself?**

Each run starts a fresh Claude Code session inside a throwaway worktree of
trigger.dev, hands it one task, and requires it to end with a `FILES:` list.
That list is compared against a file set verified in the source. Two arms:

| arm | what the agent gets |
|---|---|
| `control` | the repository alone |
| `model` | the same repository, plus `models/trigger-dev/README.md` in the prompt |

Current state — this runs when the skill loads, and spends nothing:

!`cd "$(git rev-parse --show-toplevel)" && node scripts/bench-sweep.mjs --plan 2>&1`

## Spending rule — this one is not optional

**Every cell costs real money and the user must approve before any is spent.**

1. Run `node scripts/bench-sweep.mjs --plan …` with the parameters asked for.
2. Show the cell count, the dollar estimate and the time estimate.
3. Wait for an explicit go-ahead. Silence, or approval of something else, is not
   a go-ahead.

`--plan` never spends. Everything else does.

## Running

```
node scripts/bench-sweep.mjs [--plan] [options]

  --tasks   all | traps | <id,id>    [traps]
  --arms    control,model            [control,model]
  --models  sonnet,opus              [sonnet]
  --reps    <n>                      [2]
  --project <dir>                    [bench/trigger-dev]
  --force   rerun cells that already have a result
```

Run these from the repository root.

Map what the user says onto those flags: "everything on opus" is
`--tasks all --models opus`, "one more repetition" is `--reps 3` (already-run
cells are skipped, so this adds only the third).

**Use `run_in_background: true` for anything above about four cells.** Cells run
one at a time — they share a worktree — at roughly 20–60 seconds each, so a
twelve-cell sweep takes ten minutes and will otherwise time out.

Do not hand-write shell loops over the cells. `bench-sweep.mjs` alternates arm
order between repetitions, skips finished cells, survives a failed cell, and
writes the report at the end. (Also: zsh does not word-split unquoted variables,
so the obvious `for` loop silently passes empty arguments.)

An interrupted sweep resumes by rerunning the same command.

### Rerunning cells that already have results

`--force` **overwrites** the stored result files, and those files are the
evidence — the full answers, not just the scores. To keep a previous sweep,
move `bench/trigger-dev/results/` aside first, or point `--project` at a copy of
the project directory.

Cost figures are only comparable between runs made under similar prompt-cache
conditions. Consecutive cells share the cached system prompt; the first cell
after a cold cache pays for it alone and will look more expensive than it is.
Alternating arm order between repetitions spreads that across both arms, but a
single cell run in isolation should not be compared with one from a long sweep.

## Reading the result

The report lands in `bench/trigger-dev/reports/`. Regenerate it at any time
without spending anything:

```
node scripts/bench-report.mjs bench/trigger-dev
```

Scoring is re-derived from the stored answers, so a changed scoring rule
re-scores every past run for free.

- **Recall** — did the agent find everything that must change. This is the
  metric the verdict uses.
- **Precision** — did it avoid naming files that need no change.
- Recall and precision are never combined. A missed file is a broken change; a
  surplus file costs a reviewer a minute.
- Only tasks with `"role": "trap"` count toward the verdict. `declarative-delete`
  is the floor: one file, findable by search, where the model should not help.

The thresholds in `bench-report.mjs` (`HELPS_AT`, `INDISTINGUISHABLE_AT`) were
fixed before the first run. **Do not change them.** Moving a threshold after
seeing the numbers is not analysis.

## Integrity rules

- **Never edit a task's `groundTruth` to match an answer.** If an answer suggests
  the ground truth is wrong, verify it in the source. If it really is wrong, fix
  it, say so plainly, and rerun the report so every run is re-scored.
- **Never write a task by reading the Feature Model.** Tasks must come from the
  source or from a real merged PR, or the benchmark measures whether the agent
  can read our own document back to us.
- **Report cost honestly.** Cache-read tokens dominate the bill and grow with
  turn count, so the model arm carries the document's weight on every turn.
  Decompose before claiming one arm is cheaper — at two runs per arm the
  within-arm spread has already been as large as the gap between arms.

## Before a first run in a fresh environment

The subject repository must exist:

```
git -C ~/dev/bench/trigger.dev rev-parse --short HEAD    # expect c668b72c3
```

If missing, clone `https://github.com/triggerdotdev/trigger.dev` there and check
out `c668b72c3` — the model's references were verified against that commit and
resolve nowhere else. Override the location with `BENCH_REPO`; the scratch
worktree location is `BENCH_ARENA`.

The runs need no dependencies installed in trigger.dev: the arms only read.

## Afterwards

Findings worth keeping go in the Obsidian vault, not in this repo —
`~/Obsidian/aa_demo_2.0/context/`. `first-benchmark-result.md` is the existing
write-up and the model to follow: what was run, what it showed, and a blunt
section on what it does not establish.

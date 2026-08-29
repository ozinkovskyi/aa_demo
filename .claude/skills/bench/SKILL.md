---
name: bench
description: Run the AntAtlas Feature Model benchmark on trigger.dev — measures whether handing an AI agent the Feature Model helps it locate where a change belongs, compared with searching the repository alone. Use when the user asks to run the benchmark, run a sweep, add benchmark runs, re-score existing runs, capture a baseline, or see the benchmark report. Accepts which tasks, arms, models and repetitions to run.
---

# Feature Model benchmark

Answers one question: **does giving an agent the Feature Model make it better at
finding where a change belongs than letting it search the repository itself?**

Each cell runs a fresh Claude Code session, in this process through the Claude
Agent SDK, inside a throwaway git worktree of trigger.dev. It hands the agent one
task and takes a structured answer. That answer is compared against a file set
verified in the source. Two arms:

| arm on disk | called in reports | what the agent gets |
|---|---|---|
| `control` | **claude + repo** | the repository alone |
| `toon` | **aa_demo** | the same repository, plus `models/<application>/<feature>/MODEL.toon` |

**JSON is where a model is stored, edited and checked. TOON is the only form of
it an agent is handed.** `node scripts/render-model.mjs <model dir> [repository
root]` writes all three renderings from one reading — `README.md` for people,
`MODEL.json` as the same object, `MODEL.toon` for the arm — against a checkout of
the commit the model declares; any other checkout is refused by name. Neither
data rendering is written unless it decodes back to that object identically.

Four arms ran and were dropped once the question each was opened for came back
answered. Naming one now is an error, not a narrower matrix, and their runs stay
on disk because reports and vault notes dated on or before each drop cite them:

| dropped | asked | answered |
|---|---|---|
| `prose` | is the advantage the *structure*, or merely having the facts written down? | not the structure — three sweeps agreeing |
| `json-code` | does carrying the source itself help? | no — the arm held the file's own code and still did not name it |
| `model`, `json` | does the encoding change what the agent finds? | no — four renderings, 43.8–50.0%, every gap inside the noise floor |

`scripts/bench/arms.mjs` is the one place that knows an arm exists, what it is
called and which document it is handed. Renaming one orphans every stored run.

## Spending rule — this one is not optional

**Every cell costs real money and the user must approve before any is spent.**

1. Run `node scripts/bench/sweep.mjs --plan …` with the parameters asked for.
2. Show the cell count, the dollar estimate and the time estimate.
3. Wait for an explicit go-ahead. Silence, or approval of something else, is not
   a go-ahead.

`--plan` never spends. Everything else does.

`--plan` prices the run from cells already on disk and **names any task/arm pair
that has never run** rather than guessing at it. Trust that over any rate written
here. Measured under the current agent: a floor cell has come in at $0.04, $0.07
and $0.11 for identical work, so treat single-cell figures as an order of
magnitude, not a number. Under the previous runner the large `window-surfaces`
task ran $2.58–$4.86 a cell.

## Running

```
node scripts/bench/sweep.mjs [--plan] [options]

  --tasks    all | traps | <id,id>    [all]
  --arms     control,toon             [control,toon]
  --models   sonnet                   [sonnet]
  --reps     <n>                      [2]
  --project  <dir>                    [bench/trigger-dev]
  --mode     confirmatory|exploratory [confirmatory]
  --matrix   <path>                   resume a registered matrix
  --only-arm <arm>                    buy only this arm's cells
  --budget   <usd per cell>           [8]
  --timeout  <seconds per cell>       [900]
```

Run from the repository root.

**Re-running the same command resumes.** The matrix id is a function of the
experiment, so `--plan` prints the id the run will register, and cells already
recorded are skipped. This was not true before: `createdAt` used to be hashed, so
a repeat command minted a fresh matrix and re-bought every cell.

**Use `run_in_background: true` for anything above about four cells.** Cells run
one at a time — they share a worktree — so a long sweep will otherwise time out.

Do not hand-write shell loops over cells. `sweep.mjs` counterbalances arm order
between repetitions so no arm always pays for the cold prompt cache, records a
failure as a value rather than losing it to the terminal, and writes the report
at the end. (Also: zsh does not word-split unquoted variables, so the obvious
`for` loop silently passes empty arguments.)

Map what the user says onto the flags: "everything on opus" is
`--tasks all --models opus`, "one more repetition" is `--reps 3` — already-run
cells are skipped, so that adds only the third.

### Buying one arm at a time

`--only-arm <arm>` buys that arm's cells and leaves the rest of the matrix for
later. It filters what this session spends on; it never touches the matrix, which
stays the full experiment.

```
session 1:  node scripts/bench/sweep.mjs --only-arm control  <same flags>
session 2:  node scripts/bench/sweep.mjs --only-arm toon     <same flags>
compare:    node scripts/bench/report.mjs <matrix.json>
```

The two sessions need no coordination. The matrix id is a pure function of the
experiment, so both compute the same one, and the second sees the first's cells as
valid and buys only what is left. There is no second matrix and no cross-matrix
comparison to get wrong. A session that bought everything it asked for exits 0
even though the matrix is still half empty, and the report written in between is
honest about the gap: the verdict prints `no reading — N of M trap tasks have runs
in both arms` rather than inventing one, and the floor requires both figures
before it will call anything harm.

**The cost is that the arms stop being counterbalanced.** Consecutive cells share
a warm prompt cache and the first after a cold one pays for it alone, which is why
a normal sweep alternates arm order between repetitions. Bought an arm at a time,
that bill falls on whichever arm went first, every time. Recall and precision are
unaffected — a cache changes what a prefix costs, never what it says — so this is
sound for quality and not for cost.

You do not have to remember that. The Cost section reads the order back off the
runs' own `startedAt` and says which happened, so a blocked purchase is something
you read rather than something you have to recall having done. That reading is
derived, so it also catches a matrix accidentally filled in blocks by a resume.

### When a stored cell re-runs

A cell is skipped only when what would be handed over now still matches what the
matrix registered: the prompt hash, the document hash and the condition. Edit the
document, the preamble around it, the answer contract or the task statement, and
exactly the affected cells re-run.

**Anything changed in `scripts/bench/agent.mjs`, `brief.mjs`, `document.mjs` or
`arms.mjs` rotates the condition and invalidates every stored run.** Check
`--plan` before and after: it names the cells. Changes to how a run is *recorded*
or *scored* do not — that is what the three identities are for.

Records are immutable. A re-run takes the next attempt number and both attempts
stand; nothing overwrites evidence.

## Reading the result

The report lands in `bench/<project>/reports/<matrixId>.md`. Regenerating it
spends nothing:

```
node scripts/bench/report.mjs <matrix.json>
```

Twelve sections, always in the same order, always all present. A section with no
data prints its heading and says what is missing, and the closing section lists
every section that degraded — so a gap is something you read, not something you
have to notice.

- **Verdict** — recall gap on trap tasks, against two thresholds fixed before the
  first run. **Do not change them.** They live in `scripts/bench/score.mjs`.
- **Floor** — the control for harm. Any decrease counts, with no noise band.
- **Per file** — which cell found which file, and whether the document named it.
  This is the sharpest section: on the last sweep the document named 15 of 24
  answer files and the arm named 12, so the gap was not missing knowledge.
- **Reconciliation** — read this first. Every observed pass is summed back
  against what was billed. A residue in input or either cache field means a
  request the reader never saw and nothing above it is worth quoting. **Never
  widen a tolerance to silence it.**

Recall and precision are never combined. A missed file is a broken change; a
surplus file costs a reviewer a minute. Cost is reported apart from quality, and
every dollar figure is the SDK's own estimate rather than a billing statement.

### Baselines

The verdict's three readings are too coarse to catch a regression: with control
at 67%, every treatment recall from 77% to 92% reads "inconclusive". A baseline
is what catches that. Capturing one is a claim that this result is the thing to
measure against, so **ask before capturing it**. Deltas are refused, by name,
whenever the condition, task set, commits or documents differ.

## Integrity rules

- **Never edit a task's `groundTruth` to match an answer.** If an answer suggests
  the ground truth is wrong, verify it in the source. If it really is wrong, fix
  it, say so plainly, and regenerate the report so every run is re-scored.
- **Never write a task by reading the Feature Model.** Tasks come from the source
  or from a real merged PR, or the benchmark measures whether the agent can read
  our own document back to us.
- **Never extend the Feature Model by reading a task's ground truth**, or a
  report of which files an arm missed. This is the same rule pointing the other
  way, and it is the dangerous direction: a task written from the model is
  visible in its provenance, while a model written from an answer key looks
  exactly like a model, and the next sweep reports the copy as recall. When the
  gap was found by reading a report — which is how it is always found — hand the
  derivation to a reader that has not seen the report and bar it from `bench/`.
  Add nothing that reader did not find, however obvious the answer key makes it.
- **A run that leaves the arena dirty is reported, not hidden** — and the arena is
  never force-cleaned. A dirty arena is either a finding about the run or someone
  working in it; both are reasons to stop and look.
- **Report cost honestly.** Figures include every model billed to a cell,
  including Claude Code's housekeeping model, which the report lists on its own
  row. Any figure published before 2026-08-27 came from a different agent on a
  different runtime and is not comparable with one from today.

## Before a first run in a fresh environment

The subject repository must exist:

```
git -C ~/dev/bench/trigger.dev rev-parse --short HEAD
```

If missing, clone `https://github.com/triggerdotdev/trigger.dev` there. A task
carries its own commit and the arena is reset to it per cell, so a task written
from a real merged PR runs without touching the harness — but the *document* is
machine-checked against one commit only. Validate it at any new commit before
running an arm that will be told its references are checked.

Override locations with `BENCH_REPO` and `BENCH_ARENA`.

## Afterwards

Write the sweep up in the Obsidian vault, not in this repo —
`~/Obsidian/aa_demo_2.0/benchmarks/`, one note per sweep, named by date and
listed in that folder's `index.md`. **In English**, like every report here.
`2026-08-27-window-surfaces-v1-result.md` is the shape: what was run, what it
showed, what the instrumentation caught, and a blunt section on what it does not
establish.

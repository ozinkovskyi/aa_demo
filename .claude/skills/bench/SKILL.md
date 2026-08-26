---
name: bench
description: Run the AntAtlas Feature Model benchmark on trigger.dev — measures whether handing an AI agent the Feature Model helps it locate where a change belongs, compared with searching the repository alone. Use when the user asks to run the benchmark, run a sweep, add benchmark runs, re-score existing runs, capture a baseline, or see the benchmark report. Accepts which tasks, arms, models and repetitions to run.
---

# Feature Model benchmark

Answers one question: **does giving an agent the Feature Model make it better at
finding where a change belongs than letting it search the repository itself?**

Each run starts a fresh Claude Code session inside a throwaway worktree of
trigger.dev, hands it one task, and requires it to end with a `FILES:` list.
That list is compared against a file set verified in the source. Two arms:

| arm on disk | called in reports | what the agent gets |
|---|---|---|
| `control` | **claude + repo** | the repository alone |
| `toon` | **aa_demo** | the same repository, plus `models/<application>/<feature>/MODEL.toon` |

**JSON is where a model is stored, edited and checked. TOON is the only form of
it an agent is handed.** `node scripts/render-model.mjs <model dir> [repository
root]` writes all three renderings from one reading of the model — `README.md`
for people, `MODEL.json` as the same object, `MODEL.toon` for the arm — run
against a checkout of the commit that model declares; any other checkout is
refused by name rather than verified against. Neither data rendering is written
at all unless it decodes back to that object identically, key order and all.
Without that guard a difference in representation quietly becomes one in
content.

Four arms ran and were dropped once the question each was opened for came back
answered. Naming one now is an error, not a narrower matrix, and their runs stay
on disk because the reports and vault notes dated on or before each drop cite
their figures:

| dropped | asked | answered |
|---|---|---|
| `prose` | is the advantage the *structure*, or merely having the facts written down? | not the structure — three sweeps agreeing |
| `json-code` | does carrying the source itself help? | no — the arm held the file's own code and still did not name it |
| `model`, `json` | does the encoding change what the agent finds? | no — four renderings, 43.8–50.0%, every gap inside the noise floor |

Stored under `results/superseded/2026-08-25-prose-dropped/`,
`…-json-code-retired/` and `…/2026-08-26-model-json-dropped/` respectively, with
their traces alongside under `results/traces/superseded/`.

`scripts/bench-arms.mjs` is the one place that knows an arm exists, what it is
called and which document it is handed. Results, file names and the flags below
still key on those ids, and renaming one would orphan every stored run.

Current state — this runs when the skill loads, and spends nothing:

!`cd "$(git rev-parse --show-toplevel)" && node scripts/bench-sweep.mjs --plan 2>&1`

## Spending rule — this one is not optional

**Every cell costs real money and the user must approve before any is spent.**

1. Run `node scripts/bench-sweep.mjs --plan …` with the parameters asked for.
2. Show the cell count, the dollar estimate and the time estimate.
3. Wait for an explicit go-ahead. Silence, or approval of something else, is not
   a go-ahead.

`--plan` never spends. Everything else does.

Measured 2026-08-24: **$9.32 for 16 cells** — about $0.74 a control cell, $0.43
a treatment cell, single cells from $0.05 to $2.14. `--plan` reads those from stored
runs, so trust its figure over any rate written here. Not its *time* estimate,
which assumes 40 s a cell where cells ran 11 to 255 s: sixteen take 25–40 min.

## Running

```
BENCH_TRACE=1 node scripts/bench-sweep.mjs [--plan] [options]

  --tasks   all | traps | <id,id>    [traps]
  --arms    control,toon             [control,toon]
  --models  sonnet,opus              [sonnet]
  --reps    <n>                      [2]
  --project <dir>                    [bench/trigger-dev]
  --force   rerun cells that already have a result
```

Run these from the repository root.

**Always set `BENCH_TRACE=1`.** It writes the body of every API request and
response to `bench/<project>/results/traces/<cell>/` — system prompt, tool
definitions, the whole conversation, the cache breakpoints. It costs **no
tokens** and needs no collector, only disk: 37 MB per 16 cells, gitignored.

It is not optional because it is the one layer that cannot be added later. Every
other measurement re-derives from the transcripts at any time; what was in the
context window exists only while the run happens, and a sweep made without the
flag can only be traced by paying for the whole sweep again.

Map what the user says onto the flags: "everything on opus" is
`--tasks all --models opus`, "one more repetition" is `--reps 3` (already-run
cells are skipped, so this adds only the third). **"From scratch" means
`--tasks all`** — that includes the floor task, which is the control for harm
and the only cell that can show the document making an agent worse.

**Use `run_in_background: true` for anything above about four cells.** Cells run
one at a time — they share a worktree — so a sixteen-cell sweep will otherwise
time out.

Do not hand-write shell loops over the cells. `bench-sweep.mjs` alternates arm
order between repetitions, skips finished cells — so an interrupted sweep
resumes by rerunning the same command — survives a failed cell, and writes the
report at the end. (Also: zsh does not word-split unquoted variables, so the
obvious `for` loop silently passes empty arguments.)

### Rerunning cells that already have results

A cell is skipped only when the **whole prompt** it was run against still hashes
to what would be handed over now — `promptSha256` on the stored result, against
`buildPrompt` in `scripts/bench-brief.mjs`. Edit the document, the preamble
around it, the answer contract or the task statement, and exactly the cells that
were run under the old wording re-run themselves.

This covers the control arm too, which has a task and a contract and no
document. An earlier version compared only the document's sha, which was added
after a sweep declared every cell complete immediately after the rewrite it was
meant to measure — and which would have missed an edit to the wording wrapped
around the document, every bit as much the treatment as the document itself.

**Anything you change in `bench-brief.mjs` invalidates stored runs and costs
money to restore.** Check `--plan` before and after: it names the cells.

`--force` **overwrites** the stored result files, and those files are the
evidence — the full answers, not just the scores. Before a fresh sweep, move the
old ones aside instead:

```
mkdir -p bench/trigger-dev/results/superseded/$(date +%F)
mv bench/trigger-dev/results/*.json bench/trigger-dev/results/superseded/$(date +%F)/
```

Cost figures compare only across similar prompt-cache conditions. Consecutive
cells share the cached system prompt; the first after a cold cache pays for it
alone. Alternating arm order spreads that across both arms, but a single cell
run in isolation should not be compared with one from a long sweep.

## Reading the result

The report lands in `bench/trigger-dev/reports/`. Regenerating it spends nothing:

```
node scripts/bench-report.mjs bench/trigger-dev
```

Scoring and every other reading are re-derived from stored runs, so a changed
rule re-scores the past for free.

The verdict prints one row per treatment arm, each read against the same
`control` arm by the same frozen rule and the **same two thresholds** — no
threshold was ever invented for a second arm, because a number chosen after
seeing how the first comparison went is not a threshold.

- **Recall** — did the agent find everything that must change. This is the
  metric the verdict uses.
- **Precision** — did it avoid naming files that need no change.
- Recall and precision are never combined. A missed file is a broken change; a
  surplus file costs a reviewer a minute.
- Only tasks with `"role": "trap"` count toward the verdict. `declarative-delete`
  is the floor: one file, findable by search, where the model should not help.

Four further sections explain the cost rather than the answer — passes, agents,
what each arm opened, and what the context window held. **`/bench-trace` is the
skill for reading them**, and for the rules that keep them honest.

**The reconciliation line is the one to check first.** Every reading is summed
back against what the run was billed. If the report names runs that do not
reconcile, a request is missing from the reading and nothing in those sections
is worth quoting until that is fixed. Never widen a tolerance to silence it.

The thresholds (`HELPS_AT`, `INDISTINGUISHABLE_AT`) live in
`scripts/bench-verdict.mjs` and were fixed before the first run. **Do not change
them.** Moving a threshold after seeing the numbers is not analysis.

### Baselines

The verdict answers "does the model beat the repository". It cannot answer "did
the change we just made to the model make things worse". Its three readings are
too coarse: with control at 67%, every treatment recall from 77% to 92% reads
"inconclusive", so fifteen points of quality can move without the verdict
noticing. That is what a baseline is for:

```
node scripts/bench-report.mjs bench/trigger-dev --set-baseline
```

Capturing one is a claim that this result is the thing to measure against, so
**ask before capturing it**. Deltas are suppressed automatically when the task
set, the commit or the document sha differ from the baseline's — recall means
something different on either side of such a change, and a delta across it would
read as a regression that never happened.

## Integrity rules

- **Never edit a task's `groundTruth` to match an answer.** If an answer suggests
  the ground truth is wrong, verify it in the source. If it really is wrong, fix
  it, say so plainly, and rerun the report so every run is re-scored.
- **Never write a task by reading the Feature Model.** Tasks must come from the
  source or from a real merged PR, or the benchmark measures whether the agent
  can read our own document back to us.
- **Report cost honestly.** Tool calls and tokens include the work an arm
  delegated to a sub-agent, which on the last sweep was 48% of the control arm's
  tokens. Any figure published before 2026-08-24 counted only the main agent and
  is not comparable with a figure from today.
- **A run that leaves the arena dirty is reported, not hidden** — and check the
  harness before blaming the agent: dumps written to a relative path once landed
  inside the worktree and read as the run having dirtied it.

## Before a first run in a fresh environment

The subject repository must exist:

```
git -C ~/dev/bench/trigger.dev rev-parse --short HEAD    # expect c668b72c3
```

If missing, clone `https://github.com/triggerdotdev/trigger.dev` there and check
out `c668b72c3` — the model's references were verified against that commit and
resolve nowhere else. Override the location with `BENCH_REPO`; the scratch
worktree location is `BENCH_ARENA`. Nothing needs installing there — the arms
only read.

A task carries its own `commit`, and the arena resets to it per cell — so a task
written from a real merged PR runs without touching the harness. What does not
follow automatically is the document: it is machine-checked against
`c668b72c3` only. Validate it at the new commit before running an arm that will
be told its references are checked.

## Afterwards

Write the sweep up in the Obsidian vault, not in this repo —
`~/Obsidian/aa_demo_2.0/benchmarks/`, one note per sweep, named by date and
listed in that folder's `index.md`. **In English**, like every report here.
`2026-08-24-scheduled-tasks-sweep.md` is the shape: what was run, what it showed,
what the instrumentation caught, and a blunt section on what it does not
establish.

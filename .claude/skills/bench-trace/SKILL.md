---
name: bench-trace
description: Explain where a benchmark run's tokens went — per API pass, per agent including sub-agents, and what the context window actually held on each request. Use when the user asks why a run cost what it cost, which arm is cheaper and why, what a sub-agent spent, how much the Feature Model document adds per turn, or asks to trace or re-analyse existing benchmark runs. Analysis only; `/bench` is what spends money.
---

# Where a benchmark run's tokens went

`/bench` answers whether the Feature Model helps. This answers what it costs and
who spent it — the question a per-run total cannot reach, because a run is not
one request. It is a chain of them, each re-reading everything the ones before it
accumulated, plus every sub-agent the run decided to spawn.

Nothing here spends money. It reads records the runs already produced.

## Two layers, and only one of them can be added later

| layer | source | when it can be collected |
|---|---|---|
| per-pass usage, per-agent attribution | the session transcripts | **always** — already on disk for every past run |
| what was in each request | Claude Code's raw body dump | **only while the run happens** |

The second layer needs `BENCH_TRACE=1` set on the sweep. A run made without it
cannot be traced afterwards; recovering it means paying for the run again. So
when a sweep is being planned and cost is anywhere in the question, turn tracing
on — it costs no tokens, only disk.

```
BENCH_TRACE=1 node scripts/bench-sweep.mjs --tasks all --models sonnet --reps 2
```

That writes every API request and response the run made to
`bench/<project>/results/traces/<cell>/`, which is gitignored: request bodies
carry the whole conversation, and a sixteen-cell sweep writes tens of megabytes.

## Reading it

The sections appear in the report `bench-report.mjs` writes; regenerating it
costs nothing and re-derives everything:

```
node scripts/bench-report.mjs bench/trigger-dev
```

- **What each arm opened** — tool calls and how many of them re-opened a file the
  document had already named.
- **Where the tokens went, pass by pass** — passes per run, tokens per pass, and
  the cache-read ramp from the first request to the last. The ramp times the
  number of passes is the cost difference between the arms; the size of the
  document is not, because it is paid for once.
- **Which agent spent it** — the main agent against every sub-agent it spawned,
  each with its own passes, tool calls and tokens. Delegation is the agent's own
  decision, and neither prompt asks for it.
- **What was in the context window** — from the request bodies: system prompt,
  tool definitions, conversation, and the document's real share of everything
  sent. Only the main agent's requests count here; a sub-agent works from its own
  conversation, holding neither the task nor the document.

## The rule that keeps this honest

Every reading is reconciled against what the run was actually billed
(`modelUsage`), per model, in `bench-reconcile.mjs`:

- A residue in **input or either cache field** means a request the reader never
  saw. Those figures are fixed when the request is made and never drift, so a
  gap there is a broken reader — the report says so in bold and nothing above it
  should be trusted. That check is how sub-agent transcripts were found missing
  in the first place.
- A residue in **output alone** is the tail of a reply still streaming when its
  last transcript record was written. Reported as its own figure, never absorbed.
- A model billed with no transcript entry at all is the small model Claude Code
  calls off to the side. Reported, never distributed across passes.

**Never widen a tolerance to make a mismatch go away.** The mismatch is the
finding.

## What has already gone wrong here

- Sub-agent transcripts live in `<session>/subagents/`, not in the session file.
  Reading only the session file under-counted three runs by half their tokens and
  two-thirds of their tool calls — and all three were in the same arm.
- Records sharing a request id carry a *growing* usage block. The last one is the
  finished figure; taking the first under-counted a sub-agent's output threefold.
- `BENCH_TRACE` must resolve to an **absolute** path. The child runs with the
  arena as its working directory, so a relative one wrote the dumps into the
  worktree being measured, where the next cell's `git clean` deleted them — and
  where they showed up as the run having dirtied the arena.

## Afterwards

Findings worth keeping go to `~/Obsidian/aa_demo_2.0/context/`, not into this
repo.

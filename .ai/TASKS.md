# Tasks

This is a lightweight repository work queue. Add items only when work is known
and keep detailed issue tracking elsewhere.

## In Progress

No confirmed task is in progress.

## Next

- Split the evidence sibling before the next sweep: prompt and prose are small
  and belong in git, the raw message stream is ~1.5 MB a cell of somebody else's
  source and does not. The record's sha keeps integrity either way. 6.4 MB is
  committed as it stands.
- Turning delegation on is now one change, not two — `forwardSubagentText` is
  already in the condition. If a delegating arm is ever added, check the
  per-agent table against `byModel` minus `mainLoop` on its first run: that
  difference is the delegated spend by definition, and is the only cross-check
  that does not depend on the stream reader.
- Decide whether symbol recall should keep asking for a class where the answer
  contract never says which granularity it wants. Three cells across two sweeps
  have now answered the method and scored zero.
- Write a baseline capture path. The report's baseline section degrades correctly
  but nothing produces one.
- Decide whether either completed v1 matrix becomes the moving baseline. Product
  decision; neither is comparable with anything on the current condition.

## Blocked

None recorded.

## Completed

- 2026-08-27: Wired native OpenTelemetry into the runner. Every cell exports to a
  local OTLP sink; the record carries requests rolled up by issuing subsystem and
  a verdict on whether that second pipeline agrees with the message stream, and
  the report prints both. `query_source` names delegation and housekeeping rather
  than leaving them to be inferred.
- 2026-08-27: Ran the first confirmatory sweep on the new spine. Matrix
  `5084d9031b2a`, 8/8 valid, $7.19, 31 minutes. No-difference at +2.1 pp with the
  floor unharmed, against a between-repetition spread of 8.3 pp. All runs
  reconcile to the token. Then fixed the Agents section to state its zero, added
  `forwardSubagentText` and `agentsAvailable` to the condition, and fixed a
  capture identity that was blind to the definitions its record referenced.
- 2026-08-27: Retired the superseded stack into `scripts/legacy/` — 20 modules,
  frozen, with a banner on every legacy report saying why its figures are not
  comparable. Fixed the v0 reporter's missing generated-directory entries, which
  had crashed it on every project since protocol v1. Rewrote `bench/PROTOCOL.md`
  and both skill files, which documented `BENCH_TRACE`, `BENCH_ARENA`, `--force`,
  a `--plan` cost estimate and a resume-by-rerunning claim, none of which existed.
- 2026-08-27: Rebuilt the benchmark on the Claude Agent SDK. One spine under
  `scripts/bench/`, three identities in place of one, a self-sufficient run
  record with an evidence sibling, and one reporter with twelve sections that are
  never omitted. Per-pass usage reconciles to zero residue on all five token
  classes. 45 tests, up from 10. Running real cells found three condition leaks
  and two bugs no test caught. See `.ai/HANDOFF.md`.

- 2026-08-27: Authored the floor task for `bench/trigger-dev-d98f64bb0` and ran
  matrix `ae346d9e6284` there: 2 tasks, 2 arms, sonnet, 2 repetitions, 8/8 valid
  cells, $15.60. Verdict no-difference at +2.1 points of trap recall, floor
  unharmed. The finding is that the document names 15 of the 24 answer files and
  the arm named at most 12, missing four the document states outright.

- 2026-08-26: Compacted the rendered Feature Models by withdrawing the
  lists-stay-lists rule and adding `scripts/render-compact.mjs`. Larger model
  -9.8%, smaller -15.3%, nothing dropped, both still validate and round-trip.
  Every document identity changed, so matrix `38d84ea24ac5` is no longer
  reproducible against these documents.
- 2026-08-26: Ran the first protocol-v1 confirmatory sweep. Matrix
  `38d84ea24ac5` on `bench/trigger-dev`, 16/16 valid cells, $3.87. Reading is
  inconclusive at +11.7 points of trap recall, with the floor task unharmed;
  two of three trap tasks sit at the control arm's ceiling. Fixed three runner
  defects the attempt exposed: a root-`$ref` answer schema the API rejects, a
  failure diagnostic that recorded the command instead of the cause, and an
  `actualModel` that named the CLI's housekeeping model.
- 2026-08-26: Implemented benchmark protocol v1 with schema-derived types,
  immutable instrument/matrix/run identities, structured answers, strict
  reconciliation, balanced scoring, floor checks, compatible baselines,
  legacy isolation and fixture tests. No benchmark cells were run.
- 2026-08-26: Hardened model and benchmark scripts against shell injection,
  path traversal, over-privileged agents, destructive arena cleanup, and raw
  API trace capture. Verification was static only; benchmark scripts were not
  executed.
- 2026-08-26: Established repository-level shared memory for Codex and Claude
  Code.

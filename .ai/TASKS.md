# Tasks

This is a lightweight repository work queue. Add items only when work is known
and keep detailed issue tracking elsewhere.

## In Progress

No confirmed task is in progress.

## Next

- **Read this benchmark on resources at held recall, not on recall.** Decided
  2026-08-30 from matrix `e8fa9e2191a8`: three of four models hold recall exactly
  while cost moves 64%. The measured quantity is **passes** — cache read is 75% of
  the only separated saving, and it is a multiplier on passes, not a function of
  document size. Leading with recall is why six documents from 7 KB to 58 KB read as
  one band. See `.ai/DECISIONS.md`, 2026-08-30.
- **The 54.2% ceiling and "11 of 24 files unreachable" are withdrawn.** `haiku`
  reached 21 of 24 in six runs where `sonnet`, `opus` and `fable` each reached 12.
  Those files were unreached by the arms bought, not unreachable. **The per-file
  detail may not be used to extend the Feature Model** — 2026-08-28 rule; hand the
  derivation to a reader that has not seen the report.
- **Why does the document make `sonnet` think 46% harder?** The only model dearer
  with it on both tasks, and the only one whose output and wall clock rise. It is
  handed the answer and deliberates more. Inside the spread, so this needs runs
  before it is a claim — but it is the cleanest counter-example the project has to
  "system visibility reduces work".
- **Do not publish an ordering of arms from n=2.** Standing rule, earned the hard way:
  `v4` and `v2` were ranked against each other three times in two days on overlapping
  data, reversing twice. `v2`'s own cost spread across four runs of one identical
  prompt is **43%**, where the spread between all eight arms is **36%**; on recall it
  is 12.5 pp inside `toon` against 4.8 pp between all eight means. Equal n does not
  repair it — switching each arm from its first run to its last moves `v2` from 8th to
  3rd and `v31` from 2nd to 7th. Quote a gap only with the runs it takes to separate
  it, or quote the spread instead of the mean. See `.ai/DECISIONS.md`, 2026-08-30.
- **The size line is closed — do not buy another document to test size.** Eight-fold
  range measured, 58 KB to 7 KB, recall 45.4% → 41.7%, every gap inside the arms' own
  spread. `v4` / ≤15 KB is adopted as the **product** answer and recorded as a product
  choice, not a measured win: the v4↔v5 gap is one file in one run. See
  `.ai/DECISIONS.md`, 2026-08-29.
- **Why does dropping descriptive notes buy precision?** `v5` is the only treatment
  document that matches control's precision — 95.5% against 95.8%, where every other
  treatment document sits at 80–91% — while naming the fewest files of any arm. The
  descriptive notes it dropped are the best candidate for what makes the other
  documents pad their answers. This is the one live lead v5 produced, and it points
  at the inclusion criterion rather than at layout.
- **The sentence splitter drops the head of nine notes in five documents.**
  `text.match(/[^.]+\.(?:\s|$)/g)` in `render-minimal.mjs` and `render-graph.mjs`
  cannot cross the period in `TaskSchedule.active` or `Date.now()`, so `String.match`
  silently discards everything before the first well-formed sentence end — 9 notes
  of 122 on this model. Fixed in `render-version-five.mjs`; v2, v2.1, v3, v3.1 and
  v4 still carry it. Fixing them changes their bytes, hence `promptSha256`, hence
  **re-buys every treatment cell** — so it rides the next rotation being bought
  anyway. See `.ai/DECISIONS.md`, 2026-08-29.
- **Separate naming a file from including it — this is now the whole question.**
  Confirmed a third time: 10 of the 14 files both `v5` runs missed are written
  verbatim in the document that run was handed; `v4` was 9 of 13. Six documents from
  7 KB to 58 KB fail the same way, so no further layout answers it. The per-file
  table now says how little room there is: **of 24 answer files, 8 are named by every
  arm always and 11 have never been named by anyone once**, so all eight conditions
  differ on five files and the unreached ceiling is 54.2%. Needs a task, or a
  contract change in `brief.mjs`, that makes the inclusion criterion observable.
  `brief.mjs` feeds `promptSha256`, so any wording change re-buys every cell.
- **Decide whether to finish matrix `355bcb3fca7a`.** Twelve cells, ≈$8.70, would put
  control, toon, v2 and v3 in one matrix with a real verdict and no hand-assembled
  table. Against buying it: the v3↔v2 gap is 2.1 pp and unreadable, so the money buys
  rigour on a difference that may not exist. `--only-arm control` resumes it.
- **Adding an arm should not cost a re-buy.** `arms.mjs` is hashed whole-file into
  `conditionSha256`, so registering `v2` orphaned eight paid cells that a third
  registry entry cannot possibly have affected. This is the defect `identity.mjs` was
  written to end, one level down: hash what each arm is handed, not the file that
  lists them. Any fix rotates the condition once more, so it should ride along with
  the next rotation that is being bought anyway.
- Decide whether `0ac5babfda04` becomes the baseline. The path exists now and
  the matrix is complete, so `--set-baseline` would work; capturing one is a
  claim that this result is the thing to measure against, which is a product
  decision.
- **Write a fresh trap task.** `window-surfaces` is spent as a clean measure of
  treatment against control: four files added to the model on 2026-08-29 are in its
  ground truth. Measured on 2026-08-29, the contamination is inert — those files are
  precisely the ones still missed — so a *rendering against rendering* comparison on
  it stays honest. Only the treatment-against-control claim needs a new task, from a
  real merged PR on a surface the model was not just edited against.
- **Verify `window-surfaces`' ground truth against the source.** Matrix
  `67154530c2f1` shows every run opening four to six answer files and then leaving
  them out. That is consistent with the agent being wrong and equally consistent
  with a merged PR carrying files a reasonable engineer would not call part of the
  change. Settle it from the source, never from the answers; if it is wrong, fix
  it, say so, and re-score every stored run.
- **Decide whether the answer contract is what to change next.** Five sweeps say
  the arm does not convert what the document holds; `67154530c2f1` says it does not
  convert what it has *read*. `brief.mjs` is the only channel that could tell the
  agent what counts as a file that must change, and it is a condition file feeding
  `promptSha256` — editing one word orphans every stored cell twice over. Batch
  with the symbol-granularity rotation if both are taken.
- ~~Decide what a model owes a claim whose consequences fall outside it.~~ Decided
  2026-08-29: it carries it. Superseded — The
  thinking gap is explained: two thirds of it lands after the arm searches for the
  nominal-against-effective timing the document raises, gets sixteen bytes back,
  and reasons instead of naming a file. The addresses live in
  `RunPresenter.server.ts`, `traceEvents.server.ts` and `runEngine/types.ts`,
  which the boundary derivation deliberately excluded as a second feature. Either
  the boundary widens, or a model learns to say where a claim's consequences are
  visible even outside its own scope — the second changes what a Feature Model is
  for. See `~/Obsidian/aa_demo_2.0/context/the-document-asks-a-question-it-cannot-answer.md`.
- Move `armName` out of `arms.mjs`. It is presentation imported by three report
  modules, and `arms.mjs` is a **condition** file — renaming a display label
  would orphan every paid cell. The fix is itself a condition rotation, so it
  must be batched with the next one, which is the symbol-granularity decision.
  Same for the dead exports `TREATMENT_ARMS` and `armGiven`.
- Turning delegation on is now one change, not two — `forwardSubagentText` is
  already in the condition. If a delegating arm is ever added, check the
  per-agent table against `byModel` minus `mainLoop` on its first run: that
  difference is the delegated spend by definition, and is the only cross-check
  that does not depend on the stream reader.
- Decide whether symbol recall should keep asking for a class where the answer
  contract never says which granularity it wants. Five records across four
  matrices have now answered `DeleteTaskScheduleService.call` against a class
  ground truth and scored zero. `$defs.symbol` is the tool input schema the model
  sees and carries no description, so the agent has no channel through which
  granularity could arrive.
- Decide whether either completed v1 matrix becomes the moving baseline. Product
  decision; neither is comparable with anything on the current condition.

## Blocked

None recorded.

## Completed

- 2026-08-30: Re-bought `v2` alone on a cold cache as a control recount — 4 cells,
  **$3.13** against $2.18–$3.79 quoted, matrix `02a2aa102aae`, all four clean and
  reconciling to zero residue, `estimatedUsd` matching per-model `costUsd` to
  $0.00000000. Clean replication: identical `promptSha256`. Cost rose 36.7% a cell, but
  decomposing against a rate card recovered from the records — which reconstructs the
  billed figure to the cent — shows the **cold cache is 21% of it and the agent working
  more is 79%**. Pooled at n=4, `v4` is cheapest per correct file again ($0.122 against
  $0.135), so **the 2026-08-29 correction was itself wrong**. The finding that matters
  is the spread: noise inside one arm exceeds the signal between all eight. See
  `.ai/DECISIONS.md`, 2026-08-30, and
  `~/Obsidian/aa_demo_2.0/benchmarks/2026-08-30-the-recount-that-overturned-the-correction.md`.

- 2026-08-29: Bought `v5` as a single-arm sweep — 4 cells, **$3.16** against $2.18–$3.79
  quoted before approval, matrix `02a2aa102aae`, all four clean and reconciling to zero
  residue. **41.7% recall at 95.5% precision** at 7,164 bytes, 100%/100% on the floor.
  Across an eight-fold size range recall spans 5.8 pp against a 12.5 pp within-arm
  spread: **the size line is closed.** Printed the per-file table for the first time,
  which explains six months of noise — of 24 answer files, 8 are named by every arm
  always and 11 by nobody ever, so all eight conditions differ on five files against an
  unreached 54.2% ceiling. Also corrected yesterday's claim that `v4` was the best
  cost-per-result: `v2` is cheaper per correct file, because cost tracks turns
  (r = 0.760) rather than bytes and `v2` stopped searching earliest. See
  `.ai/DECISIONS.md`, both 2026-08-29 entries, and
  `~/Obsidian/aa_demo_2.0/benchmarks/2026-08-29-v5-at-half-the-budget.md`.

- 2026-08-29: Built `v5`, the same feature at half the budget — `MODEL.v5.json`
  7,849 bytes and `MODEL.v5.toon` 7,164, against v2's 14,773 / 13,231 — naming
  **exactly the same 60 files as v2**, verified by expanding both documents and
  comparing the path sets. Compression was ruled out first by measurement: v2's
  notes repeat no six-word phrase and 73 bytes of repeated four-word phrases in
  6,831, so the budget was met by saying less, not by writing tighter. Dropped
  3,549 bytes of notes that only describe a search-reachable file, 687 by rebuilding
  the directory table over any prefix rather than each file's parent, 580 of `scope`
  restating its own command, and 590 of `entryPoints` whose every path was already
  in the file list. The `dN/name` rule is now executed rather than stated — the
  render refuses a document whose paths do not expand back to the model's. Found a
  splitter defect older than v5 that silently truncates nine notes in five existing
  documents. 119 tests, nine new. Arm not registered, no cell bought. See
  `.ai/DECISIONS.md`, both 2026-08-29 v5 entries.

- 2026-08-29: Bought `v4` as a single-arm sweep — 4 cells, $2.66, matrix
  `4325da7021a5`, all four clean and reconciling to zero residue. 43.8% recall at
  91.3% precision on `window-surfaces`, 100%/100% on the floor, at 13,301 bytes and
  $1.28 a cell: the best cost-per-result of the seven arms. Then fixed the
  cross-matrix reader, which had pooled by `cellId` and dropped nine paid `control`
  runs; balanced at ten runs each, the full model beats the bare repository by
  **2.1 pp**. See `.ai/DECISIONS.md`, both 2026-08-29 entries, and
  `~/Obsidian/aa_demo_2.0/benchmarks/2026-08-29-v4-and-the-pooled-control.md`.

- 2026-08-29: Built v4, then reduced it at the user's direction from the proposed
  30 KB midpoint to a strict ≤15 KB model. Final artifacts: 14,841-byte JSON and
  13,301-byte TOON. It keeps v2.1's 60-file, meaning-first shape, spends the spare
  allowance on longer clauses, and carries no graph. Registered `v4`; no paid cell
  was run. 110 tests pass.
- 2026-08-29: Built `v2.1` (ration by meaning, not position) and `v3.1` (the graph in
  TOON, content split from encoding), and bought each alone with `--only-arm` —
  `d1a63a461b3f` $2.92, `22fca0919c6c` $3.18, plus `v3` at `355bcb3fca7a` $3.31. The
  v2.1 change is fuller **and** cheaper: 15 files of 60 carry a change trigger against
  1, for 326 bytes less. The combined result across four documents at one budget —
  **39.6 / 41.7 / 41.7 / 43.8%**, a 4.2 pp band against a 4.2 pp within-arm spread,
  none near the full document's 50.0% — says **the budget binds, not the filling**.
  Encoding moved 2.1 pp at fixed content, the first time TOON has come out ahead.
  See `~/Obsidian/aa_demo_2.0/benchmarks/2026-08-29-four-documents-at-one-budget.md`.
- 2026-08-29: Built `MODEL.v3.dsl` — the feature as a graph in a line-oriented DSL,
  files as nodes, 79 file-to-file edges, at v2's byte budget — and bought the `v3` arm
  alone with `--only-arm` for **$3.31**. Matrix `355bcb3fca7a`, 4/16 cells, all
  reconciling. **41.7%** against v2's 39.6%: the registered prediction is right by
  2.1 pp, inside the within-arm spread, so not readable. Everything else negative — 44%
  dearer than v2, the most thinking and slowest wall clock of any arm measured, still
  below the control's 43.8%, 14 answer files missed against the others' 11. First live
  use of `--only-arm`: exited 0 at 4/16, named the remaining twelve, and the report
  refused a verdict rather than inventing one. See
  `~/Obsidian/aa_demo_2.0/benchmarks/2026-08-29-the-graph-did-not-pay-for-itself.md`.
- 2026-08-29: Built `MODEL.v2` — a second document under a hard 15,000-byte budget
  (13,231 B of TOON against 57,789) — and measured it as a third arm. Matrix
  `fa02f88bd3cd`, 12/12 valid, **$8.69**, all reconciling to the token. The
  registered prediction that recall would hold is **refuted**: **50.0% → 39.6%**,
  below the control's 43.8%, same direction in both repetitions. The document's bulk
  was doing something, and it is not the file list — v2 carries every path and still
  does worse. What it won: 27% cheaper, 19% faster, 43 searches against the control's
  85. Both readings stay inside the ±10 pp no-difference band, so this is an ordering
  inside the noise, not a demonstrated effect. See
  `~/Obsidian/aa_demo_2.0/benchmarks/2026-08-29-version-two-under-a-byte-budget.md`.
- 2026-08-29: Added `--only-arm <arm>` so one matrix can be filled by two sessions,
  one arm each, with no coordination — `matrixId` is a pure function of the
  experiment, so both sessions compute the same one and the second resumes the
  first. Comparison stays the ordinary report over one matrix; no second matrix was
  created and no cross-matrix comparison was built, so there is nothing new that
  could compare incompatible things. The cost of buying an arm at a time is that
  counterbalancing dies, and the Cost section now **derives** the purchase order
  from the runs' own `startedAt` rather than being told by the flag — which also
  catches a matrix accidentally filled in blocks by a resume. Bounded to cost: a
  cache changes what a prefix costs, never what it says. `sweep()` refusals print a
  sentence and exit 2 instead of a stack trace. 90 tests, five new, each verified to
  go red when the implementation is broken. No identity rotated. See
  `.ai/DECISIONS.md`, 2026-08-29.
- 2026-08-29: Ran the sweep on the timing-extended document. Matrix
  `67154530c2f1`, 8/8 valid, **$7.00** inside the $5.65–$10.45 quoted before
  approval, all runs reconciling to the token. **Both predictions were registered
  before the cells were bought.** The first is confirmed sharply: timing-flavoured
  tool calls in the treatment arm fell from a stable 33–41% across three prior
  matrices to 11% and 14%, while the control held at 28% and 28%. The second is
  unresolved: the thinking gap came in at +54.5% against a historical 25.0–69.3%,
  indistinguishable from variance at four cells. Recall did not move — 43.8% against
  45.8%, no-difference, floor unharmed — and because the contamination was declared
  in advance, that absence is clean rather than ambiguous. The finding is in the tool
  log: **every run opened four to six answer files it then did not name**, four of
  the treatment arm's from the document itself. The bottleneck is not reaching the
  file. See `~/Obsidian/aa_demo_2.0/benchmarks/2026-08-29-timing-extension-result.md`.
- 2026-08-29: `--plan` now prices from the spread of stored cells rather than the
  mean, filtered by condition and keyed on model, and quotes only the cells a resume
  would actually buy. It named $5.65–$10.45 for a sweep that cost $7.00, and says in
  the same breath that the range is over samples while the bound is the `--budget`
  ceiling. Closes the estimate that was narrower than its own variance.
- 2026-08-28: Ran the first sweep on the extended document. Matrix
  `0ac5babfda04`, 8/8 valid, **$6.65**, recall **41.7% → 41.7%**, floor unharmed.
  **The two files the extension added were missed by all four cells**, so the
  arm's failure to name what the document holds is not a completeness problem —
  the first sweep able to rule that out. The document saves 33.7% of the reading
  and spends it on thinking, +68.9%. Three instrument fixes had their first live
  test and held: the cost estimate landed inside its own range ($6.18–$10.41
  against $6.65), 5.4 MB of message stream stayed out of git, and telemetry
  agreed 8/8. See `~/Obsidian/aa_demo_2.0/benchmarks/`.
- 2026-08-28: Extended the model to the run-side read surface, derived from the
  source by readers barred from the answer key. 15 elements, 2 completeness
  claims; document `8bfb8cfb9895` → `a3486528dd9e`, +17.6% bytes, ceiling
  62.5% → 70.8%. The honest boundary excludes five of the seven files every cell
  has missed: they belong to a second feature, *Scheduled run isolation*, whose
  trigger is a property of run lineage rather than of a schedule. And all sixteen
  files it does carry are reachable by the feature's own search, so the model's
  "carries what search misses" rule earns nothing here. See `.ai/DECISIONS.md`.
- 2026-08-28: Closed the hygiene backlog and made a killed sweep say what it
  cost. `--detach` re-launches to a log so a long sweep outlives whatever started
  it, and a signal now names the cell that was in flight — its spend leaves no
  record and nothing can recover that, but it no longer vanishes silently.
  `timedOut` is stored as a field instead of surviving only as prose inside a
  diagnostic. `perFile` names a trap task with no surviving run rather than
  dropping it, which was the one place the never-omit contract was broken. The
  degraded-section detector no longer mistakes a bold finding for an absence.
  `.ai/CONTEXT.md` and the schema's own description had drifted and now say what
  is true.
- 2026-08-28: Built the baseline path, which the report had been asking for since
  the rewrite while nothing produced it. The reader was worse than absent: it
  compared `stored.compatibility` against `scorecard.compatibility`, a field the
  scorer has never returned, so a baseline written with that block would have
  refused every delta forever and one written without it would have compared
  across exactly the changes the check exists to catch. Also fixed the positional
  `--baseline` parse, and the header now prints the real scoring identity instead
  of a hardcoded "2" for a matrix field that does not exist.
- 2026-08-28: Decided the benchmark agent receives no instruction file from any
  scope, and recorded it — the SDK rewrite had silently dropped the subject
  repository's own `AGENTS.md` (13,013 bytes) and `.claude/` tree, which the
  mechanism it replaced had kept on purpose. No condition rotation: this records
  what the instrument already does. Added a tripwire for the leak class that
  caught nobody's eye in August, reading the size of the prompt the runtime built
  out of telemetry already recorded. It is a tripwire and the report says so; the
  isolation itself is still declared rather than observed, which is the open item.
- 2026-08-28: Split the message stream out of the evidence sibling. Three files
  per attempt now; the stream is gitignored and the record names its sha, so
  integrity no longer depends on the bytes being in version control. Stops the
  growth — it does not shrink the 13 MB already committed, which would need the
  branch's history rewritten and is a separate decision. Capture rotated
  `16ee1744fdbb` → `9582a81f6890`, which is free; every stored record still
  validates and reads.
- 2026-08-28: Closed six instrument defects found by auditing the cost history.
  The compaction stage now refuses anything it cannot expand back, which is what
  had let it drop `flowCount` from every shared-element row while its own commit
  message said nothing was dropped; a repository-root path is no longer corrupted
  by the directory table; a run whose condition was never read back is refused
  instead of counted; `--plan` prices only the cells that will run, keys on the
  model, pools only within one condition, and reports the ceiling `--budget`
  enforces rather than a range readers took for a bound; and the report now says
  where in a run the thinking fell. 68 tests, up from 52, including the first
  covering the render modules and `reasonRunIsInvalid`. No identity rotated.
- 2026-08-27: Ran the first sweep with telemetry on every cell. Matrix
  `1158c3d13780`, condition `c2da95155c74`, 8/8 valid, $8.30. **No-difference at
  +0.0 pp** — all four trap cells scored 11 of 24 files in both arms — with the
  floor unharmed. Telemetry agreed with the message stream on 8 of 8 runs, 256
  main-loop requests corroborated, and `query_source` named the zero sub-agent
  count rather than leaving it inferred. Two findings: the session-title generator
  reads the document too (51,040 input tokens against 4,376 in control), and four
  files the document names by full path were missed by both treatment runs.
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

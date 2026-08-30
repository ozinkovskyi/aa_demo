# Current Handoff

## Last Updated

2026-08-29

## Last Agent

Claude Code, after re-buying v2 as a control recount

## Current Goal

**No ordering of arms should be published from n=2.** `v2` was bought a second time
on a cold cache and its cost moved 37% on an identical prompt; pooled at n=4 the
cheapest-per-correct-file ranking reversed back to `v4`, the third such reversal in
two days. `v2`'s own spread across one prompt is 43% where the spread between all
eight arms is 36%. Quote spreads, not means.

The size line is **closed**. Eight-fold range measured and nothing moved, and the
per-file table says why: of 24 answer files, 8 are named by every arm always and 11
by nobody ever. The live question is unchanged and now three times confirmed:
**the agent is handed the path and does not name it.**

## v4: bought, and what it says

v4 is v2.1's file-level, meaning-first shape with the remaining budget spent on
length — 140 characters for a file an ordinary feature search reaches, 450 for one
it does not, no graph. `MODEL.v4.json` 14,841 bytes; `MODEL.v4.toon` 13,301 bytes.

Bought as one single-arm sweep: 4 cells, $2.66, matrix `4325da7021a5`, condition
`2d9450c04cc7`. All four succeeded, left the arena clean, did not time out, and
reconciled to zero residue on all four token fields.

`window-surfaces` (trap, 24 files), every paid run of every arm:

| arm | bytes | n | recall | precision | $/cell | thinking | wall |
|---|---:|---:|---:|---:|---:|---:|---:|
| `toon` | 57,929 | 10 | 45.4% | 86.1% | $1.81 | 34,244 | 524s |
| `v31` | 14,843 | 2 | 43.8% | 81.5% | $1.53 | 36,110 | 493s |
| `v4` | 13,301 | 2 | 43.8% | 91.3% | $1.28 | 23,898 | 378s |
| `control` | — | 10 | 43.3% | 95.8% | $1.63 | 23,952 | 431s |
| `v21` | 12,907 | 2 | 41.7% | 80.1% | $1.41 | 26,910 | 393s |
| `v3` | 14,463 | 2 | 41.7% | 81.2% | $1.60 | 34,668 | 476s |
| `v2` | 13,231 | 2 | 39.6% | 83.0% | $1.11 | 25,255 | 366s |

Floor `declarative-delete`: all seven arms 100% recall at 100% precision; v4 is the
cheapest to get there, at 36 thinking tokens against control's 154.

Three readings, in order of how much they should change what is done next:

1. **The full model beats the bare repository by 2.1 pp.** Ten runs each side. The
   indistinguishable threshold, fixed before the first run, is ±10 pp; `toon`'s own
   spread is 12.5 pp. The 50.0% reported earlier the same day was the top two rows
   of ten — a reader that pooled by `cellId` had been dropping nine paid `control`
   runs. Pool by record, never by `cellId`.
2. **Precision falls under all six treatment documents**, 80.1–91.3% against 95.8%,
   with no overlap — the only column where the separation is complete. With recall
   it names the mechanism: the full document moves the agent from naming 10.9 files
   to 12.8, of which 0.6 extra are correct.
3. **9 of the 13 files both v4 runs missed are written verbatim in v4's own
   document**, matched on expanded full paths. The bottleneck is the inclusion
   criterion, not the map, the budget or the encoding.

The run-side extension of 2026-08-29 did put `window-surfaces` ground-truth files
into the document, so treatment-against-control on that task is unclean — but it
bought no recall, since those are the files still being missed. Rendering-against-
rendering comparisons on it stay honest; the treatment-against-control claim needs
a fresh trap task.

Seven arms are registered. Tests pass 110/110 and generated schema types are
current.

## v5: the same feature at 8 KB, built and not bought

`MODEL.v5.json` 7,849 bytes, `MODEL.v5.toon` 7,164 — against v2's 14,773 / 13,231.
It names **exactly the same 60 files as v2**, no more and no fewer, verified by
expanding both documents' paths and comparing the sets.

Where v2's bytes go, measured before anything was cut: `files` 10,267 of 14,773, of
which `why` is 6,772 and paths 2,234; `completeLists` 1,998; `directories` 905;
`entryPoints` 590; `howToRead` 408; `purpose` 402.

Compression was checked first and cannot pay for this. v2's note corpus repeats
**no six-word phrase at all**, and every repeated four-word phrase in it accounts
for 73 bytes of 6,831. Halving the budget is a decision about what to say.

Four reductions, each with the number behind it:

| reduction | saved | why it is not content |
|---|---:|---|
| notes that only describe their file | 3,549 | 38 of 51 search-reachable files restate what opening them says; 15 state a change trigger and keep it |
| directory table rebuilt over any prefix | 687 | v2 tables 3 directories no row mentions and 3 used once; a prefix table reaches `apps/webapp/app`, shared through six leaf directories a parent-only table cannot express |
| `scope` on a checked list | 580 | English restatement of the path arguments in the command beside it |
| `entryPoints` | 590 | all 7 paths are already in the file list; only 7 names were unrepeated |

Shape: `files` is a `|`-joined list of the files with nothing to add, `notes` is
rows of `{file, why}` for the rest. Their union is all 60 and no path is in both.

The path work lives in `scripts/render-paths.mjs`, split off because it changes
when what a path costs changes and a document changes when what it says changes —
the same seam `render-compact.mjs` keeps against `render-data.mjs`.

**A defect older than v5 was found while reading its output.** The sentence
splitter `text.match(/[^.]+\.(?:\s|$)/g)`, used by v2, v2.1, v3, v3.1 and v4,
cannot cross a period that is not a sentence end — `TaskSchedule.active`,
`Date.now()`, `Intl.supportedValuesOf` — so `String.match` skips to the next
candidate and **silently discards everything before it**. On this model that is
**9 notes of 122**: the reader is handed `active must be true.` where the model
says `Both TaskSchedule.active and TaskScheduleInstance.active must be true.`
v5 splits on the boundary instead and keeps every character. The five earlier
documents still carry the fragments; fixing them changes their bytes, which
changes `promptSha256`, which re-buys every treatment cell — so it is a task, not
a patch.

v5 also **executes** the `dN/name` rule the family only ever stated in prose:
`expandVersionFive` expands the document and `render-model.mjs` refuses to write
it unless the result equals the path set the model declares. That gap — full paths
checked before compaction, encodings round-tripped after it, the expansion inside
neither — is where a wrong id or a stale table was undetectable.

The budget is asserted on **both** encodings. v2 and v4 budget the JSON, v3 the
form its arm is handed; at 15,000 those readings differ by more than a tenth of
the document, and 8,000 is where that stops being ignorable.

v5 is a budget point, not a controlled sibling: it changes four things at once and
a difference against v2 cannot be attributed to any one of them. At 8,000 bytes no
configuration changes one variable and still fits.

Registered and bought: 4 cells, **$3.16** against $2.18–$3.79 quoted before
approval, matrix `02a2aa102aae`, condition `ff473341ffbf`. All four succeeded, left
the arena clean, did not time out, reported their tools as exactly
`Glob, Grep, Read, StructuredOutput` with zero sub-agents, and reconciled telemetry
against the message stream to zero residue on all four token fields. 119 tests pass,
nine of them v5's.

`window-surfaces` (trap, 24 files), every paid run of every arm, pooled per record:

| arm | bytes | n | recall | precision | named | $/cell | thinking | wall |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `toon` | 57,929 | 10 | 45.4% | 86.1% | 12.8 | $1.81 | 34,244 | 524s |
| `v31` | 14,843 | 2 | 43.8% | 81.5% | 13.0 | $1.53 | 36,110 | 493s |
| `v4` | 13,301 | 2 | 43.8% | 91.3% | 11.5 | $1.28 | 23,898 | 378s |
| `control` | — | 10 | 43.3% | 95.8% | 10.9 | $1.63 | 23,952 | 431s |
| `v21` | 12,907 | 2 | 41.7% | 80.1% | 12.5 | $1.41 | 26,910 | 393s |
| `v3` | 14,463 | 2 | 41.7% | 81.2% | 12.5 | $1.60 | 34,668 | 476s |
| **`v5`** | **7,164** | 2 | 41.7% | **95.5%** | 10.5 | $1.54 | 25,781 | 397s |
| `v2` | 13,231 | 2 | 39.6% | 83.0% | 11.5 | $1.11 | 25,255 | 366s |

Floor: all eight arms 100%/100% across 34 runs; v5 holds the lowest thinking of any
arm at 29 tokens both runs, against control's 154 mean.

### The per-file table, which had never been printed

Of the 24 answer files, across 32 paid runs under eight conditions: **8 are named by
every arm always, 11 have never been named by anyone once.** All eight conditions
differ on **five files**, and materially on one — `scheduleWindow.server.ts`, where
`v31` took both runs, control took 4 of 10 and four arms of eight took none. The
unreached ceiling is 13 of 24, **54.2%**; the best single run ever recorded is
`toon` at 50.0%. **Seven of the eleven universally-missed files are written verbatim
in v5's own document.**

This is why every comparison here has read as noise. There has not been much signal
to have, and any further document of any size will move the same five files.

### Three readings

1. **The budget does not bind, over an eight-fold range.** The size line is closed.
   `v4` / ≤15 KB is adopted as the **product** answer, recorded as a product choice
   rather than a measured win — the v4↔v5 gap of 2.1 pp is literally one file in one
   run (v4 scored 10 and 11 correct of 24; v5 scored 10 and 10).
2. **v5 is the only treatment document that matches control on precision** — 95.5%
   against 95.8%, where every other treatment document sits at 80–91% — while naming
   the fewest files of any arm. The descriptive notes it dropped are the best current
   candidate for what makes the other documents pad their answers. This is the live
   lead v5 produced.
3. **Smaller is not cheaper, and cheapest is not best.** Cost tracks turns
   (Pearson r = 0.760 over 32 trap runs), not bytes, and barely tracks recall
   (r = 0.287). `v2` is the cheapest arm and the cheapest per correct file
   ($0.117 against `v4`'s $0.122) because it stopped searching earliest — 50 turns,
   2.43M cache tokens read, 9.5 correct files. Its price and its recall are one line.
   `v5` ran the other way: 64 turns and 4.04M against `v4`'s 54 and 3.23M, the
   smallest document making the agent search more to no effect. **This corrects the
   2026-08-29 claim that `v4` was the best cost-per-result of the seven arms.**

Caveat carried in every table above: the comparison is **cross-condition** — v5 under
`ff473341ffbf`, everything else under five earlier conditions — because registering
an arm rotates the whole-file hash of `arms.mjs`.

## The v2 recount: what a replication cost and what it overturned

`v2` was re-bought alone on a cold cache — 140 idle minutes, past the one-hour TTL —
to test whether its $1.11 a cell was a cache-position artifact. 4 cells, **$3.13**
against $2.18–$3.79 quoted, matrix `02a2aa102aae`. Clean replication: `promptSha256`
`1566e627cf98…` on both sets, task and ground-truth shas identical, condition
differing only by `arms.mjs` registry entries. All four clean, zero residue,
`estimatedUsd` matching per-model `costUsd` to $0.00000000.

| | warm n=2 | cold n=2 | change |
|---|--:|--:|--:|
| $ / trap cell | $1.1090 | $1.5163 | **+36.7%** |
| turns | 49.5 | 54.5 | +10.1% |
| cache read | 2.43M | 3.69M | +51.6% |
| output | 33,865 | 40,849 | +20.6% |
| thinking | 25,255 | 31,338 | +24.1% |
| recall | 39.6% | 41.7% | +2.1 pp |

The prediction registered before the purchase named **turns** as the observable,
because a cache changes the price of a turn and never how many are taken. Turns rose,
so it is not the cache. Decomposed against a rate card recovered from the records
themselves — $2/M in, $10/M out, $0.20/M cache read, $2.50/M cache write, which
reconstructs the billed figure to the cent on all four runs — the +$0.4074 a cell is
**21% cold start** (cache write) and **79% the agent working more**.

Pooled at n=4, `v2` is $0.135 a correct file against `v4`'s $0.122. **`v4` is cheapest
again and the 2026-08-29 correction was wrong.** `v2` remains last on recall (40.6%)
and precision (81.4%) — the only claims about it that survived doubling the sample.

### The number that should govern every table after this

| | |
|---|--:|
| `v2`'s cost spread, one identical prompt, 4 runs | **43%** |
| cost spread between all eight arms | **36%** |
| recall spread inside `toon` (n=10) | **12.5 pp** |
| recall spread between all eight arm means | **4.8 pp** |

Equal n does not repair it. One pass per arm, switching from each arm's first run to
its last: `v2` moves 8th → 3rd, `v31` moves 2nd → 7th, `toon` 3rd → 1st. Same data,
same n, only the selection rule changed.

Precision is the exception — it is markedly more stable than recall, with `v5` and
`control` holding the top of that column under both selection rules and
`v3`/`v31`/`v21` the bottom.

## What exists now

`scripts/bench/` is one spine — capture, record, derive, render — replacing a
shell-out to the `claude` CLI plus scraping Claude Code's transcript files.

| stage | modules |
|---|---|
| condition | `agent.mjs`, `arms.mjs`, `brief.mjs`, `document.mjs` |
| capture | `session.mjs`, `capture.mjs`, `arena.mjs` |
| record | `record.mjs`, `matrix.mjs`, `identity.mjs` |
| derive | `score.mjs`, `cells.mjs`, `audit.mjs` |
| render | `report.mjs`, `sections-*.mjs`, `format.mjs` |
| entry | `run.mjs` (one cell), `sweep.mjs` (a matrix) |

85 tests pass, up from 10.

## The accounting, and why it is now exact

Per-pass usage reconciles to **zero residue on all five token classes** against
what the main loop was billed — verified on every run produced so far. The old
harness could not do this: it read `output_tokens` from assistant messages, which
is a placeholder written before generation, so a per-pass sum was wrong in a way
that looked plausible. Pairing `message_start` with `message_delta` under
`includePartialMessages` gives the real figure.

- `usage.byModel` is the whole tree including sub-agents and is the field for
  token accounting; `usage.mainLoop` excludes them and is stored beside it so the
  two can never be conflated. The SDK documents that `usage` undercounts as soon
  as anything is delegated.
- Per-model rows carry `costBasis`. A row marked `unknown` was priced at a guess
  at the default model's rate and must not be summed with the others.
- Every dollar figure is the SDK's own estimate from a price table bundled at
  build time, and the report says so wherever one appears.
- There is no summed `totalTokens`. Adding cache reads at face value produced a
  figure dominated by re-reads that was not billing-weighted; the schema now
  refuses the field.

## Three identities instead of one

`instrumentSha256` was doing three jobs and was wired backwards: it covered
`bench-run.mjs`, so improving a failure diagnostic orphaned every paid cell,
while the verdict thresholds sat in a file no hash covered at all. Now:

- `conditionSha256` — what the agent is. Rotating it makes runs incomparable.
- `captureSha256` — what gets written down. Rotating it costs nothing; the
  report names any section it cannot fill.
- `scoringSha256` — how a record is read. Everything re-scores for free, and a
  baseline refuses a cross-version delta.

`assertDisjoint()` proves the three cover disjoint source.

## What running real cells found

Reading back the condition the runtime actually assembled caught three leaks that
a naive port would have shipped:

1. **`mcpServers: {}` does not mean no MCP.** The first sealed run had the
   operator's own `claude.ai Google Drive` and `claude.ai Postman` servers
   attached to the benchmark agent. `strictMcpConfig: true` fixed it, 2 → 0.
2. **`settingSources: []` isolates filesystem settings only** — not skills, not
   MCP, not slash commands. Each needs its own switch.
3. **`skills: []` does not empty the discovered list.** It does not need to: the
   `Skill` tool is not granted and the cached prefix was byte-identical at 8,708
   tokens with and without, so the check asserts on capability and merely records
   discovery.

Two bugs were found only by running the real path, not by tests:

- `verifyMatrix` compared `sha256(condition)` against `conditionSha256`, which
  can never hold — the identity also covers source the matrix does not carry.
- The floor section reported **harm** for an arm that had simply not run, because
  `null < 1` is true in JavaScript. That is the most damaging thing this report
  could get wrong. Fixed, with a test.

## Other defects closed

- `createdAt` left the hashed matrix core, so the same experiment has the same id
  whenever it is asked for. Demonstrated: the new `--plan` prints the same id
  twice in a row; the old one prints a different id every second. This is the
  defect that made an interrupted sweep re-buy every cell.
- Cells run in-process with a per-cell `try`, so a failure is a value the sweep
  reports. The old driver spawned a child with a bare `catch {}` and lost the
  reason to the terminal.
- Tool targets are read per tool. The old reader took `file_path ?? command`;
  `command` is a Bash field and Bash is not granted, so every Grep and Glob
  contributed nothing to the "opened though already named" column. One real cell
  made 18 tool calls of which the old reader would have seen 4.
- `cells.mjs` checks `actualModel`, not only `requestedModel` — the open item
  `.ai/TASKS.md` has been carrying.
- Per-cell wall-clock timeout and `maxBudgetUsd` ceiling. The old runner had
  neither.

## Verification

- `node --test test/*.test.mjs` — 85/85.
- `node scripts/generate-schema-types.mjs --check` passes.
- `node --check` on every script; `git diff --check` clean.
- One floor cell end to end through `run.mjs`, its record read back and audited.
- A full report rendered from that record: all twelve sections present.

## State of the old stack

Everything superseded now lives in `scripts/legacy/` — 20 modules, frozen, never
extended. `scripts/` holds only shared helpers and the model tooling; the benchmark
is entirely under `scripts/bench/`.

All three generations of evidence on disk still render:

| path | reads | rendered by |
|---|---|---|
| protocol v0 | `results/*.json` | `legacy/bench-report.mjs` |
| protocol v1, CLI runner | `runs/<matrixId>/` | `legacy/bench-report-v1.mjs` |
| current | `runs/<matrixId>/` (record v2) | `bench/report.mjs` |

Two fixes made during the move, both one-off:

- `legacy/bench-report.mjs` had `GENERATED = ["results", "reports"]`, missing
  `matrices` and `runs`, so it walked a directory of run records and died with
  `EISDIR` on every project. It now runs for the first time since protocol v1
  landed.
- Both legacy reporters print a banner at the top of every report they generate.
  The v0 one states that its symbol matching and its flat-mean verdict are rules
  this protocol forbids, and that 44% → 46% there and 43.8% → 45.8% under the
  current rule are the same sweep read two ways. The v1 one states that its cells
  were run by a different agent on a different runtime, so no delta crosses that
  boundary.

Neither legacy path can mint a matrix or spend: the old instrument hashes files
that have moved. That is what retired means here — the evidence stays, the
spending path does not.

The two legacy test files moved with their modules and still pass.

## Artifacts on disk that need a word

- `bench/trigger-dev-d98f64bb0/matrices/1d515189c5fd…` — the exploratory matrix
  used to verify the new runner end to end. One valid cell of four. Real
  evidence, deliberately kept.
- `bench/trigger-dev/matrices/445a87fe841e…` — a complete 16-cell confirmatory
  matrix with no reconciling runs and no report, predating this work. Nothing on
  disk explains it; it appears to be the attempt whose sixteen cells were refused
  by the malformed answer schema.

## The first sweep on the new spine

Matrix `5084d9031b2a`, condition `be44db67a13c`. 8/8 valid cells, **$7.19**, 31
minutes, arena clean.

**Verdict: no-difference.** Trap recall 41.7% control against 43.8% treatment,
+2.1 pp. Floor 100%/100%, no harm. The same +2.1 pp the previous sweep found on a
completely different instrument — four measurements now agree on this task.

All 8 runs reconcile to the token. Read the gap beside the spread: the widest
gap between repetitions of one arm on one task is **+8.3 pp**, against a
no-difference band of ±10. The noise is four times the signal, so the reading
means this task set cannot resolve a difference this small, not that none exists.

The per-file matrix is the finding. The document names 15 of the 24 answer files;
the arms named 11–12. Four the document names by full path were missed by every
run, including `scheduleTiming.ts`, whose `parseScheduleWindow` the document calls
"the only definition of the public window grammar" — on a task about surfacing
windows. Third independent result pointing the same way: the gap is not missing
knowledge.

The treatment arm did less work for the same answer: 35 against 40 tool calls per
run, and 34% fewer bytes read.

## Three fixes made after the sweep, and what they cost

Prompted by a fair challenge: the report showed no sub-agent count, only an absent
row and a sentence.

1. **The Agents section now states the zero.** A sub-agent row is always drawn,
   with the Agent tool-call count beside it, and the sentence distinguishes a zero
   that was *enforced* from one the agent *chose*. Free — `sections-cost.mjs` is
   in no identity, which is the split doing its job.
2. **`forwardSubagentText: true`** added to the condition. Sub-agent messages
   reach the stream only with it set. Nothing delegates today, so it changes no
   run — but a condition that granted the Agent tool without it would report
   per-agent tables that under-count while cost totals stayed right.
3. **`agentsAvailable` recorded** in the observed condition. Without it a record
   proves no agent *ran*; with it, that none was *offered*.

2 and 3 rotate the condition: `be44db67a13c` → `37ed061de793`. The completed
sweep is **not** orphaned — its matrix and runs both carry the old hash, so they
still match each other and the report regenerates unchanged. Only future sweeps
are non-comparable with it.

A fourth defect surfaced while fixing the third: `captureIdentity` hashed
`$defs.runRecord`, which is full of `$ref`s, so adding a field to
`observedCondition` changed what every run records **without rotating the capture
hash**. An identity blind to its own subject is worse than none. `recordShape()`
now resolves the reference closure, with a test.

The sub-agent count of 0 rests on three lines of evidence of differing strength.
The decisive one is independent of this code: `byModel` minus `mainLoop` is zero
on all four token classes across 8 runs, and the SDK defines those two fields as
differing by exactly the delegated spend.

## Native OpenTelemetry is now part of the runner

The accounting was checked against a third, independent pipeline. Claude Code's
native OTel works through the Agent SDK; a local OTLP sink over Node's own http
was enough, no collector and no change to the condition — `queryOptions` spreads
`process.env` into the child, so the telemetry variables travel on their own.

On one floor cell, OTel's per-request `claude_code.api_request` events against
the folded message stream against `modelUsage`:

| | OTel | stream | modelUsage |
|---|---:|---:|---:|
| requests | 7 | 7 | — |
| input | 14 | 14 | 14 |
| output | 1,313 | 1,313 | 1,313 |
| cache read | 76,333 | 76,333 | 76,333 |
| cache write | 7,129 | 7,129 | 7,129 |

Exact agreement on every class, and OTel's summed cost matched `total_cost_usd`
to the cent ($0.04732).

Two things it settled that inference only suggested:

- **The housekeeping model is session-title generation.** OTel labels its request
  `query_source: generate_session_title` — 1,009 in, 13 out, matching `modelUsage`
  exactly, with zero stream passes. The "billed with no observed pass" line in the
  report is that request, now named rather than deduced.
- **No sub-agent by label.** The only `query_source` values were `sdk` and
  `generate_session_title`. Nothing carried a sub-agent label, which agrees with
  the zero delegated passes in the stream and with `byModel − mainLoop = 0`.

Console exporters are useless here: they write to the child's stdout, which the
SDK consumes as the message stream, so nothing reaches the `stderr` callback. An
OTLP endpoint is the only workable route.

**It is now wired into every cell.** `telemetry.mjs` opens a sink on an ephemeral
port before the query and closes it after a settle; the record carries
`telemetry.bySource` and `telemetry.agreement`, and the report prints a
requests-by-subsystem table in the Agents section with a line saying whether the
two pipelines matched. Verified end to end on a fresh cell: 4 telemetry requests
against 4 stream passes, residue zero on all four classes, `sdk` $0.03779 and
`generate_session_title` $0.00107 matching `modelUsage` exactly.

Placement was not obvious and got fixed once: the exporter *settings* first lived
in `telemetry.mjs`, which meant `agent.mjs` imported a capture file and an edit
there would have changed the child's environment without rotating the condition —
the exact leak the three identities exist to prevent. Settings now sit inline in
the condition; the sink and the parsing stay in capture. The endpoint is an
ephemeral port and is deliberately not hashed, like the arena path.

Condition rotated again for this: `37ed061de793` → `c2da95155c74`. Telemetry is
emitted only while a run happens, so it can never be added to a finished sweep —
`5084d9031b2a` has none and its report says so rather than leaving a gap, and
`1158c3d13780` below is the first with telemetry on every cell.

## The sweep on the current condition, with telemetry

Matrix `1158c3d13780`, condition `c2da95155c74`. 8/8 valid cells, **$8.30**, arena
clean, every run reconciling to the token. The first sweep where each cell carries
all three pipelines.

**Verdict: no-difference at +0.0 pp.** Not close — identical: all four trap cells
scored 11 of 24 files, 45.8% in both arms. Floor 100%/100%, no harm.

Telemetry agreed with the message stream on 8 of 8 runs, 256 main-loop requests
corroborated request for request. `query_source` was `sdk` (256) or
`generate_session_title` (8) and nothing else, so the zero sub-agent count is now
read off a label rather than inferred from a missing `parent_tool_use_id`.

Two things this sweep could show that the previous one could not:

- **The session-title generator reads the document too.** `generate_session_title`
  took 51,040 input tokens in the treatment arm against 4,376 in control — 11.7×,
  because it is fed the opening prompt. Worth 1.1% of that arm's cost, and until
  now it was the unexplained haiku line the report called "billed with no observed
  pass".
- **The document is not being believed.** Four files it names by full path were
  missed by *both* treatment runs: `scheduleWindow.server.ts`,
  `checkSchedule.server.ts`, `scheduleTiming.ts` and `schemas/schemas.ts`. That arm
  still made 93 searches and opened 23 files the document had already anchored.
  Fourth independent result pointing the same way.

The document cost 29% more for identical recall — $4.67 against $3.63, on 32% more
context at the last pass. Stated rather than scored: cost is never combined with
quality here.

Read the +0.0 pp beside the spread. Cells on the same task and arm ranged 43 to 81
passes and $1.34 to $2.88, a 1.8× spread in cost. One trap task at two repetitions
cannot resolve a small difference; the reading means this task set is too coarse,
not that no difference exists.

Two operational findings. `--plan` under-priced the sweep — $6.89–$7.61 against
$8.30 actual — because it extrapolates from stored runs and this task's per-cell
variance is wider than that method assumes. And the sweep was killed mid-cell by a
10-minute tool timeout, then resumed correctly by re-running the same command: the
resume path works, but the killed cell spent money no record captured, so recorded
spend is a floor rather than the total.

## Six defects closed on 2026-08-28

Found by auditing the cost history rather than by testing, which is the pattern
worth noting: each had been shipping for weeks under a green suite.

| what | where | how it was invisible |
|---|---|---|
| compaction dropped `flowCount` | `render-compact.mjs` | the round-trip check runs on the *already-compacted* object, so the compaction sat between two checks and inside neither |
| a root-level path was corrupted | `render-compact.mjs` | `slice(0, lastIndexOf("/"))` returns `-1`; no model declares a root file, so it never fired |
| an unverified run counted as valid | `run.mjs`, `cells.mjs` | `observed` is not a required field and the reader guarded on its presence rather than demanding it |
| `--plan` under-priced | `sweep.mjs` | it summed best-case-everywhere against worst-case-everywhere — the range of the mean — and re-quoted cells already paid for |
| thinking had no mechanism | `sections-cost.mjs` | per-pass `thinkingTokens` was captured all along; only the rendering was missing |

The compaction fix is the structural one. `expandFeatureData` is `howToRead`
written as code, and until it existed the expansion rule had **no executed
implementation anywhere** — the benchmark deliberately reads file lists from the
model rather than the rendered document precisely so it would not have to write
that rule a second time. A rule nothing runs is a rule nothing checks.

**No identity rotated.** Condition stays `c2da95155c74`, capture stays
`16ee1744fdbb`; `render-compact.mjs`, `sweep.mjs`, `cells.mjs`, `run.mjs` and
`sections-cost.mjs` are in none of the three sets. But the render fix is only
free while the models are **not** re-rendered: restoring `flowCount` adds 50
bytes to `MODEL.toon`, and that file's sha is inside every treatment `cellId`.
The checked-in documents were deliberately left alone.

The new trajectory table already says something. The treatment arm puts 25.5% of
its thinking in the first third against control's 16.6%, and its peak pass falls
53.4% through the run against control's 74.3% — it reasons *earlier*, which is
what an arm working on what it was handed looks like rather than one working on
what it found.

## What is still declared rather than observed

The one gap worth carrying forward. `assertObserved` reads back tools, permission
mode, MCP servers, agents and model. Nothing about prompt composition — and raw
API bodies are deliberately not captured, so the instrument that caught the
operator's `~/.claude/CLAUDE.md` inside ten paid runs on 2026-08-25 does not
exist any more. `settingSources: []` is also **partial by measurement**: every
record shows `skillsDiscovered: 16` and `slashCommandsDiscovered: 48`, so the
runtime still walks operator-scope filesystem; the defence is that none of it is
reachable, which is a claim about reachability and not about the seal.

That file does not currently exist on this machine, so the next sweep is clean by
accident rather than by construction.

The tripwire now in the Reconciliation section narrows this without closing it.
Repetitions of one arm on one task are handed byte-identical text, so the size of
the prompt the runtime builds should not move between them; the session-title
generator's input measures that size and telemetry records it. Verified stable to
the token on all four pairs on disk — 1,009/1,009, 12,675/12,675, 1,179/1,179,
12,845/12,845 — while the obvious alternative signal, the first request's cache
write, reads 8,708 against 1,113 for one such pair and is a function of the cache
rather than the prompt.

A free by-product: 12,675 − 1,009 and 12,845 − 1,179 are both exactly **11,666**,
so the document's size is now confirmed independently on two different tasks.

## The extension did not move recall, and that is the result

Matrix `0ac5babfda04` on document `a3486528dd9e`: 41.7% against 41.7%, floor
unharmed, $6.65. The ceiling rose 62.5% → 70.8% and **both newly named files were
missed by every cell**.

That is the first sweep able to separate two explanations that had been
indistinguishable. The arm does not name what the document holds, and it is not
because the document was missing it.

What the document does do is make the arm read less — 127,494 bytes per run
against 84,590 — but that is not a trade, and describing it as one was wrong.
Decomposed against the SDK price table, which reproduces the cost rows to the
cent: cache read +$0.2720 (42%), output +$0.2694 (42%), cache write +$0.0505,
haiku +$0.0554.

The reading saving is 42,904 tokens. The context gap is **31.7× larger**, and 99%
of it is the document itself — 11,666 tokens across 115 passes is 1,341,590
against an observed 1,360,198. The document is paid on every pass; reading is
pulled in once. The +68.9% thinking is on top of that, not instead of it, so cost
rises from both directions.

**Resolved 2026-08-29: the model now carries the timing surface.** Ten elements
and a constraint, derived by readers barred from `bench/` working from the source
and from the search terms the agents themselves used. Document
`a3486528dd9e` → `cee893c5c969`, ceiling 70.8% → 79.2%. The cost is that
`window-surfaces` is spent as a clean trap — four added files are in its ground
truth — and a fresh task is needed. See `.ai/DECISIONS.md`.

The thinking half is now explained, and it is not a separate finding from the
missed files — it is the same event. Two thirds of the gap falls after searches
for the nominal-against-effective timing the document asserts and does not locate;
those searches return 565 bytes on average against control's 828, and the single
largest reasoning pass in the series — 12,674 tokens — follows a grep that
returned **sixteen bytes**. Thinking per 1k bytes read is 184.5 against 92.4,
exactly double.

The chain: the document says a scheduled run has two times, the arm looks for
where that surfaces on a run, the answer is in files the boundary derivation put
outside this feature, the grep comes back empty, and the arm reasons at length
instead of naming them. A true claim without an address costs more than no claim.

The thinking text is encrypted — every block carries a signature and an empty
string — so this is attribution by position, never by content.

The early-thinking reading weakened rather than strengthened on a bigger
document — 15.6% of thinking in the first third against 25.5% last time — which
is the opposite of what "working on what it was handed" predicts.

## The timing extension worked and recall still did not move — matrix `67154530c2f1`

8 cells on document `cee893c5c969`, $7.00, inside the $5.65–$10.45 quoted before
approval. All 8 reconcile to the token; the assembled-prompt tripwire found the
same size on every repetition of every pair. Written up in
`~/Obsidian/aa_demo_2.0/benchmarks/2026-08-29-timing-extension-result.md`.

Two predictions were registered before the cells were bought.

**Confirmed, sharply.** Timing-flavoured tool calls in the treatment arm fell from
a stable 33–41% across three prior matrices to **11%, 14%**, while the control held
at **28%, 28%** — its prompt did not change, which is what makes this a reading of
the document rather than of the day. The mechanism was identified correctly and
writing the answer into the model removed it.

**Unresolved.** The thinking gap came in at +54.5%, against a historical spread of
25.0%, 61.4%, 69.3%. Not distinguishable from run-to-run variance at four cells.
Neither confirmed nor refuted, and saying so is cheaper than another sweep.

**Recall did not move:** 43.8% control against 45.8%, +2.1 pp, no-difference. The
floor is unharmed at 100/100 both arms. The contamination was stated in advance —
four added files are in this task's ground truth, so a rise would have been
ambiguous and an absence would be clean. It came back clean.

### The finding: the arm opens the file and does not name it

The per-file table alone says the document names eight answer files no run named.
The tool log says more. **Every run opened four to six answer files it then left
out of its answer**, and four of the treatment arm's five are files the document
names and anchors — `RunPresenter.server.ts`, `v3/schedules.ts`,
`scheduleTiming.ts`, `packages/core/.../schemas.ts`.

So on those files the chain is complete and still fails: the document named it,
the agent opened it, read it, and decided it did not need to change. That is not a
discovery failure. Every model change so far has aimed at the map — at whether the
agent can *reach* the file — and the bottleneck measured here is downstream of
reaching it. Further extension does not address it.

Not yet distinguished, and it must be settled from the source rather than from any
answer: whether the agent is wrong about those files, or whether a merged PR
carries files a reasonable engineer would not call part of the change.

## Arms can now be bought one session at a time

`--only-arm <arm>` filters what a sweep spends on. Two sessions, one arm each,
fill one matrix: `matrixId` is a pure function of the experiment, `cellId` carries
the arm but neither the matrix nor the other arms, so the second session computes
the same id independently and sees the first's cells as valid. Comparison is the
ordinary report over one matrix — deliberately no second matrix and no cross-matrix
comparison path, so nothing new can compare incompatible things. The guard
requiring a control arm and a treatment arm stays, which is also what keeps the
floor mandatory.

A half-filled matrix was already safe to report on and this was verified rather
than assumed: the verdict prints `no reading — N of M trap tasks have runs in both
arms`, and the floor requires both figures before calling anything harm.

**What it costs:** counterbalancing. Consecutive cells share a warm prompt cache
and the first after a cold one pays alone, so an arm bought as a block carries that
bill every time. The Cost section now derives the purchase order from the runs'
own `startedAt` and says which happened — evidence, not a flag, so it also catches
a matrix accidentally filled in blocks by a resume. The claim is bounded to cost:
a cache changes what a prefix costs, never what it says.

Isolation between arms was checked before building any of this, and it holds
observably in `67154530c2f1`: the runtime reported its tool list back as exactly
`Glob, Grep, Read, StructuredOutput`, the agent's one `Bash` attempt returned an
error, and the assembled-prompt tripwire found the same size on every repetition of
every pair. Session-splitting was therefore built for sequencing convenience, not
to close a leak.

No identity rotated — `c2da95155c74` before and after — so the eight paid cells
stand. 90 tests, five new, each verified to go red against a broken implementation.

## A second document, and the first result that says size mattered

`MODEL.v2` is 13,231 bytes against 57,789 — the file as the unit instead of the
symbol, and `why` rationed by the model's own search-reach rule from
`whatIsLeftOut`, which `earnsAPlace` had never actually enforced. Rendered by
`scripts/render-minimal.mjs`, lossy by construction, never round-trip checked and
budget checked instead.

Matrix `fa02f88bd3cd`, three arms in one matrix, 12/12 valid, $8.69, all
reconciling to the token.

| | control | toon | v2 |
|---|---:|---:|---:|
| document | — | 57,789 B | 13,231 B |
| trap recall | 43.8% | 50.0% | 39.6% |
| cost, 4 runs | $3.256 | $3.136 | $2.294 |
| passes / searches per run | 27 / 85 | 24 / 53 | 19 / 43 |

**The registered prediction was refuted.** It said recall would hold, on the
previous sweep's finding that arms open answer files and decline to name them, so
the bottleneck looked downstream of the map. Instead v2 landed 10.4 pp below toon
and below the control, the same direction in both repetitions. Whatever the big
document supplies is not only a list of files: v2 carries every path and does
worse. What it won is 27% of the cost and 19% of the wall clock.

Both readings are still "no-difference" against the ±10 pp band. Two repetitions,
one trap task — an ordering inside the noise band, not a demonstrated effect.

Registering the arm rotated the condition (`c2da95155c74` → `f124e67e9522`), so all
three arms were bought again. `arms.mjs` is hashed whole-file, and a third registry
entry cannot change what the other two arms are handed — a false positive of the
same coupling `identity.mjs` exists to prevent. Left open, to ride the next
rotation.

## Version three: a graph at the same budget, which did not pay for itself

`MODEL.v3.dsl` (14,156 B) keeps v2's files and adds the 79 file-to-file edges the
flows declare, at v2's budget, so the pair asks one question at one price:
describe the files or connect them. Rendered by `scripts/render-graph.mjs`; the
node is a file, `CALLS` is implied, directories are tabled by how often a path is
written rather than by how many files they hold.

Bought alone with `--only-arm` for **$3.31**, matrix `355bcb3fca7a`, 4/16 cells.

| | control | toon | v2 | v3 |
|---|---:|---:|---:|---:|
| document | — | 57,789 B | 13,231 B | 14,156 B |
| trap recall | 43.8% | 50.0% | 39.6% | **41.7%** |
| cost, 4 runs | $3.256 | $3.136 | $2.294 | **$3.308** |
| thinking / wall per run | 13,291 / 224s | 14,987 / 231s | 12,651 / 187s | **17,376 / 243s** |

The registered prediction — v3 beats v2 — is right by 2.1 pp, which is inside the
within-arm spread and therefore not readable. Everything else is negative: 44%
dearer than v2 at nearly the same size, the most thinking and the slowest wall
clock of any arm measured, still below the control, and 14 answer files missed
where the others missed 11. The agent appears to think *about* 79 edges rather
than answer *with* them.

Cost was mispredicted — quoted $2.00–$3.20, came in at $3.31. What a document
provokes predicts its price better than what it weighs.

The table crosses a condition boundary (`f124e67e9522` against `fdf54146cd87`) and
is assembled by hand; the reporter refused a verdict from one arm, correctly.

First live use of `--only-arm`, and it behaved: exited 0 at 4/16, named the twelve
cells left and the command to finish them.

## Four documents at one budget: the budget binds, not the filling

| arm | document | bytes | recall | $ | thinking | wall |
|---|---|---:|---:|---:|---:|---:|
| toon | full model | 57,929 | **50.0%** | $3.14 | 14,987 | 231s |
| control | — | — | 43.8% | $3.26 | 13,291 | 224s |
| v3.1 | graph, TOON | 14,843 | 43.8% | $3.18 | **18,078** | **253s** |
| v2.1 | trigger clauses | 12,907 | 41.7% | $2.92 | 13,486 | 200s |
| v3 | graph, line DSL | 14,463 | 41.7% | $3.31 | 17,376 | 243s |
| v2 | descriptions | 13,231 | 39.6% | **$2.29** | **12,651** | **187s** |

Four documents at ~13–15 KB span 4.2 pp; the within-arm spread is 4.2 pp. Three
separate attempts at a better rationing rule found the same number, and none
approaches the full document. The one confident statement is between the extremes.

`v2.1` came from a diagnosis rather than a hunch: v2 truncated each note to its
first sentence, and the notes open with what a thing *is* and reach the change
condition in a later clause — 1 file of 60 carried a trigger against 20% of the
full document's notes. Selecting by meaning lands 15 of 60 for **326 bytes less**.
It bought 2.1 pp, which is inside the noise.

`v3.1` exists because v3 changed content and encoding at once. `graphFeatureData`
now returns the graph and `encodeGraphDsl`/TOON encode it, so each variable can be
measured alone. Doing that surfaced two defects invisible with one form: a reading
guide describing line-leading characters in a document arriving as named fields,
and numeric directory ids TOON quotes across 139 mentions. Same graph: 41.7% as
DSL, 43.8% as TOON — inside the noise, but the first time TOON has led at fixed
content.

Every comparison crosses a condition boundary and is assembled by hand; the
reporter refused a verdict each time, correctly. `MODEL.v3.dsl` was re-rendered
after its cells were bought — records carry the sha handed over, so the evidence is
intact, but the file on disk is no longer that document.

**The open question is the curve between 15 KB and 58 KB**, and no further
rationing rule can answer it.

## Open questions

- **Is the inclusion criterion the bottleneck?** Five sweeps now say the arm does
  not convert what it holds, and this one says it does not convert what it has
  read. The answer contract (`brief.mjs`) is the only channel that could tell it
  what counts as a file that must change, and touching it rotates the condition
  and `promptSha256` together.
- **Is `window-surfaces`' ground truth right?** Four files are opened and dismissed
  by both arms in every run. Verify in the source, never against the answers, and
  if it is wrong fix it, say so, and re-score every run.
- **Symbol granularity.** Cells across several sweeps answer
  `DeleteTaskScheduleService.call` where the ground truth is the class, scoring
  zero symbol recall. Exact matching is a fixed protocol choice; the measure may be
  asking something the answer contract never tells the agent how to answer.
- **Dependency surface.** The two approved packages install 99, including an HTTP
  server stack via the `@modelcontextprotocol/sdk` peer dependency. Accepted
  knowingly; versions are pinned exactly so the condition cannot drift.
- **No baseline is captured.** `--set-baseline` works; nothing has claimed a result
  is the thing to measure against. A human product decision.

## Suggested next step

**Do not buy another document.** Seven now exist from 7 KB to 58 KB and they differ
on five files of twenty-four. The two questions left that money could answer are the
inclusion criterion (`brief.mjs`, which re-buys every cell) and why dropping
descriptive notes bought v5 its precision.

**Write a fresh trap task from a real merged PR.** `window-surfaces` is spent as a
clean measure of extension — four files added to the document on 2026-08-29 are in
its ground truth, so any future model change measured on it is measuring itself.
Nothing else on the list can be bought honestly until that exists.

Free work available meanwhile, none of it rotating the condition: split the
evidence sibling (`record.mjs`, capture) before more sweeps are bought; verify the
`window-surfaces` ground truth against the source. Batched for the next condition
rotation, whenever one is bought for another reason: move `armName` out of
`arms.mjs`, delete the dead `TREATMENT_ARMS` and `armGiven`, and settle symbol
granularity.

# Decisions

This is an append-only log of confirmed architectural and product decisions.
Add an entry only after a decision is made; use `.ai/TASKS.md` or
`.ai/HANDOFF.md` for work status and open questions.

## 2026-08-26 — Use Git-tracked text files for shared agent memory

**Status:** Accepted

**Context:**

Codex and Claude Code need the same inspectable project instructions, durable
context, task state, decisions, and short-term handoff without new services or
dependencies.

**Decision:**

Use `AGENTS.md` as the shared instruction source, import it from `CLAUDE.md`,
and store differentiated context, tasks, decisions, and handoff documents under
`.ai/`.

**Reasoning:**

Plain Markdown is available to both agents, reviewable by humans, versioned by
Git, and requires no database, daemon, MCP server, or added dependency.

**Consequences:**

Agents must read and maintain the files according to `AGENTS.md`. The notes can
be stale, so Git and source code remain authoritative and must be checked at the
start of work.

## 2026-08-26 — Use a fail-closed benchmark protocol v1

**Status:** Accepted

**Context:**

Historical benchmark results could mix instruments, omit failed cells, accept
free-form answers and compare unbalanced populations. That makes a plausible
report possible without a valid experiment.

**Decision:**

Register an immutable, content-addressed matrix before execution. Bind every
cell to its task, ground truth, repository commit, prompt, document, model and
instrument. Accept only structured answers, require a complete balanced matrix
and floor tasks for confirmatory verdicts, and refuse incompatible baseline
comparisons. Keep protocol-v0 artifacts separate.

**Reasoning:**

The benchmark is useful only when its report can prove which experiment was
run. Fail-closed validation and immutable identities make omissions and mixed
conditions visible instead of silently averaging them away.

**Consequences:**

Any behavior-changing runner, schema, CLI or document change creates a new
instrument or matrix identity. Failed attempts remain auditable but do not
enter aggregates; exactly one later valid retry may satisfy a cell. Historical
results cannot be promoted to v1 by filling in missing metadata after the fact.

## 2026-08-26 — Run benchmark agents with read-only tools

**Status:** Accepted

**Context:**

Benchmark tasks and model documents are prompt input. Giving their agent Bash
with bypassed permissions lets that input act with the local user's authority,
outside the disposable worktree as well as inside it.

**Decision:**

Offer benchmark agents only Claude Code's Read, Grep, and Glob tools, use
`dontAsk` permission mode and safe mode, refuse to clean a dirty arena, and do
not capture raw API bodies.

**Reasoning:**

The benchmark asks where a change belongs; it does not require mutation. A
restricted search interface preserves that purpose without treating prompt
instructions or a conventionally named directory as a security boundary.

**Consequences:**

New runs are not directly comparable to runs that had Bash available. A dirty
arena must be inspected and cleaned by its owner before another run. Complete
context-window reconstruction from raw request bodies is unavailable for new
runs.

## 2026-08-26 — Compact the rendered Feature Model after composing it

**Status:** Accepted

**Context:**

`render-data.mjs` stated that lists which are lists in the model stay lists in
the rendering, the shape being chosen from the schema rather than from what
suits an encoder. TOON prints a uniform array of objects as one header and one
row per line, and a single nested array anywhere in that array costs the whole
section that form. Four sections were paying it. Measured on the two
checked-in models, the rule cost 9.8% of the larger document and 15.3% of the
smaller one. Separately, most paths in a model share a directory with another —
37 under `apps/webapp/app/v3/services` in the larger feature — which
`render-elements.mjs` already factors out for the Markdown rendering.

**Decision:**

Withdraw the lists-stay-lists rule and add `scripts/render-compact.mjs`, a
stage that runs after `featureData()` and before either encoder. It joins list
values with `|`, and writes a directory once in a `directories` table so rows
can carry `dN/name`. The document states how to read both, in a `howToRead`
field, because an agent is handed the document and nothing else.

**Reasoning:**

Composition and compaction change for different reasons — one when the model
gains or loses a fact, the other when a token's price changes — so they are two
modules. Keeping the shape honest inside `render-data.mjs` and flattening it
afterwards preserves what the withdrawn rule was protecting, which was that the
module reads as a statement of the facts rather than as an encoder's
convenience.

**Consequences:**

Every rendered document changes identity, so matrix `38d84ea24ac5` and its 16
cells describe a document that no longer exists; comparing against them
requires a fresh sweep. Two further reductions were measured and deliberately
refused: eliding an anchor equal to its element name contradicts the preamble
in `bench-brief.mjs` that tells the arm every anchor was verified, and scores
zero symbol credit for an agent that copies the empty column; reducing
`entryPoints` to names removes the most prominent mention of
`createBackgroundWorker.server.ts`, which is one of the two files the treatment
arm missed on every repetition. Notes are now 43% of the larger document and
are the only remaining reduction, and it is not a lossless one.

## 2026-08-27 — Run the benchmark through the Claude Agent SDK, and split one identity into three

**Status:** Accepted

**Context:**

The runner shelled out to the `claude` CLI and then scraped Claude Code's
transcript files to recover what a run had done. Those transcripts belong to the
agent, not to us: they age out, and matching one back to the cell that produced
it meant comparing wall-clock timestamps. Meanwhile the run record was a lossy
projection — `session_id` was held and discarded, per-model usage was summed into
one bucket that folded a housekeeping model into the model under test, and the
per-pass output figure available was a placeholder written before generation.

Separately, `instrumentSha256` answered three unrelated questions at once and was
wired backwards. It covered the runner source, so improving a failure diagnostic
rotated the identity and orphaned every paid cell, while the frozen verdict
thresholds sat in a file no identity covered at all.

**Decision:**

Run each cell in-process through `@anthropic-ai/claude-agent-sdk`, fold its
message stream with a pure observer, and store a self-sufficient record beside an
evidence sibling. Split the single identity into `conditionSha256` (what the
agent is), `captureSha256` (what is written down) and `scoringSha256` (how a
record is read), over disjoint source. Record what the runtime reports it
assembled, not only what was requested, and refuse a run whose observed condition
differs. Report from stored records alone, in twelve sections that always render.

**Reasoning:**

Attribution should be a field, not an inference. `parent_tool_use_id` arrives on
every message, so sub-agent accounting stops being archaeology. Pairing
`message_start` with `message_delta` makes per-pass output exact, which is
demonstrable: the observed sum reconciles to the billed total with zero residue
on every token class. And separating the three identities means a reporting
improvement can no longer orphan evidence somebody paid for, while a change to a
frozen threshold can no longer pass unrecorded.

**Consequences:**

Two npm dependencies were approved and install ninety-nine packages, including an
HTTP server stack reached through the MCP SDK's peer dependency; versions are
pinned exactly so the condition cannot drift. The agent runtime moves from the
Homebrew CLI's 2.1.231 to the SDK's bundled 2.1.247, and dollar figures become
the SDK's own estimates from a bundled price table rather than anything
authoritative. Matrices registered under the old instrument cannot be compared
with new ones; their evidence and their reports remain on disk and the v1
reporter still regenerates them, while the old runner can no longer mint a matrix
or spend. `createdAt` left the hashed matrix core, so a matrix id is now a
function of the experiment and an interrupted sweep resumes instead of re-buying.

## 2026-08-28 — Hand the benchmark agent no instruction file at all, from any scope

**Status:** Accepted

**Context:**

On 2026-08-25 the instrument was found to be loading the operator's own
`~/.claude/CLAUDE.md` — 2,401 bytes opening with an instruction to use
sub-agents liberally — into every paid run, while the report printed under its
table of delegations that each was a decision the agent made on its own. It was
removed with `claudeMdExcludes`, a mechanism that named two paths and left the
subject repository's own `CLAUDE.md` and `AGENTS.md` in place deliberately.

The runner has since been rewritten onto the Agent SDK, where isolation comes
from `settingSources: []`. That switch is broader than the one it replaced: it
withholds the arena's own instruction files too. At `d98f64bb0` that is
`AGENTS.md` at 13,013 bytes, a root `CLAUDE.md`, nine package-level ones,
`.claude/rules/`, `.claude/skills/` and `.claude/agents/`. The change was a side
effect of the rewrite, recorded nowhere, and it sits across the boundary of every
comparison with a pre-2026-08-26 figure.

**Decision:**

Neither arm receives any instruction file, from any scope — operator, project or
subject repository. Keep `settingSources: []`, and state the exclusion in
`bench/PROTOCOL.md` as a property of the experiment rather than leaving it as an
artefact of how isolation happens to be implemented.

**Reasoning:**

The question is whether a Feature Model beats repository exploration, and an
instruction file is a third source of guidance that is neither. Whatever the
subject repository's `AGENTS.md` says about how to work in it, it falls on both
arms and shifts both — so it adds variance to the measurement without informing
the comparison. Excluding everything is also the only version of this rule that
is simple enough to state in one sentence and check in one place; the previous
mechanism named two paths and was therefore only ever as complete as that list.

**Consequences:**

The agent under test is less like a working engineer than one carrying the
repository's conventions would be, and results say nothing about how the Feature
Model interacts with a repository's own guidance. No condition rotation: this
records what the instrument already does, so no paid cell is affected.

What remains open is that the isolation is **declared and not observed**.
`assertObserved` checks tools, permission mode, MCP servers, agents and model,
and nothing about prompt composition; raw API bodies are deliberately not
captured, so the detector that caught the 2026-08-25 leak no longer exists. The
same class of leak could recur and no stored artefact would reveal it. The
tripwire added alongside this decision reads the assembled prompt size out of
figures already recorded, which makes a change visible without claiming to prove
its absence.

## 2026-08-28 — Derive a model extension from the source, never from a task's ground truth

**Status:** Accepted

**Context:**

Three instruments in a row found that seven files were missed by every cell of
the `window-surfaces` trap, and that all seven are absent from the Feature Model.
The model's own `whatIsLeftOut` rule says it omits what
`git grep -il -E 'schedule|cron'` already finds; those seven are precisely what
that search cannot reach, which is what the task was designed around. By the
model's own stated rule they belong in it, so the model is incomplete.

The obvious repair is to add them. That would also destroy the measurement.

`AGENTS.md` already forbids the mirror of this — *"never write a task by reading
the Feature Model"* — because a task derived from the document measures whether
an agent can read our own document back to us. The reverse is worse and harder to
detect: a task written from the model is visible in its provenance, while a model
written from a task's answer key looks exactly like a model. The next sweep would
then measure whether the answer had been copied in, and would report it as recall.

**Decision:**

A model is extended from the subject repository's source, by asking a question
the feature's own purpose raises. Never from a benchmark task's `groundTruth`,
and never from a report of which files an arm missed.

Where the person doing the work has already seen the answer key — as happens when
the gap is found by reading a report — the derivation is delegated to a reader
that has not, and is explicitly barred from the `bench/` tree. Nothing is added
that the uncontaminated derivation did not find, whether or not the answer key
would have suggested it.

**Reasoning:**

The hypothesis is that a trusted Feature Model helps an agent find where a change
belongs. A model containing the answers to the tasks it is measured on tests
nothing, and it fails silently: recall rises, every check still passes, and the
result reads as success. The cost of the honest route is that the extension may
land wider or narrower than the seven files, and the trap may stay partly
unreachable. That is the correct outcome — the boundary is a finding about the
feature, not a target to hit.

**Consequences:**

Extending the model changes `MODEL.toon`, whose sha is inside every treatment
`cellId`, so all three completed sweeps stop being comparable with anything after
it and a new sweep is needed to read the result. The re-render that restores
`flowCount` is batched into the same rotation rather than spent separately.

If the honest derivation does not reach the missed files, that is evidence the
task spans two features rather than evidence the model is wrong, and the reading
belongs in the report rather than in a wider boundary.

## 2026-08-28 — The run-side surface is two features, and Scheduled Tasks owns the half that says "schedule"

**Status:** Accepted

**Context:**

Derived from the source under the rule recorded above: four independent traces
through trigger.dev at `d98f64bb0`, 98 candidates, each judged by a reader that
did not propose it, none of them permitted to read `bench/`.

**Decision:**

Scheduled Tasks carries the surface that **reads the run→schedule link**: the two
columns that hold it, the replication that copies one to ClickHouse, the three
identical `resolveSchedule` copies, the `sched_` friendly-id resolution, the
ClickHouse predicate that is the only query selecting runs by schedule, the two
public filters and the dashboard filter. Fifteen elements and two completeness
claims, added.

It does **not** carry the routing and placement of a run that came from a
schedule — the worker-queue split, the supervisor queue class, the Kubernetes
node affinity and tolerations. That is a second feature, provisionally *Scheduled
run isolation*. Its trigger is `annotations.rootTriggerSource === "schedule"`, a
property of a run's **lineage**; Scheduled Tasks has no concept of a descendant
run, because it ends when it hands one payload to one callback for one
occurrence. The two meet at exactly one contract, `RunAnnotations`, which this
feature produces and that one consumes. The seam is modelled; the consumer is
named and left out.

**Reasoning:**

Carrying the consumer would drag run lineage, worker fleets, supervisors and
Kubernetes into a model whose every other element is about schedules, instances
and occurrences. That is a boundary blowout, not a completeness win. A model's
worth is that a reader can trust what it says is there.

**Consequences:**

The document changed, `8bfb8cfb9895` → `a3486528dd9e`, and grew 44,000 → 51,733
bytes. Every treatment `cellId` therefore changed: the three completed sweeps
keep their own matrices and reports and remain internally valid, and no delta may
be computed between them and anything run after this. The `flowCount` restoration
was batched into the same re-render rather than spent separately.

Two findings that cost the hypothesis something, recorded because they are the
useful part:

**The ceiling rose from 62.5% to 70.8%** — 15 of the trap's 24 answer files named
before, 17 now. Two of the seven files every cell has missed are now in the
document; five are not, and by this boundary they belong to the second feature or
sit behind the existing `trigger-task-service` dependency edge. The trap remains
partly unreachable from the document, deliberately.

**All sixteen files in the new boundary are reached by
`git grep -il -E 'schedule|cron'`.** The model's own `whatIsLeftOut` rule is that
it carries what search misses; on this surface it earns nothing by that measure.
What it adds instead is structure search cannot give — that `resolveSchedule`
exists in three identical copies, that the Postgres column has been unindexed and
unenforced since 2025 so the real query is in ClickHouse, that a schedule filter
silently forces `rootOnly` off, that the dashboard Test button produces a run
that looks scheduled and is linked to no schedule. Whether that structure is
worth 17.6% more document is what the next sweep measures.

## 2026-08-29 — A model carries what an agent cannot find, even outside its own boundary

**Status:** Accepted

**Context:**

The boundary derivation of 2026-08-28 put the run-timing surface outside
Scheduled Tasks, on the reasoning that it is generic machinery correct for every
run and only *noticeable* on scheduled ones. That reasoning was sound and the
consequence was not: the model went on asserting that a scheduled run has a
nominal and an effective time while refusing to say where the difference is
visible, and agents holding it spent two thirds of their reasoning searching for
an address the model would not give them.

The knowledge turned out to be unreachable by search. `queuedAt`, the term an
agent naturally greps, is in 15 webapp files and almost none of them matter.
`createdAt`, which actually decides every displayed wait, is in 185.
`queueTimestamp`, the field that explains the discrepancy, is read for display in
exactly one authenticated debug route. And the vocabularies never meet: the
schedule engine says exact and effective, the run says createdAt and
queueTimestamp, and one two-line pair connects them.

**Decision:**

A Feature Model carries what a reader needs in order to change the feature,
including facts whose home is a neighbouring feature, when those facts cannot be
recovered by searching. Ten elements and a constraint were added.

Where the honest answer is that something is *not* recorded — the window offset
cannot be recovered from a run row, only recomputed from its schedule — that
sentence goes in as well. "This does not exist" saves the same fruitless search
as an address does.

**Reasoning:**

A model exists to supply context. One that raises a question and withholds the
answer on jurisdictional grounds is failing at its only job, and the cost is
measurable: 12,674 tokens of reasoning after a grep that returned sixteen bytes.
Boundary purism is worth something — a reader must be able to trust what the model
says is there — but it is worth less than answering the question the model itself
provoked.

**Consequences:**

The document went `a3486528dd9e` → `cee893c5c969`, 51,733 → 57,789 bytes (+11.7%),
and the ceiling on `window-surfaces` rose 70.8% → 79.2%. Every treatment `cellId`
changed again; the four completed sweeps keep their matrices and reports and no
delta crosses to anything after.

**The measurement paid for this.** Four of the added files are in the trap's
ground truth. The derivation was honest — readers barred from `bench/`, working
from the source and from the search terms the agents themselves used, which are
observed behaviour recorded in run logs — but the effect on that one task is
indistinguishable from patching the observed failure. A sweep on `window-surfaces`
now partly measures whether we patched what we watched an agent fail at. That
task is spent as a clean trap and a fresh one is needed for an uncontaminated
reading. Recorded rather than mitigated: the model is the product and the
benchmark serves it, not the other way round.

## 2026-08-29 — One matrix filled by two sessions, and a purchase order read rather than declared

**Status:** Accepted

**Context:**

The request was to run each arm from its own Claude session — control first,
`aa_demo` second — for a guarantee that one arm cannot interfere with the other.

That guarantee already holds, and this repository can now show it rather than
assert it. Every cell is its own SDK session in a worktree reset to the task's
commit; the runtime reports back the condition it assembled and a run that never
reports one is refused rather than counted. In matrix `67154530c2f1` the tool list
came back as exactly `Glob, Grep, Read, StructuredOutput` and the agent's one
attempt to call `Bash` returned an error, and the assembled-prompt tripwire found
the same prompt size on every repetition of every pair — a leak from a previous
cell would move that number.

What buying an arm at a time does change is real but different: `counterbalanced()`
alternates arm order between repetitions because consecutive cells share a warm
prompt cache and the first after a cold one pays for it alone. One arm per session
puts that bill on whichever arm went first, every time.

**Decision:**

Add `--only-arm <arm>` to `sweep.mjs`, filtering what a session buys. Do **not**
allow single-arm matrices, and do not build a cross-matrix comparison.

`matrixId` is a pure function of the experiment and `cellId` does not include the
matrix or the other arms, so two sessions running the same command compute the same
matrix independently and the second resumes the first. Comparison is then the
ordinary report over one matrix — there is no second matrix and therefore no
opportunity to compare incompatible things. The existing guard requiring a control
arm and a treatment arm stays, which is also what keeps the floor task mandatory.

Cost comparability is reported from evidence, not from the flag. `purchaseOrder`
sorts the valid runs by their own `startedAt` and says whether the arms alternated
or were bought in blocks; a blocked purchase is called out in the Cost section as
not comparable across arms, and the claim is bounded to cost — a cache changes what
a prefix costs, never what it says, so recall and precision stand.

**Consequences:**

- Two sessions can fill one matrix on different days or machines with no
  coordination beyond running the same command.
- A session that bought everything it asked for exits 0 with the matrix still half
  empty. The report written in between degrades honestly: the verdict prints
  `no reading — N of M trap tasks have runs in both arms`, and the floor refuses to
  call anything harm until both figures exist.
- Because the reading is derived, it also catches a matrix accidentally filled in
  blocks by a resume — a case no flag would have known about.
- `sweep.mjs` and `sections-cost.mjs` are in no identity, so none of this rotates
  the condition. Verified: `c2da95155c74` before and after, capture and scoring
  unchanged, so the eight paid cells of `67154530c2f1` are not orphaned.
- A refusal from `sweep()` now prints its sentence and exits 2 instead of a stack
  trace.

## 2026-08-29 — A second document under a byte budget, and what measuring it cost

**Status:** Accepted

**Context:**

The full document is 57,789 bytes and an agent pays for it on every pass — earlier
measured at 1.34M of a 1.36M context gap. It also has nothing left to compress:
its 122 notes carry no duplicate and not one repeated six-word phrase, and
deleting every note outright still leaves 30,524 bytes. A smaller document was
therefore never an encoding problem, only a decision about what not to say.

**Decision:**

Render a second document, `MODEL.v2.json` and `MODEL.v2.toon`, under a hard
15,000-byte budget on the compact JSON, from `scripts/render-minimal.mjs`. It is
lossy by construction, so it is never round-trip checked the way
`render-compact.mjs` output is; it is budget checked instead, and
`assertWithinBudget` refuses to write a document that has grown back.

Two rules decide what survives. The file is the unit rather than the symbol, since
the question put to an arm is which files must change — 122 symbol rows become 60
file rows, and the anchor tables, flows, tests, shared-element and constraint
sections go. And `why` is rationed by the model's own stated rule from
`whatIsLeftOut`: a file the feature's own search cannot reach keeps two sentences,
everything else keeps one. That rule had never been enforced, because
`earnsAPlace` lets any note buy an element a place and every element has one.

Register it as the `v2` arm and measure it against `control` and `toon` in one
matrix rather than across two.

**Consequences:**

- Adding an arm rotates `conditionSha256` — `arms.mjs` is hashed whole-file into
  it — so the eight paid cells of `67154530c2f1` could not be reused and all three
  arms were bought again. 12 cells, $8.69. This is a false positive of the
  file-level hash: a third registry entry cannot change what `control` or `toon`
  are handed. It is the same defect `identity.mjs` was written to end, one level
  down, and it stays open.
- **The registered prediction was refuted.** Recall went 50.0% → 39.6%, below the
  control's 43.8%, in the same direction in both repetitions. The bulk of the
  document was doing something, and it is not only the file list — the small
  document carries every path and still does worse. What it won is cost and speed:
  27% cheaper, 19% faster, half the control's searches.
- Both readings remain "no-difference" against the ±10.0 pp band fixed before the
  first run, so this is an ordering observed inside the noise band, not a
  demonstrated effect. Two repetitions, one trap task.
- The budget was chosen, not derived. Nothing here says 13,231 bytes is wrong and
  57,789 right; the curve between them is unmeasured.

## 2026-08-29 — A graph at the same budget, and what it bought

**Status:** Accepted

**Context:**

`v2` showed that cutting the document to a file list with a sentence each cost
10.4 pp of recall. Since v2 carries every path the full document does, what was
lost could not have been the enumeration — the obvious candidate was the relations
between files, which v2 drops entirely.

**Decision:**

Render `MODEL.v3.dsl` from `scripts/render-graph.mjs`: the same files, plus the
edges the flows declare, held to the **same 15,000-byte budget** as v2 so the pair
asks one question at one price. Register it as the `v3` arm.

The node is a file rather than a symbol, because the question put to an arm is
which files must change and a graph over symbols would add a lookup on the way to
every answer; it is also cheaper, 139 symbol edges collapsing to 79 file edges.
`CALLS` is implied rather than written, being 61 of 139. Directories are tabled by
how often a path is *written* rather than by how many files they hold — counting
files left a directory with one file and eleven edges spelled out eleven times,
worth 1,977 bytes and the difference between 16,133 and fitting.

Not JSON or TOON: at this size the fraction a format spends on syntax is the
experiment.

**Consequences:**

- **The graph did not pay for itself.** 41.7% against v2's 39.6% — the registered
  prediction is right by 2.1 pp, inside the within-arm spread, so not readable.
  Against that: 44% dearer than v2 at nearly the same document size, the most
  thinking and the slowest wall clock of any arm measured, still below the
  control's 43.8%, and 14 answer files unnamed where other arms missed 11.
- The reading that fits is that the agent thinks *about* 79 edges rather than
  answering *with* them. Structure gave it something to unfold.
- Cost was mispredicted: quoted $2.00–$3.20 from v2's price at a similar size,
  came in at $3.31. What a document provokes predicts its price better than what
  it weighs.
- Bought with `--only-arm` for $3.31 instead of $11.00 for the full four-arm
  matrix. The comparison therefore crosses a condition boundary and is assembled
  by hand; the reporter correctly refused a verdict from one arm.
- Registering the arm rotated the condition again, `f124e67e9522` →
  `fdf54146cd87`. The whole-file hash of `arms.mjs` remains the open defect.

## 2026-08-29 — Ration a budgeted document by meaning, and separate a graph's content from its encoding

**Status:** Accepted

**Context:**

`v2` lost 10.4 pp against the full document and `v3`'s graph did not recover it.
Two defects in how those documents were built came out of looking at them rather
than guessing.

The first: `v2` truncated each note to its **first sentence**, and the notes were
written to open with what a thing *is* and reach the condition under which it
changes in a later clause. Measured: 1 file of 60 carried a change trigger, against
20% of the full document's 122 notes that state one. The document was answering
"what does this file do" while the task asks "which files must change".

The second: `v3` differed from every other arm in two variables at once — what it
says and how it is written — so its number could be attributed to neither.

**Decision:**

Ration `v2.1` by meaning rather than position: keep the clauses that state a change
condition or consequence, falling back to the opening sentence when a note has
none. The classifier is a crude regex, stated before it was measured and never
tuned against results, and nothing under `bench/` was read to write it.

Split `graphFeatureData` into content and encoding — one function builds the graph,
`encodeGraphDsl` and TOON encode it — the same separation `render-model.mjs`
already keeps between MODEL.json and MODEL.toon, and for the same reason: without
it a difference in representation quietly becomes one in content. Register `v3.1`
as the TOON encoding of `v3`'s graph.

**Consequences:**

- Meaning-based rationing is **fuller and cheaper at once**: 15 files of 60 carry a
  trigger against 1, for 326 bytes less, because a trigger clause is shorter than
  the definition it follows.
- **The result is that none of it matters much.** Four documents at one budget —
  descriptions 39.6%, trigger clauses 41.7%, graph as DSL 41.7%, graph as TOON
  43.8% — span 4.2 pp against a within-arm spread of 4.2 pp, and none reaches the
  full document's 50.0%. Three attempts at a better rationing rule found the same
  number. **The budget binds, not the filling.**
- Separating the encoding surfaced two defects invisible while the graph had only
  one form: a reading guide describing line-leading characters in a document that
  arrives as named fields, and numeric directory ids that TOON quotes, paying two
  characters across 139 mentions.
- Same graph, 41.7% as DSL against 43.8% as TOON. Inside the noise, so not a
  refutation of the earlier finding that encoding does not matter — but the first
  time TOON has come out ahead at fixed content.
- The graph is the most expensive arm in either encoding: first and second of six
  for thinking and for wall clock.
- `MODEL.v3.dsl` was re-rendered after its cells were bought. The records carry the
  sha of what was handed over, so the evidence is intact, but the file on disk is
  no longer that document.
- The open question is now the **curve between 15 KB and 58 KB**, which no further
  rationing rule can answer.

## 2026-08-29 — Put v4 at the unmeasured size midpoint, without a graph

**Status:** Accepted

**Context:**

Four documents at 13–15 KB score within one arm's observed spread, regardless of
whether the budget holds descriptions, trigger clauses, or a graph in either
encoding. The full 57.8 KB document remains ahead. Both graph arms also cost the
most thinking and wall time.

**Decision:**

Make v4 the missing point on the size curve rather than another 15 KB rationing
rule. Keep the file-level shape and all 60 paths, restore each file's joined notes
up to 800 characters when ordinary feature search reaches it and 1,200 when it
does not, and enforce a 30,000-byte compact-JSON ceiling. Render JSON and TOON.
Do not include graph edges.

**Consequences:**

- `MODEL.v4.json` is 29,529 bytes and `MODEL.v4.toon` is 28,019 bytes.
- The comparison can ask whether the loss between 15 KB and 58 KB is gradual or a
  cliff instead of trying another small-document layout.
- Registering `v4` rotates the condition under the still-open whole-file
  `arms.mjs` identity defect. Existing records remain internally valid.
- No v4 cell has been bought. A fresh trap task remains the gate on measurement.

## 2026-08-29 — Keep v4 at or below 15 KB

**Status:** Accepted; supersedes the v4 midpoint decision immediately above

**Context:**

The proposed 30 KB midpoint was built, then rejected by the user as too large.
The product constraint is that both delivered v4 artifacts must remain at or
below 15 KB.

**Decision:**

Base v4 on v2.1's file-level, meaning-first representation. Keep all 60 paths,
give search-reachable explanations 140 characters and otherwise unreachable ones
450, omit graph edges, and enforce the 15,000-byte ceiling on compact JSON.

**Consequences:**

- Final sizes are 14,841 bytes for JSON and 13,301 bytes for TOON.
- v4 differs from v2.1 only in how much room selected clauses receive; it is not
  the previously proposed size-curve experiment.
- The paid run remains gated on a fresh trap task.

## 2026-08-29 — Pool every paid run, not one per cell identity

**Status:** Accepted

**Context:**

A `cellId` is a function of the experiment and deliberately excludes the matrix,
so that two sessions computing the same experiment address the same cell. A
reader assembling a table across matrices treated that as a uniqueness key and
kept one record per `cellId`. Nine paid runs were dropped, all of them `control`,
because `control` is the arm every matrix repeats.

Corrected, `control` on `window-surfaces` is 43.3% over ten runs rather than
42.4% over six, and stands against `toon`'s 45.4% over ten.

**Decision:**

Pool by record, never by `cellId`. A repeated cell in a second matrix is a second
purchase and is evidence. `reconcile` is right to call a repeat inside **one**
matrix a duplicate; that rule does not extend across matrices, and a reader that
borrows it silently discards paid evidence in whichever arm is most repeated —
which is always the control.

**Consequences:**

- The full 57.9 KB Feature Model beats the bare repository by **2.1 pp** on the
  one trap task, against a fixed ±10 pp indistinguishable threshold and its own
  12.5 pp spread across ten runs. The 50.0% reported on 2026-08-29 was the top
  two rows of ten.
- Precision falls under **all six** treatment documents — 80.1% to 91.3% against
  control's 95.8%, with no overlap. Read with recall, the mechanism is visible:
  the full document moves the agent from naming 10.9 files to 12.8, of which 0.6
  extra are correct. It adds files, not correct files.
- Any figure this repository published from a hand-assembled cross-matrix table
  before today under-counted whichever arm was repeated most.

## 2026-08-29 — v4 is the product candidate; the small-document line is closed

**Status:** Accepted

**Context:**

`v4` was bought as a single-arm sweep: 4 cells, $2.66, matrix `4325da7021a5`. It
scores 43.8% recall at 91.3% precision on `window-surfaces` and 100%/100% on the
floor, at 13,301 bytes, $1.28 a cell and 378 s — the best cost-per-result of the
seven arms, and the only treatment document whose precision approaches control's.

It is the fifth document at the same ceiling. The five land at 39.6 / 41.7 / 41.7
/ 43.8 / 43.8 — a 4.2 pp band against a 4.2 pp within-arm spread.

**Decision:**

Stop proposing rationing rules for a 15 KB document. Ship `v4` as the candidate
if a compact model is wanted, and treat the inclusion criterion as the next
subject.

**Consequences:**

- Of the 13 files both `v4` runs missed, **9 are written verbatim in `v4`'s own
  document**, matched on full expanded paths rather than basenames. The bottleneck
  is the agent's criterion for what counts as a file that must change, not the
  map, the budget, or the encoding.
- The run-side extension of 2026-08-29 did contaminate `window-surfaces` — its
  ground-truth files are now in the document — and bought no recall: those are
  the files still being missed. Real contamination, inert effect.
- A sixth 15 KB layout is not worth buying. A task that separates *naming* a file
  from *including* it is.

## 2026-08-29 — v5 halves the budget by dropping notes that only describe

**Status:** Accepted; document built, arm not registered, no cell bought

**Context:**

Five documents at a 15 KB ceiling and one at 58 KB land in a 6.1 pp band on
`window-surfaces`. Nothing at that ceiling has separated the documents, so the
ceiling itself has never been tested downward. 8,000 bytes is the first point that
could test it.

Compression cannot reach it. Measured on v2's own text before anything was cut:
its note corpus repeats **no six-word phrase**, and every repeated four-word
phrase accounts for 73 bytes of 6,831. A smaller document has to say less.

What v2 spends: `files` 10,267 bytes of 14,773 — `why` 6,772, paths 2,234 —
`completeLists` 1,998, `directories` 905, `entryPoints` 590, `howToRead` 408,
`purpose` 402.

**Decision:**

Build `v5` at 8,000 bytes by dropping, in order of what the model's own rule says
is least load-bearing:

1. A note that never states *when* its file changes, for a file an ordinary search
   for the feature already reaches. 38 of 51 such files; 3,549 bytes restating what
   opening the file says. The file keeps its path — **no file is dropped**, because
   the answer is a list of paths and a removed path can only cost recall.
2. The inherited directory table, rebuilt over the paths this document writes and
   over any prefix rather than each file's immediate parent. 687 bytes.
3. `scope` on a checked list — English restating the path arguments of the command
   printed beside it. 580 bytes.
4. `entryPoints` — all seven paths are already in the file list. 590 bytes.

Shape: `files` is a `|`-joined list of the files with nothing to add; `notes` is
`{file, why}` rows for the rest. Union is all 60; no path in both.

Assert the budget on **both** encodings. v2 and v4 budget the compact JSON, v3 the
form its arm is handed; at 15,000 those differ by more than a tenth of the
document, and at 8,000 "8k" has to mean one thing.

**Consequences:**

- `MODEL.v5.json` 7,849 bytes, `MODEL.v5.toon` 7,164. It names exactly the same 60
  files as v2, verified by expanding both and comparing the sets.
- v5 is a **budget point, not a controlled sibling**. It changes four things at
  once and a difference against v2 cannot be attributed to any one of them. At
  8,000 bytes no configuration changes one variable and still fits; this is stated
  rather than worked around.
- The `dN/name` rule is now **executed**, not merely stated. `expandVersionFive`
  expands the document and `render-model.mjs` refuses to write it unless the result
  equals the model's declared path set — closing the gap between the pre-compaction
  path check and the post-compaction round-trip, which the rule sat between and
  inside neither.
- The document is built and **not registered**. `arms.mjs` is hashed whole-file into
  `conditionSha256`, so registering `v5` rotates the condition, and no cell is
  bought. Whether to buy it is open: the budget has never been shown to bind below
  15 KB, but five sweeps say the bottleneck is the inclusion criterion, which a
  seventh size does not test.
- Nothing under `bench/` was read to design v5 — not a report, not a ground truth.
  Every threshold comes from the byte accounting of the document itself.

## 2026-08-29 — The sentence splitter silently drops the head of a note

**Status:** Accepted; fixed in v5 only, five documents still carry the defect

**Context:**

Found by reading v5's rendered output, not by a test. `text.match(/[^.]+\.(?:\s|$)/g)`
is how v2, v2.1, v3, v3.1 and v4 cut a note into sentences. `[^.]+` cannot cross
the period in `TaskSchedule.active`, `Date.now()` or `Intl.supportedValuesOf`, so
the regex finds no match there, advances, and `String.match` returns only the
matches — **everything before the first well-formed sentence end is discarded with
no error.**

On this model that is **9 notes of 122**. The reader of `MODEL.v2.toon` is handed
`active must be true.` where the model says `Both TaskSchedule.active and
TaskScheduleInstance.active must be true.`, and `now() − eligibleAtMs\`, and for a
scheduled run…` where the model says `` `queue_wait_ms = Date.now() − eligibleAtMs` ``.
`MODEL.toon`, which does not go through the splitter, carries the intact text.

**Decision:**

Fix it in `render-version-five.mjs` only: split on the boundary and keep every
character between boundaries, so the parts concatenate back to the input. Leave
v2, v2.1, v3, v3.1 and v4 alone for now.

**Consequences:**

- v5's notes carry what the model wrote. One more file moved from `files` to
  `notes` once its opening was restored — the trigger clause had been hidden behind
  the dropped text — so the defect was also suppressing content selection, not only
  truncating prose.
- Fixing the other five changes their bytes, which changes `promptSha256`, which
  **re-buys every treatment cell**. It is therefore a task with a price, not a
  patch, and belongs with the next rotation that is being bought anyway.
- Every figure this repository has published from a small document was measured
  against text nine notes of which were silently truncated. The truncation is the
  same in every arm at that budget, so comparisons between them are unaffected;
  comparisons against the full document were reading a slightly poorer document
  than the one the model contains.

## 2026-08-29 — The size line is closed; ≤15 KB is a product choice, not a measured win

**Status:** Accepted

**Context:**

`v5` was bought as a single-arm sweep: 4 cells, $3.16, matrix `02a2aa102aae`,
condition `ff473341ffbf`. All four succeeded, left the arena clean, did not time
out, and reconciled to zero residue on all four token fields.

At 7,164 bytes it scores 41.7% recall at **95.5% precision** on `window-surfaces`
and 100%/100% on the floor. Across an eight-fold size range the trap recall is
45.4% (58 KB) → 43.8 → 43.8 → 41.7 → 41.7 → 41.7 (7 KB) → 39.6, a 5.8 pp band
against `toon`'s own 12.5 pp within-arm spread.

Printing the per-file table for the first time explains that band. Of the 24 answer
files, across 32 paid runs under eight conditions, **8 are named by every arm
always and 11 have never been named by anyone once.** The whole difference between
eight conditions lives in five files, and materially in one
(`scheduleWindow.server.ts`). The unreached ceiling is 13 of 24 — 54.2%.

**Decision:**

Stop buying documents to test size. Adopt `v4` / a ≤15 KB ceiling as the **product**
answer, and record that it is a product choice — the evidence does not show 15 KB
beating 8 KB, and does not show either beating the 58 KB document on recall.

**Consequences:**

- The `v4`-over-`v5` gap of 2.1 pp is **one file in one run**: v4 scored 10 and 11
  correct of 24, v5 scored 10 and 10. No ranking among the six budgeted documents
  is supported at n=2. Separating 2 pp at this spread is not affordable, and buying
  more repetitions to try was considered and rejected.
- **`v5` is the only treatment document that matches control on precision** — 95.5%
  against 95.8%, where every other treatment document sits at 80–91% — while naming
  the fewest files of any arm, control included. The descriptive notes v5 dropped
  are the best current candidate for what made the other documents pad their
  answers. This is the one result worth carrying forward from v5.
- Smaller is not cheaper. `v5` took **64 turns** against `v4`'s 54 and read 4.04M
  cache tokens against 3.23M: the smaller document made the agent search more, and
  the searching returned nothing.
- Third confirmation of the bottleneck: **10 of the 14 files both v5 runs missed
  are written verbatim in v5's own document**, matched on exact expanded paths.
  v4 was 9 of 13.
- The comparison is cross-condition — v5 under `ff473341ffbf`, everything else
  under five earlier conditions — because registering an arm rotates the whole-file
  hash of `arms.mjs`. Tolerated, not clean; recorded in every table.

## 2026-08-29 — Correction: `v2`, not `v4`, is the cheapest per correct file

**Status:** Accepted; corrects the consequences of "v4 is the product candidate"
above, which is left standing as written

**Context:**

That entry called `v4` "the best cost-per-result of the seven arms". Measured as
dollars per correctly named file, it is not:

| arm | $/cell | correct | $/correct file |
|---|---:|---:|---:|
| `v2` | $1.11 | 9.5 | **$0.117** |
| `v4` | $1.28 | 10.5 | $0.122 |
| `control` | $1.63 | 10.4 | $0.156 |
| `toon` | $1.81 | 10.9 | $0.166 |

**Decision:**

Record the correction, and record what it means rather than only that it happened.

**Consequences:**

- Over 32 paid trap runs, cost tracks **turns** (Pearson r = 0.760), not document
  size, and barely tracks recall (r = 0.287). `v2` is cheapest because it stopped
  searching earliest — 50 turns and 2.43M cache tokens read, against control's 72
  and 4.56M — and it also found the fewest files. Its price and its recall are one
  line, not two, so `v2`'s cost cannot be bought without its recall.
- The `v2`↔`v4` gap in dollars per correct file is 4%, at n=2, with overlapping
  ranges ($1.06–$1.15 against $1.06–$1.51). It does not separate. `v4` remains the
  better trade on the evidence — one more correct file for four more turns and
  $0.17 — but on cost efficiency the two are indistinguishable.
- Cost is only strictly comparable across similar prompt-cache states, and `v2` was
  bought inside a 12-cell sweep where `v4` and `v5` were 4-cell single-arm sweeps.
  Against over-reading that: `v4`'s cheapest cell equals `v2`'s at $1.06.

## 2026-08-30 — `v4` is cheapest per correct file after all; rankings at n=2 are not evidence

**Status:** Accepted; supersedes "Correction: `v2`, not `v4`, is the cheapest per
correct file" of 2026-08-29, which is left standing as written

**Context:**

`v2` was bought a second time to test whether its $1.11 a cell was a
cache-position artifact: its first two runs came from inside a 12-cell sweep with
a warmed prompt cache, where `v4` and `v5` were bought as 4-cell single-arm
sweeps. 4 cells, $3.13 against $2.18–$3.79 quoted, matrix `02a2aa102aae`, after
140 idle minutes — past even the one-hour cache TTL.

It is a clean replication: `promptSha256` is `1566e627cf98…` on both sets, task
and ground-truth shas identical, and the condition differs only by registry
entries in `arms.mjs` that cannot change what the `v2` arm is handed. All four
cells clean, reconciling to zero residue, with `estimatedUsd` matching the sum of
per-model `costUsd` to $0.00000000.

A prediction was registered before the purchase: the observable is **turns**,
because a cache changes the price of a turn and never how many the agent takes.

**Decision:**

Record that `v4` is cheapest per correct file, that the previous day's correction
was wrong, and that no ranking in the cost column is to be quoted from n=2 again.

**Consequences:**

- Cost per trap cell rose 36.7%, $1.1090 → $1.5163. Decomposed against a rate card
  recovered from the records themselves — $2/M input, $10/M output, $0.20/M cache
  read, $2.50/M cache write, which reconstructs the billed figure to the cent on
  all four runs — the increase is **21% cold start** (cache write, +34,610 tokens)
  and **79% the agent working more** (cache read +1.25M from 10% more turns,
  output +20.6%, thinking +24.1%). Turns rose, so by the registered rule this is
  not a cache effect.
- Pooled at n=4, `v2` is $1.31 a cell and **$0.135 a correct file** against `v4`'s
  **$0.122**. The original claim stands; the correction does not.
- **The governing number: `v2`'s own cost spread across four runs of one identical
  prompt is 43%, where the spread between all eight arms is 36%.** On recall the
  same shape holds — 12.5 pp inside `toon` against 4.8 pp between the means of all
  eight arms. The noise inside one arm exceeds the signal between all of them.
- Equal n does not repair this. Taking one pass per arm and switching from each
  arm's first run to its last moves `v2` from 8th to 3rd and `v31` from 2nd to
  7th, on the same data with the same n.
- `v2`'s recall rose to 40.6% at n=4, with one cold run at 45.8% — its best — and
  it reached `apps/webapp/app/v3/schedules.ts`, which neither warm run did. `v2`
  remains last on both recall and precision, which are the only claims about `v2`
  that survived doubling the sample.
- What survives generally: `toon` over `control` by 2.1 pp at n=10 each, still
  inside the ±10 pp band; 11 of 24 answer files never named by anyone across 34
  trap runs; the 54.2% ceiling; and that **precision is more stable than recall**
  — `v5` and `control` hold the top of that column under both selection rules.
- Standing rule from this: **do not publish an ordering of arms from fewer than
  the runs it would take to separate the observed gap.** This repository ranked
  `v4` and `v2` against each other three times in two days, on overlapping data,
  reversing twice.

## 2026-08-30 — The measured quantity is passes, not bytes; and the ceiling was a property of the models we had bought

Matrix `e8fa9e2191a8`, 48 of 48 cells: `control` against `v2` on `haiku`,
`sonnet`, `opus` and `claude-fable-5`, two tasks, three repetitions, $53.47.
Every run reconciles to what it was billed, to the token.

**Decision: read this benchmark on resources at held recall, not on recall.**
`AGENTS.md` states the hypothesis as efficiency, and three of the four models
hold recall exactly — 43.1% → 43.1%, 45.8% → 45.8%, 44.4% → 44.4%. Recall is the
column that should stand still. Every earlier write-up led with it, and that is
why six documents from 7 KB to 58 KB read as one undifferentiated band.

**What the document costs and saves:**

- Across all 48 runs, $29.40 without it against $24.07 with it — **18.1%**.
  Excluding `haiku`, where the saving was bought by halving recall, **17.3%**.
- **Two of eight model/task comparisons survive their own spread**: `opus` on the
  floor (+64.3%, $0.777/$0.916/$0.828 against $0.307/$0.310/$0.284) and `fable`
  on the trap (+26.8%, $4.106/$3.594/$4.732 against $2.855/$2.762/$3.480). The
  other six are smaller than the gap between three repetitions of one cell.
- The saving scales with the model's price, not its share: `opus` and `fable` are
  18.2% and 25.7% over a leg, which is $12 against $111 per hundred trap runs.
- `sonnet` is the only model dearer with the document, on both tasks — −7.0% and
  −30.1% — with thinking +46% and wall clock +18%. Inside the spread; a direction.

**The mechanism, and it is not the one the size line assumed.** On `fable` tokens
fall 58.5% while bytes read fall 10.8% and files read *rise*. Cache read falls
64.5% and passes fall 27 → 9; context per pass rises 48k → 51k. The multiplier
moved, not the size. Priced at list rates — which reproduce the SDK's estimate to
within 1.5% — the $1.11 saving is cache read $0.838, output $0.240, cache write
$0.018. **Cache write is flat at 115.0k → 113.6k, so a 13,231-byte document costs
nothing to install**: the control arm writes as much into cache from files it
opens itself.

**What the document removes is searching, not reading.** Grep falls 20–40% on all
four models; three of four then open *more* files, because a named file is a
reason to open it. Of 53 distinct files the treatment arm opens, 40 were already
named in the document it was handed.

**Correction, to the entry immediately above this one.** "11 of 24 answer files
never named by anyone across 34 trap runs; the 54.2% ceiling" is wrong. Union of
everything a model ever named, six trap runs each: `haiku` **21/24**, `sonnet`
12/24, `opus` 12/24, `fable` 12/24. Three models across a four-fold price range
converged on twelve files, ten of them shared. Those files were unreached by the
sonnet-family arms, not unreachable. `haiku` buys the difference with a wider net
— 20–22 files named a run against `sonnet`'s 10–11 — and pays in precision.

**This per-file result may not be used to extend the Feature Model.** It is a
report of which files an arm reached, and the 2026-08-28 rule forbids that
direction. If the gap is worth closing, the derivation goes to a reader that has
not seen it.

**Not established.** Six of the eight money comparisons. `haiku`'s 27.8 pp
collapse under the document — its runs read 16.7 / 16.7 / 54.2, a 37.5 pp spread,
and its best run made 2 passes and 1 tool call for $0.06, answering from the
document. Why `fable`'s passes collapse: one *control* run packed 89 tool calls
into 11 passes, denser than two of the three runs holding the document, so the
document removed variance rather than teaching a technique. `sonnet` and `opus`
never exceed 1.58 tool calls per pass in any of their 24 runs, so that difference
sits in the model.

**Instrument.** `--only-model` added beside `--only-arm`, and pricing extracted to
`scripts/bench/price.mjs`. Both are outside every identity; `conditionSha256`
stayed `ff473341ffbf` throughout.

# Benchmark Protocol

## Question

Does a trusted Feature Model help an AI coding agent identify where a feature
change belongs more accurately, or with less effort, than repository exploration
alone?

The control and treatment arms differ in whether the prompt contains the Feature
Model, and in nothing else. Every other input and execution setting is part of
the recorded condition and must match.

## Tasks

- A `trap` task measures recall where the answer is hard to recover from the
  feature's own vocabulary.
- A `floor` task checks that the document does not harm an answer ordinary
  repository search should find.
- Every task is locked to a full repository commit and carries ground-truth
  provenance. Ground truth derived from a merged diff is preferred; authored
  ground truth must say who derived it and how it was checked.

## Three identities

One hash used to answer three unrelated questions, and answered all of them
badly: it covered the runner source, so improving a failure diagnostic orphaned
every paid cell, while the frozen verdict thresholds sat in a file no hash
covered at all. Behaviour-neutral edits were punished; the frozen decision was
unguarded.

| Identity | Question | Rotating it |
|---|---|---|
| `conditionSha256` | Would a different agent have behaved differently? | **Expensive.** Runs on either side are not comparable; a registered matrix refuses its own cells; every baseline invalidates |
| `captureSha256` | Would the same run have been recorded differently? | Free. Older records lack newer fields; the report names any section it cannot fill |
| `scoringSha256` | Would the same record have been read differently? | Free, and loud. Every run re-scores; a baseline refuses a cross-version delta |

The three cover disjoint source, and a test proves it. The answer schema is
hashed as a value rather than as a file, because it shares a file with the
run-record shape — hashing the file would put the record shape inside the
condition, which is the coupling that made adding one field cost a re-buy.

## The agent

Cells run in-process through the Claude Agent SDK. The condition records the SDK
version, because the SDK carries its own Claude Code runtime and its own price
table.

The condition is **declared and observed**. What the runtime reports it assembled
is recorded on every run and checked against what was asked for; a run whose
observed toolset, permission mode, MCP servers or agents differ is not a run of
that experiment. This is not a formality — the first sealed run under the SDK had
two of the operator's own MCP servers attached to a benchmark agent, and this
check is what caught it.

Delegation is impossible by construction: the Agent tool is not granted and the
built-in general-purpose agent is disabled. Per-agent accounting exists anyway
and is exercised by fixture, so the report can state that nothing delegated
rather than print an unexplained zero.

**Neither arm receives an instruction file, from any scope** — not the operator's
`~/.claude/CLAUDE.md`, not the subject repository's own `CLAUDE.md`, `AGENTS.md`,
`.claude/rules/` or `.claude/agents/`. An instruction file is a third source of
guidance that is neither the repository nor the Feature Model; it falls on both
arms and moves both, so it adds variance without informing the comparison. This
is stated because it is a property of the experiment, not because of how the
isolation happens to be implemented — an earlier mechanism named two paths and
kept the subject repository's files deliberately.

That isolation is **declared and not observed**. What the runtime reports it
assembled covers tools, permission mode, MCP servers, agents and model, and
nothing about how the prompt was composed; raw API bodies are deliberately not
captured, so the detector that once caught the operator's own instructions inside
ten paid runs no longer exists. In its place the report compares the size of the
prompt the runtime built across repetitions of one arm on one task, which are
handed byte-identical text: a difference was added around it. That is a tripwire,
not a proof — a spread of zero says nothing changed between those runs, never
that nothing is there.

The prompt-cache TTL is pinned. Claude Code otherwise chooses it by subscription
state, and a one-hour cache write is billed at twice a five-minute one — an
unpinned TTL makes the cost of an identical cell depend on how much credit was
left that afternoon.

## Matrix

A matrix is created and validated before any paid cell runs. It fixes the task
set, arms, models, repetitions, condition, execution order, prompts and model
documents. Its identity is the SHA-256 of that manifest.

`createdAt` is recorded and **not** hashed. A matrix is identified by the
experiment it describes, not by the minute someone typed the command. Hashing it
meant `--plan` printed an id no run would ever register, and re-running an
interrupted sweep minted a fresh matrix and re-bought every cell.

For every task, model and repetition there is exactly one control cell and one
cell per requested treatment arm. A run belongs to a matrix only when its cell
identity and matrix identity match exactly.

## Records

A record is self-sufficient: every report section is derivable from stored
records alone, with no dependency on the agent's own transcripts, which age out.
Beside each record are two siblings. One holds the rendered prompt, the agent's
prose answer and the telemetry requests, and is kept in version control. The
other holds the verbatim message stream and is not: it runs to a megabyte a cell
of somebody else's source, read only by an audit, and it was 10.45 MB of the
13.26 MB committed across eighteen attempts. The record names the sha of both, so
a stream recovered from elsewhere can still be proven to be the one that run
produced — the integrity claim does not depend on the bytes being in git. All
three are immutable; a retry takes the next attempt number and both attempts
stand.

A valid run must match one expected cell, run at that cell's commit, carry the
matrix's condition, return an answer the schema accepts, complete successfully
with the expected model **actually answering**, leave the arena clean, and be the
only accepted run for that cell.

Missing, duplicate, foreign or structurally invalid cells prevent a verdict.
Failed, dirty and invalid-answer attempts are retained and reported, but never
enter an average.

## Accounting

- `usage.byModel` covers the whole tree including sub-agents and is the field for
  token accounting. `usage.mainLoop` excludes them and is stored beside it, so
  the two are never conflated.
- Per-pass output is read from the closing stream delta, not from the opening
  message, whose figure is a placeholder written before generation. The observed
  per-pass sum reconciles to the billed total with zero residue; a residue in
  input or either cache field means a request the reader never saw, and is a
  defect rather than a rounding.
- A model billed with no observed pass is Claude Code's own housekeeping. It is
  reported, never distributed across passes.
- **There is no summed token total.** Adding cache reads at face value produces a
  figure dominated by re-reads that is not billing-weighted.
- **A second opinion is recorded.** Claude Code's native OpenTelemetry exports to
  a local sink for the duration of each cell, and every `claude_code.api_request`
  event carries the subsystem that issued it. Where telemetry agrees with the
  message stream the figures are corroborated by a separate emitter, transport and
  serialisation, rather than merely being self-consistent; where it disagrees, one
  of two readers is wrong and the report says so instead of averaging them.
  `query_source` also names what could otherwise only be inferred: a delegated
  request says so, and the housekeeping model turns out to say
  `generate_session_title`. Telemetry is emitted only while a run happens, so it
  cannot be added to a finished sweep — which is why it lives in the runner.
- **Every dollar figure is an estimate**, computed by the SDK from a price table
  bundled at build time, and a row whose `costBasis` is `unknown` was priced at a
  guess at the default model's rate. Cost is never combined with quality: lower
  cost at lower recall is a trade, and which trades are worth making is a
  person's call.

## Scoring

File recall and precision are separate measures. Symbols are diagnostic and do
not affect the verdict. Paths and symbols match exactly; substring symbol matches
are not accepted.

Recall is paired by task, model and repetition. **Repetitions are averaged within
each task, then tasks receive equal weight.** A task with more surviving runs or
a wider ground truth cannot acquire extra weight.

The thresholds fixed before the first benchmark remain unchanged:

- a treatment-control recall gap of at least +25 percentage points means the
  document earns its keep;
- an absolute gap of at most 10 percentage points means it makes no difference;
- a gap between those is inconclusive.

Trap tasks determine that reading. A trap task missing from either arm forfeits
the reading rather than shrinking the population it is computed over. Floor tasks
are required for a protocol-level verdict and are reported separately as the
control for harm; any observed floor harm overrides a positive trap reading. Harm
requires both figures to exist — an arm that did not run is not harm.

## Reporting

One reporter, twelve sections, fixed order, for every project, task set and arm
set. **A section is never omitted.** When its input is absent it prints its
heading and one sentence naming what is missing and why, and the closing section
lists every section that degraded.

That rule is the whole mechanism. The generation before this one lost four
analysis sections when the verdict path was rewritten, and nobody noticed,
because a reader cannot miss what was never printed.

## Baselines

A baseline is comparable only when the condition, the scoring identity, the task
set, the repository commits, the arms, the models, the repetitions and the
document identities all match. Otherwise the report names which of those differ
and refuses the delta — silence would read as nothing having changed.

Capture it with `--set-baseline`, which refuses an incomplete matrix and refuses
to overwrite: capturing one is a claim that this result is the thing to measure
against, and moving that claim should look like deleting a file rather than like
running a command twice. Two older baseline shapes exist on disk, from protocol
v0 and from v1's single instrument hash. Neither is comparable with anything
here, and the report says so rather than reporting them as no baseline at all.

## Execution

The matrix records a deterministic counterbalanced order before execution, so no
arm always pays for the cold prompt cache. Each cell runs with a wall-clock
timeout and a per-cell spend ceiling. A cell that fails is reported with its
reason; a cell that could not run at all leaves no record, so the sweep is the
only place its reason survives.

Raw API bodies are not captured, so what the context window held can be inferred
from cache growth but not read directly. Benchmark agents receive only the
read-only tools the condition declares.

Preview a sweep, spending nothing:

```sh
node scripts/bench/sweep.mjs --plan --project bench/<project>
```

The id it prints is the id the run will register. Run it by dropping `--plan`;
re-running the same command resumes rather than re-buying. Report with:

```sh
node scripts/bench/report.mjs <matrix.json>
```

## Legacy

Two earlier generations of evidence remain on disk and remain renderable through
`scripts/legacy/`, which is frozen and never extended:

- **Protocol v0** — `results/*.json`, rendered by `legacy/bench-report.mjs`.
  Matched symbols by substring and took a flat mean over runs rather than the
  task-weighted rule above. On one sweep those two rules read 44% → 46% and
  43.8% → 45.8%: the measurement did not move, the rule did. Every v0 figure was
  produced by a rule this protocol forbids, and the report says so at the top.
- **Protocol v1 under the CLI runner** — `runs/<matrixId>/`, rendered by
  `legacy/bench-report-v1.mjs`. Scored by the current rule, so its figures are
  read correctly, but run by a different agent on a different runtime. No delta
  may be computed across that boundary.

Neither legacy path can mint a matrix or spend. Historical results are never
promoted by filling in missing metadata after the fact.

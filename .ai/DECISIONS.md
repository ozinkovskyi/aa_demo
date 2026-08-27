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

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

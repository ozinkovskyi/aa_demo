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

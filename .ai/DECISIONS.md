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

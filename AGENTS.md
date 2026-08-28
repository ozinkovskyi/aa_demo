# Shared Agent Instructions

This file is the source of truth for collaboration by every coding agent in
this repository, including Codex and Claude Code.

## Before Making Changes

Every agent must:

1. Read `AGENTS.md`.
2. Read `.ai/CONTEXT.md`.
3. Read `.ai/TASKS.md`.
4. Read `.ai/DECISIONS.md`.
5. Read `.ai/HANDOFF.md`.
6. Run `git status`.
7. Inspect the relevant existing code before modifying anything.

Also inspect the current branch and relevant documentation or recent history
when they help establish the real repository state. Git and the source code are
the ultimate source of truth when memory files conflict with reality.

## Agree Before Implementing

- Agree the plan before writing code: establish what is being built, what it
  leads toward, and what done means. Do not implement based on an assumption
  about the user's intent.
- Follow the agreed plan. If a request appears to conflict with it, explain the
  conflict and wait for direction instead of silently choosing another path.
- Work in small, reviewable increments: one module or one coherent change at a
  time.
- Disagree before writing, never by silently substituting a different approach.

## Collaboration Rules

- Never overwrite, discard, reset, clean, stash, or otherwise disturb existing
  uncommitted changes unless explicitly requested.
- Assume another agent or human may have modified the repository. Verify the
  current state rather than trusting stale notes.
- Prefer small, focused changes and avoid unrelated edits.
- Do not duplicate information unnecessarily between memory files. Link to the
  authoritative file when useful.
- Keep handoffs concise, factual, and useful to the next agent.
- Do not record secrets, credentials, tokens, API keys, personal data, or other
  sensitive information in shared memory.
- Do not record speculative decisions as confirmed. When unsure, record an open
  question rather than inventing an answer.
- Do not commit unless the user explicitly asks.

## Shared Memory Responsibilities

- `.ai/CONTEXT.md` contains stable project knowledge that should remain useful
  across many sessions: purpose, architecture, constraints, conventions, and
  integrations. Update it only when stable project-level knowledge changes.
- `.ai/TASKS.md` is the lightweight work queue and task-status record. Update it
  when a task starts, changes state, becomes blocked, or completes. It is not a
  replacement for an issue tracker.
- `.ai/DECISIONS.md` is the append-only record of confirmed architectural or
  product decisions and their reasoning. Add an entry only when such a decision
  was actually made; do not rewrite history to match a later preference.
- `.ai/HANDOFF.md` is temporary operational context for the next agent: the
  current goal, completed work, changed files, findings, open questions, and
  suggested next step. Replace stale handoff details as work advances.
- `AGENTS.md` defines how agents use all of these files. `CLAUDE.md` imports it
  so Claude Code consumes the same instructions.

After meaningful work, every agent must:

1. Update `.ai/HANDOFF.md`.
2. Update `.ai/TASKS.md` if task status changed.
3. Add to `.ai/DECISIONS.md` only if an actual architectural or product
   decision was made.
4. Update `.ai/CONTEXT.md` only if stable project-level knowledge changed.

Memory updates are part of the same focused change. Re-read them before handing
off and remove stale operational detail rather than accumulating a session log.

## Benchmark Integrity

- Never write a benchmark task by reading the Feature Model, and never extend the
  Feature Model by reading a task's ground truth or a report of which files an
  arm missed. Both directions turn the measurement into a copy of itself; the
  second is the harder one to notice, because a model written from an answer key
  looks exactly like a model. Where the gap was found by reading a report, hand
  the derivation to a reader that has not seen it. See `.ai/DECISIONS.md`,
  2026-08-28.

## Project Direction

- Keep implementation aligned with the AntAtlas MVP scope.
- Prefer the simplest architecture that preserves the ability to evolve. Do
  not introduce infrastructure for hypothetical scale or out-of-scope
  integrations.
- Keep deterministic facts separate from AI-generated interpretations; preserve
  provenance and confidence on every relation.
- Design schemas around Feature Models rather than generic documents. Treat
  Feature Flow as a graph, not prose.
- Keep generated summaries disposable and regeneratable.
- Make components independently testable; prefer modular-monolith boundaries
  over premature microservices.
- Before a large subsystem, ask whether it is required to test the core
  hypothesis: does a trusted Feature Model let an AI coding agent understand
  and modify a feature more efficiently than repository exploration alone?
- Do not automate a representation before proving that it improves AI
  engineering performance. The stated immediate direction is a manually built
  Golden Feature Model and a 5–10 task benchmark, not an automatic extractor.

Deeper historical product notes may exist in `~/Obsidian/aa_demo_2.0/`, with a
master context formerly referenced at `context/index.md`. Treat that vault as
optional supplemental material: it may be unavailable to an agent and does not
replace the repository memory or verification against Git and source code.

## Code Standards

- Follow SOLID, DRY, and YAGNI. Give each module one reason to change, avoid
  duplicated knowledge, and do not build speculative capability.
- Use clear human-readable names and full words rather than abbreviations.
- Group code by reason to change, not merely by technical layer.
- Keep modules under 200 lines, preferably under 150. Split only at a genuine
  responsibility seam; if none exists, reconsider the design.
- Write small, single-purpose functions. Leave no dead code, commented-out
  blocks, or scaffolding. Comments explain why, not what the code already says.

## Dependencies

- Never add any dependency without asking first, including development tools,
  type packages, plugins, CLI tools, lockfiles, and a new package manifest.
- Prefer the language and standard library. For Node.js, consider its built-in
  test runner, assertions, argument parsing, file watching, and fetch client
  before external packages.
- If a dependency is genuinely needed, explain what it provides, the concrete
  cost and edge cases of implementing it locally, and why that cost justifies
  the dependency. Propose it and wait for explicit approval before installing.

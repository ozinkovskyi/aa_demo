# Project Context

## Project Purpose

This repository is the AntAtlas Feature Model benchmark. Its stated hypothesis
is that a trusted Feature Model can help an AI coding agent understand and
modify a feature more efficiently than repository exploration alone.

## Architecture

- The repository contains Feature Models under `models/`, benchmark artifacts
  under `bench/`, JSON Schema and generated TypeScript schema material under
  `schema/`, and benchmark/model tooling under `scripts/`.
- The checked-in models currently document the Scheduled Tasks feature of the
  `trigger.dev` repository at specific source commits.
- Model and benchmark scripts are implemented as ECMAScript modules (`.mjs`).
- The detailed application or deployment architecture beyond this benchmark
  tooling is unknown from the inspected root files.

## Important Constraints

- Node.js 22 or newer is required by `package.json`.
- The project is private and is not published as a package.
- Dependencies require explicit user approval before they are added.
- Feature Models should keep deterministic facts separate from AI-generated
  interpretations and preserve provenance and confidence on relations.
- Generated summaries should remain disposable and regeneratable.
- Feature Model completeness commands are data, not shell programs; tooling
  accepts only a parsed, allowlisted `git grep` form.
- Benchmark agents are read-only and benchmark tooling must not discard a dirty
  arena or capture raw API request bodies.
- Neither arm receives an instruction file, from any scope — not the operator's,
  not the subject repository's own. See `.ai/DECISIONS.md`, 2026-08-28.
- Confirmatory benchmark runs follow `bench/PROTOCOL.md`: immutable matrices,
  structured answers, exact scoring, required floor tasks and fail-closed
  reconciliation. Records are `recordVersion` 2 and identity is split three ways
  — condition, capture, scoring. Protocol v0 and protocol v1 under the CLI runner
  are historical, renderable through `scripts/legacy/`, and no delta may be
  computed across either boundary.

## Development Conventions

- Use vanilla language/platform capabilities by default.
- Prefer small, reviewable changes and modular files organized by
  responsibility.
- The full collaboration and code rules live in `AGENTS.md` and are not
  repeated here.
- Run repository tests with `node --test test/*.test.mjs`; verify generated
  schema types with `node scripts/generate-schema-types.mjs --check`.

## Known Integrations

- Three declared npm dependencies: `@toon-format/toon`, and
  `@anthropic-ai/claude-agent-sdk` with `@anthropic-ai/sdk` for the benchmark
  runner. Those two install ninety-nine packages through the MCP SDK's peer
  dependency; versions are pinned exactly so the condition cannot drift.
- The repository analyzes source from `trigger.dev`; the checked-in model
  directories identify the exact source commit they describe.
- An optional external Obsidian vault has historically held deeper product
  notes, but it is not part of the Git-tracked shared-memory system.

## Open Questions

- The intended end-user interface and deployment shape for AntAtlas are not
  established by the inspected repository files.
- The acceptance policy for choosing a completed v1 matrix as the moving
  baseline remains a human product decision.

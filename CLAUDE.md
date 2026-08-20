# aa_demo

## Persistent notes / memory

Project notes, decisions, and backlog for this repo live in Obsidian, not in this repo:

    ~/Obsidian/aa_demo_2.0/

Check that folder at the start of a session for prior context, and write new
decisions, plans, or backlog items there as markdown notes as work happens.

The full MVP master context (product vision, Feature Model design, extraction
pipeline, system design) lives at `~/Obsidian/aa_demo_2.0/context/index.md`.

## Working on AntAtlas — operating principles

- Keep the implementation aligned with the MVP scope (see the vault's
  `vision-and-scope.md` for what's explicitly out of scope).
- Prefer the simplest architecture that preserves the ability to evolve.
- Do not introduce infrastructure for hypothetical scale, or out-of-scope
  integrations.
- Keep deterministic facts separate from AI-generated interpretations;
  preserve provenance and confidence on every relation.
- Design schemas around Feature Models rather than generic documents. Treat
  Feature Flow as a graph, not as prose.
- Keep generated summaries disposable and regeneratable.
- Make components independently testable; prefer modular-monolith boundaries
  over premature microservices.
- Before implementing a large subsystem, ask whether it is required to test
  the core hypothesis: does a trusted Feature Model let an AI coding agent
  understand and modify a feature more efficiently than repository
  exploration alone?
- Critical rule: do not automate a representation before proving that the
  representation improves AI engineering performance. The immediate next
  step is a manually-built Golden Feature Model + a 5-10 task benchmark, not
  the automatic extractor.

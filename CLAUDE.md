# aa_demo

## How we work — read this first

- **Agree the plan before writing any code.** Not only the next step, but
  what we are building toward and what "done" looks like. No implementation
  starts from an assumption about my intent.
- **Follow my plan, not your own.** Hold the big picture in mind, and say out
  loud when something I ask for seems to conflict with it — but say it, do
  not route around it. Picking a different direction and justifying it
  afterwards is not agreement, it is a decision taken without me.
- **I review everything you write.** Work in small, reviewable increments and
  then stop: one module or one coherent change at a time, never a finished
  subsystem dropped at once. A large batch of files cannot be reviewed, and
  volume is not progress.
- **Disagree before writing, never by writing.** If you think an approach is
  wrong, say so and wait for an answer. A silent substitution costs far more
  than the conversation would have.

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

## Writing code — applies to every generated file

These are not aspirations. Code that breaks them is not finished.

- **SOLID.** One reason to change per module. Depend on abstractions, not on
  concrete implementations. Adding a new case should mean adding a file, not
  editing a growing conditional or a god function.
- **DRY.** No rule, list, or piece of knowledge expressed in two places. If
  the same fact appears twice, one of them is a future bug.
- **YAGNI.** Build only what is needed now. No fields nobody reads, no
  options nobody sets, no abstraction with a single implementation and no
  second one in sight. Delete speculative code rather than carrying it.
- **Naming is for human engineers**, not for compilers. Full words over
  abbreviations (`checkSchedule`, not `chkSch`). Names should say what a
  thing *is* or *does*, so that reading the call site is enough to
  understand it without opening the definition.
- **Modular structure.** Group by reason-to-change, not by technical layer.
- **Module size: 200 lines hard ceiling**, 150 preferred. A file that
  crosses it gets split — but split along a real seam, by responsibility.
  Slicing a cohesive file at an arbitrary line to satisfy the number makes
  the code worse, so if no honest seam exists, that is a signal the design
  is wrong, not that the rule should be waived.
- **Clean code.** Small functions that do one thing. No dead code, no
  commented-out blocks, no leftover scaffolding. Comments explain *why*,
  never restate *what* the code already says.

## Dependencies — vanilla by default

- **Never add a dependency without asking first.** This covers every form of
  it: `npm install`, `pip install`, a new line in `package.json`, a lockfile,
  a plugin, a CLI tool the code shells out to. Dev dependencies, type
  packages, test runners and build tooling are dependencies too — there is no
  "small" or "harmless" category that is exempt.
- **Creating a `package.json` where none exists** is itself the decision to
  start a dependency graph. Ask before doing it, not after.
- **Solutions are vanilla.** Use the language and its standard library. Node
  ships a test runner, an assertion library, an argument parser, file
  watching and a fetch client; reach for those before anything external.
- **If a dependency is genuinely needed, prove it.** State what it does, what
  writing that by hand would actually cost — lines, edge cases, ongoing
  maintenance — and why that cost is worse than taking the dependency on.
  "It is the standard choice" and "everyone uses it" are not arguments.
- **Propose, then wait.** Do not install while the proposal is open, and do
  not treat silence or an unrelated approval as consent.

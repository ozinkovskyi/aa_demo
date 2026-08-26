# Current Handoff

## Last Updated

2026-08-26

## Last Agent

Codex

## Current Goal

Initialize the repository's shared-memory system for Codex and Claude Code;
do not begin feature implementation.

## Completed

- Created the shared instructions and four purpose-specific memory files.
- Made Claude Code import the common instructions through `@AGENTS.md`.
- Preserved the useful project, workflow, code, and dependency rules previously
  held in `CLAUDE.md` by moving them into the shared instructions.

## Files Changed

- `AGENTS.md`
- `CLAUDE.md`
- `.ai/CONTEXT.md`
- `.ai/TASKS.md`
- `.ai/DECISIONS.md`
- `.ai/HANDOFF.md`

## Important Findings

- Branch at setup time: `feature-model-mvp`.
- The working tree already contained uncommitted benchmark, model, skill, and
  result-file changes before this setup. They were not modified by this work.
- This is the initial shared-memory setup; there was no prior repository-level
  handoff to summarize.

## Open Questions

- The ownership and completion state of the pre-existing uncommitted changes is
  unknown.
- The next product task has not been agreed.

## Suggested Next Step

Review and commit the shared-memory files separately if desired, then agree a
small next task after reconciling the existing working-tree changes.

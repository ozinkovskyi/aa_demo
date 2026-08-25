# Superseded runs

Answers kept as evidence, excluded from scoring because the task they answered
no longer exists in that form. `loadRuns` in `scripts/bench-report.mjs` reads
only `*.json` directly under `results/`, so nothing here is scored.

## entitlement-on-update — 4 runs, 2026-08-21

Answered this statement:

> The limit on how many schedules an organization may have is applied when a
> schedule is created but not when an existing one is updated. We want it
> applied to updates as well. Name the file that enforces the limit today, and
> every call path that would newly become subject to it.

It contradicted the answer contract, which asks for `only files that must
change`. Applying the limit to updates means editing the guard in
`checkSchedule.server.ts` and nothing else — the two callers do not change,
they merely start being gated. So all four runs, in both arms, named one file,
scored 33% recall at 100% precision, and named the other two files in prose.

The ground truth was not at fault and was not touched: the three files were
re-verified in the source at `c668b72c3`. The statement was rewritten so the
change genuinely requires editing each caller.

## fires-once-then-stops — 4 runs, 2026-08-21

The task was retired, not rewritten. Both arms scored 100% recall on both
repetitions, in 2 to 6 turns: one ground-truth file, findable by search. It
separated nothing and cost money on every sweep.

The plan had been to replace it with a task derived from a real merged pull
request, so that neither the task text nor its answer would be ours. That is
not possible at `c668b72c3`: it is the tip of `main`, so no pull request is
merged after it, and every pull request merged before it is already present in
the working tree and can be recovered with `git log -S`. A task built that way
would measure whether the agent reads history, not whether it locates code.

Reviving the idea means unpinning the commit, which in turn means re-verifying
every reference in the Feature Model — it is checked against `c668b72c3` alone.
That is its own piece of work.

The task file itself is recoverable from git history.

## Everything from the 2026-08-20 sweep — 6 runs

Moved aside when the trust work landed. The treatment arm in these runs was
handed a 45,601-byte document that carried Mermaid diagrams, lived at the
application level rather than per feature, and made no checked claim about what
it had verified. The document it would be handed now is 24,000 bytes and states
what was re-derived at the commit.

Recall from these runs is still meaningful; token and cost figures are not
comparable with anything measured against the current rendering, and the
baseline guard in `bench-baseline.mjs` refuses to compare across them by
document fingerprint. Control-arm runs are unaffected in principle — that arm
never sees the document — but they were moved too, so that one baseline
describes one sweep rather than a mixture of cache conditions.

## entitlement-on-update — 4 more runs, 2026-08-21 (second rewrite)

The rewrite that asked every caller of the limit check to state create-versus-update
made the task trivial: the answer was exactly the callers of a uniquely-named class,
both arms scored 100% on both repetitions, and the task separated nothing. The
wording now anchors on the observable outcome — an organization ending up with one
more active schedule — so the two activation routes, which consult no limit and
never mention CheckScheduleService, have to be found rather than grepped.

## Every prose run — 8 here, 4 more at `trigger-dev-d98f64bb0`, 2026-08-25

The arm itself was dropped, not a task. `prose` was handed the same facts as
`model` with the structure taken out, and existed to answer one question: is the
advantage the structure of the document, or merely that someone wrote the facts
down. It was asked three times and answered the same each time — not the
structure — and an arm kept open after its question is answered spends money to
re-confirm it, and leaves a document in the repository waiting to be tuned
against a task it has already been scored on.

The registry entry, `render-prose.mjs` and both `PROSE.md` files are gone, so
nothing renders this arm and no sweep can name it. The 12 answers are kept here
because the reports and the vault notes dated on or before 2026-08-25 cite their
figures, and a citation whose source has been deleted cannot be checked.

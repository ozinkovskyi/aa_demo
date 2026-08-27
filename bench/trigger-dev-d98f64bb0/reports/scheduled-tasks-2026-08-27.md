# Scheduled Tasks — benchmark, 2026-08-27

> **Protocol v0 — frozen, and not comparable with any current report.**
> Symbols are matched by substring, which the protocol since forbids, and the
> verdict below is a flat mean over runs rather than the task-weighted rule
> `bench/PROTOCOL.md` mandates. On the same sweep those two rules read 44% → 46%
> here and 43.8% → 45.8% under the current one: the measurement did not move,
> the rule did. Kept so evidence recorded under v0 stays renderable.

4 runs at commit `d98f64bb0`. 2 arms: **claude + repo** sees the repository alone; **aa_demo** sees the same repository, plus the Feature Model as TOON.

## Verdict

Fixed before the first run: a gap of 0.25 or more in mean recall on the trap tasks means the document earns its keep; a gap within 0.1 means it does not. The floor task is excluded — both arms should pass it. Every treatment arm is read against the same repository-only arm, by that same rule.

| model | arm | trap tasks | claude + repo recall | arm recall | gap | reading |
|---|---|---:|---:|---:|---:|---|
| sonnet | aa_demo | 1/1 | 44% | 46% | +2% | the document makes no difference |

## Against the baseline

No baseline recorded. Once a result is worth holding on to, capture it with `node scripts/bench-report.mjs <project> --set-baseline`; later reports will show what moved against it.

## What each arm opened

No transcripts found for these runs, so there is nothing to report here.

## Where the tokens went, pass by pass

No transcripts found for these runs, so there is nothing to report here.

## Which agent spent it

No transcripts found for these runs, so there is nothing to report here.

## What was in the context window

Read from the request bodies themselves, not inferred. Only the requests the agent made itself are counted — a sub-agent works from its own conversation, which holds neither the task nor the document. Every figure is per request and in tokens estimated at four bytes each, so they are comparable with each other rather than exact.

| arm | requests | system prompt | tool definitions | conversation | conversation: first → last | document's share of everything sent |
|---|---:|---:|---:|---:|---:|---:|
| claude + repo | 112 | 7 173 | 7 481 | 62 843 | 398 → 119 211 | — |
| aa_demo | 72 | 7 167 | 7 473 | 67 840 | 13 008 → 110 535 | 13% |

The conversation column is the one that moves. It starts as the task — plus the document, for the arm that gets one — and grows with every tool result the agent reads back. The document is a fixed cost paid on every pass; the reading an agent does is a cost it chooses, pass after pass, and it is the larger of the two by the end of any run that searches.

## window-surfaces — trap

Execution windows already exist on the server: a schedule can carry a window, and the engine places each run somewhere inside that window instead of exactly on the nominal cron time. Nothing surfaces this to users yet, and it is now being surfaced.

A declarative schedule must be able to set its window through `schedules.task()`. An imperative schedule must be able to create, update, clear and inspect a window through the public API and the dashboard. A schedule's API response must keep its nominal cron time as `nextRun` and expose the assigned time separately. The dashboard must show a schedule's configured window alongside its upcoming assigned times. And wherever a run's queued or elapsed time is shown, it must be measured from the nominal cron time rather than from the moment the run was placed inside its window.

Name every file in the application, excluding tests, that must change. Name only files that already exist — new files this change would add are out of scope.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 46% | 100% | 38% | 64 | 6 547 535 | $3.72 | 690s |
| claude + repo | sonnet | 2 | 42% | 91% | 38% | 68 | 5 424 983 | $3.31 | 509s |
| aa_demo | sonnet | 1 | 46% | 92% | 25% | 60 | 4 417 286 | $2.58 | 518s |
| aa_demo | sonnet | 2 | 46% | 79% | 38% | 60 | 3 768 076 | $2.73 | 580s |

**Walked past by at least one run:**

- `apps/webapp/app/components/runs/v3/TaskRunsTable.tsx`
- `apps/webapp/app/presenters/v3/NextRunListPresenter.server.ts`
- `apps/webapp/app/presenters/v3/RunPresenter.server.ts`
- `apps/webapp/app/presenters/v3/SpanPresenter.server.ts`
- `apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.tasks.scheduled.$taskParam/route.tsx`
- `apps/webapp/app/runEngine/concerns/traceEvents.server.ts`
- `apps/webapp/app/runEngine/types.ts`
- `apps/webapp/app/services/runsRepository/clickhouseRunsRepository.server.ts`
- `apps/webapp/app/v3/schedules.ts`
- `apps/webapp/app/v3/services/checkSchedule.server.ts`
- `internal-packages/schedule-engine/src/engine/scheduleTiming.ts`
- `packages/core/src/v3/schemas/schemas.ts`
- `packages/trigger-sdk/src/v3/schedules/api.ts`
- `apps/webapp/app/v3/scheduleWindow.server.ts`

## What these numbers do not cover

Recall and precision measure where a change belongs, not whether the change would work. They also say nothing about a claim made confidently and wrongly: a run can name every right file and still assert something the source contradicts. That failure is real — it happened on the first dry run, where the model carried a false note and the arm holding it repeated the note while the arm without it read the code and got it right. Every answer is stored in full alongside this report for that reason.

The tasks and their ground truth were written by the same person who built the model. A good result here argues for repeating the measurement against real merged pull requests, where neither the task text nor the answer is ours.

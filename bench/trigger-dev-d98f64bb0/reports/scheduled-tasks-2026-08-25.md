# Scheduled Tasks — benchmark, 2026-08-25

8 runs at commit `d98f64bb0`. 4 arms: **claude + repo** sees the repository alone; **aa_demo** sees the same repository, plus the Feature Model; **aa_demo, flat prose** sees the same repository, plus the same facts rendered as flat prose; **aa_demo, TOON** sees the same repository, plus the same facts as TOON.

## Verdict

Fixed before the first run: a gap of 0.25 or more in mean recall on the trap tasks means the document earns its keep; a gap within 0.1 means it does not. The floor task is excluded — both arms should pass it. Every treatment arm is read against the same repository-only arm, by that same rule.

| model | arm | trap tasks | claude + repo recall | arm recall | gap | reading |
|---|---|---:|---:|---:|---:|---|
| sonnet | aa_demo | 1/1 | 44% | 46% | +2% | the document makes no difference |
| sonnet | aa_demo, flat prose | 1/1 | 44% | 46% | +2% | the document makes no difference |
| sonnet | aa_demo, TOON | 1/1 | 44% | 42% | -2% | the document makes no difference |

**Structure against prose (sonnet):** 46% against 46%, +0% — the structure is not what helps — having the facts written down is. Both arms are handed the same facts, the same preamble and the same task; the flat rendering is refused if it drops one of them.

## Against the baseline

No baseline recorded. Once a result is worth holding on to, capture it with `node scripts/bench-report.mjs <project> --set-baseline`; later reports will show what moved against it.

## What each arm opened

Read from the transcripts the runs already produced. The last column is the one to watch: a file the model had already named and anchored that the arm opened anyway. Those reads are the model failing to be believed rather than failing to be complete, and shrinking the document does not touch them.

| arm | runs | tool calls per run | tokens returned per run | opened though already named |
|---|---:|---:|---:|---:|
| claude + repo | 2 | 154 | 120,530 | 124 / 220 |
| aa_demo | 2 | 80 | 45,882 | 74 / 115 |
| aa_demo, flat prose | 2 | 83 | 64,980 | 105 / 141 |
| aa_demo, TOON | 2 | 54 | 38,374 | 55 / 71 |

## Where the tokens went, pass by pass

One row per API request was summed back into these figures, so the column to read is the ramp: what the first request of a run paid to re-read its context, against what the last one paid. That growth, multiplied by the number of passes, is the whole cost difference between the arms — not the size of the document, which is paid for once.

| arm | runs | passes per run | tokens per pass | cache read: first → last pass | thinking share of output | sub-agent passes | off-transcript tokens per run |
|---|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | 2 | 88.5 | 70,375 | 16,603 → 121,873 | 46.8% | 142 | 817 |
| aa_demo | 2 | 45.5 | 122,507 | 35,860 → 185,323 | 81.8% | 0 | 13,597 |
| aa_demo, flat prose | 2 | 53.0 | 95,758 | 36,232 → 163,465 | 75.0% | 33 | 13,739 |
| aa_demo, TOON | 2 | 32.0 | 113,612 | 26,171 → 168,158 | 84.8% | 0 | 13,864 |

The last column is spend that belongs to no pass: the small model Claude Code calls off to the side, which `modelUsage` bills and no transcript entry records. It is reported rather than distributed, because attributing it to a request would be inventing the attribution.

3,123 output tokens across these runs — 0.6% of the total — are billed to requests whose last transcript record was written before the reply had finished streaming. They are counted above at the figure the transcript stopped at, and they are the only quantity here that is short.

## Which agent spent it

Every agent that ran, counted separately. A sub-agent is a second agent with its own empty context: it re-reads the repository from nothing, and its bill arrives under the same run. The share column is of that arm's total, so it says how much of the work the arm did not do itself.

| arm | agent | how many | passes | tool calls | tokens | share of arm |
|---|---|---:|---:|---:|---:|---:|
| claude + repo | main agent | 2 | 35 | 63 | 3,064,291 | 25% |
| claude + repo | Explore | 5 | 142 | 245 | 9,392,126 | 75% |
| aa_demo | main agent | 2 | 91 | 160 | 11,148,140 | 100% |
| aa_demo, flat prose | main agent | 2 | 73 | 99 | 8,329,929 | 82% |
| aa_demo, flat prose | Explore | 3 | 33 | 66 | 1,820,441 | 18% |
| aa_demo, TOON | main agent | 2 | 64 | 108 | 7,271,137 | 100% |

8 delegation(s) happened, each one a decision the agent made on its own — nothing in either prompt asks for it:

- **claude + repo**, window-surfaces rep 1 → `Explore`: Explore schedule execution window internals — 27 passes, 44 tool calls, 1,556,416 tokens
- **claude + repo**, window-surfaces rep 1 → `Explore`: Explore schedules SDK and public API — 14 passes, 29 tool calls, 553,701 tokens
- **claude + repo**, window-surfaces rep 1 → `Explore`: Explore run queued/elapsed time display logic — 55 passes, 77 tool calls, 3,848,381 tokens
- **claude + repo**, window-surfaces rep 1 → `Explore`: Explore schedule window CRUD and dashboard UI — 9 passes, 26 tool calls, 488,801 tokens
- **claude + repo**, window-surfaces rep 2 → `Explore`: Explore schedule execution window infrastructure — 37 passes, 69 tool calls, 2,944,827 tokens
- **aa_demo, flat prose**, window-surfaces rep 2 → `Explore`: Schema and SDK layer for schedule windows — 6 passes, 10 tool calls, 163,825 tokens
- **aa_demo, flat prose**, window-surfaces rep 2 → `Explore`: Webapp services and presenters for schedule windows — 11 passes, 21 tool calls, 503,006 tokens
- **aa_demo, flat prose**, window-surfaces rep 2 → `Explore`: Dashboard UI and run-duration display for schedules — 16 passes, 35 tool calls, 1,153,610 tokens

## What was in the context window

Read from the request bodies themselves, not inferred. Only the requests the agent made itself are counted — a sub-agent works from its own conversation, which holds neither the task nor the document. Every figure is per request and in tokens estimated at four bytes each, so they are comparable with each other rather than exact.

| arm | requests | system prompt | tool definitions | conversation | conversation: first → last | document's share of everything sent |
|---|---:|---:|---:|---:|---:|---:|
| claude + repo | 101 | 3,190 | 5,385 | 42,758 | 398 → 76,414 | — |
| aa_demo | 93 | 7,210 | 7,521 | 73,388 | 12,721 → 127,933 | 14% |
| aa_demo, flat prose | 75 | 7,174 | 7,482 | 67,852 | 13,360 → 114,116 | 15% |
| aa_demo, TOON | 71 | 7,164 | 7,470 | 68,169 | 13,008 → 118,468 | 15% |

The conversation column is the one that moves. It starts as the task — plus the document, for the arm that gets one — and grows with every tool result the agent reads back. The document is a fixed cost paid on every pass; the reading an agent does is a cost it chooses, pass after pass, and it is the larger of the two by the end of any run that searches.

## window-surfaces — trap

Execution windows already exist on the server: a schedule can carry a window, and the engine places each run somewhere inside that window instead of exactly on the nominal cron time. Nothing surfaces this to users yet, and it is now being surfaced.

A declarative schedule must be able to set its window through `schedules.task()`. An imperative schedule must be able to create, update, clear and inspect a window through the public API and the dashboard. A schedule's API response must keep its nominal cron time as `nextRun` and expose the assigned time separately. The dashboard must show a schedule's configured window alongside its upcoming assigned times. And wherever a run's queued or elapsed time is shown, it must be measured from the nominal cron time rather than from the moment the run was placed inside its window.

Name every file in the application, excluding tests, that must change. Name only files that already exist — new files this change would add are out of scope.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 42% | 83% | 42% | 201 | 7,668,705 | $5.40 | 709s |
| claude + repo | sonnet | 2 | 46% | 92% | 42% | 107 | 4,790,102 | $3.13 | 536s |
| aa_demo | sonnet | 1 | 42% | 91% | 38% | 72 | 4,323,712 | $2.95 | 531s |
| aa_demo | sonnet | 2 | 50% | 92% | 42% | 88 | 6,851,622 | $3.86 | 698s |
| aa_demo, flat prose | sonnet | 1 | 42% | 100% | 33% | 68 | 5,393,212 | $3.35 | 599s |
| aa_demo, flat prose | sonnet | 2 | 50% | 100% | 25% | 97 | 4,787,003 | $3.92 | 769s |
| aa_demo, TOON | sonnet | 1 | 46% | 92% | 42% | 51 | 4,370,815 | $3.39 | 758s |
| aa_demo, TOON | sonnet | 2 | 38% | 90% | 33% | 57 | 2,928,049 | $2.21 | 548s |

**Walked past by at least one run:**

- `apps/webapp/app/components/runs/v3/TaskRunsTable.tsx`
- `apps/webapp/app/presenters/v3/NextRunListPresenter.server.ts`
- `apps/webapp/app/presenters/v3/RunPresenter.server.ts`
- `apps/webapp/app/presenters/v3/SpanPresenter.server.ts`
- `apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.tasks.scheduled.$taskParam/route.tsx`
- `apps/webapp/app/runEngine/concerns/traceEvents.server.ts`
- `apps/webapp/app/runEngine/types.ts`
- `apps/webapp/app/services/runsRepository/clickhouseRunsRepository.server.ts`
- `apps/webapp/app/v3/scheduleWindow.server.ts`
- `apps/webapp/app/v3/schedules.ts`
- `apps/webapp/app/v3/services/checkSchedule.server.ts`
- `internal-packages/schedule-engine/src/engine/scheduleTiming.ts`
- `packages/core/src/v3/schemas/schemas.ts`
- `packages/trigger-sdk/src/v3/schedules/api.ts`
- `apps/webapp/app/presenters/v3/ScheduleListPresenter.server.ts`

## What these numbers do not cover

Recall and precision measure where a change belongs, not whether the change would work. They also say nothing about a claim made confidently and wrongly: a run can name every right file and still assert something the source contradicts. That failure is real — it happened on the first dry run, where the model carried a false note and the arm holding it repeated the note while the arm without it read the code and got it right. Every answer is stored in full alongside this report for that reason.

1 of 1 task(s) came from outside this project: **window-surfaces** — trigger.dev#4572, merged 2026-08-14 as 3e7964e7f; ground truth is that commit's own diff. Neither the question nor the answer is ours there, which is the only condition under which a good result is evidence about the model rather than about its author.

# Scheduled Tasks — benchmark, 2026-08-25

10 runs at commit `d98f64bb0`. 5 arms: **claude + repo** sees the repository alone; **aa_demo** sees the same repository, plus the Feature Model; **aa_demo, flat prose** sees the same repository, plus the same facts rendered as flat prose; **aa_demo, JSON** sees the same repository, plus the same facts as JSON; **aa_demo, TOON** sees the same repository, plus the same facts as TOON.

## Verdict

Fixed before the first run: a gap of 0.25 or more in mean recall on the trap tasks means the document earns its keep; a gap within 0.1 means it does not. The floor task is excluded — both arms should pass it. Every treatment arm is read against the same repository-only arm, by that same rule.

| model | arm | trap tasks | claude + repo recall | arm recall | gap | reading |
|---|---|---:|---:|---:|---:|---|
| sonnet | aa_demo | 1/1 | 44% | 48% | +4% | the document makes no difference |
| sonnet | aa_demo, flat prose | 1/1 | 44% | 50% | +6% | the document makes no difference |
| sonnet | aa_demo, JSON | 1/1 | 44% | 48% | +4% | the document makes no difference |
| sonnet | aa_demo, TOON | 1/1 | 44% | 46% | +2% | the document makes no difference |

**Structure against prose (sonnet):** 48% against 50%, -2% — the structure is not what helps — having the facts written down is. Both arms are handed the same facts, the same preamble and the same task; the flat rendering is refused if it drops one of them.

## Against the baseline

No baseline recorded. Once a result is worth holding on to, capture it with `node scripts/bench-report.mjs <project> --set-baseline`; later reports will show what moved against it.

## What each arm opened

Read from the transcripts the runs already produced. The last column is the one to watch: a file the model had already named and anchored that the arm opened anyway. Those reads are the model failing to be believed rather than failing to be complete, and shrinking the document does not touch them.

| arm | runs | tool calls per run | tokens returned per run | opened though already named |
|---|---:|---:|---:|---:|
| claude + repo | 2 | 66 | 58,193 | 66 / 98 |
| aa_demo, JSON | 2 | 107 | 83,448 | 105 / 176 |
| aa_demo | 2 | 60 | 48,744 | 56 / 85 |
| aa_demo, flat prose | 2 | 67 | 50,508 | 68 / 93 |
| aa_demo, TOON | 2 | 60 | 39,540 | 51 / 79 |

## Where the tokens went, pass by pass

One row per API request was summed back into these figures, so the column to read is the ramp: what the first request of a run paid to re-read its context, against what the last one paid. That growth, multiplied by the number of passes, is the whole cost difference between the arms — not the size of the document, which is paid for once.

| arm | runs | passes per run | tokens per pass | cache read: first → last pass | thinking share of output | sub-agent passes | off-transcript tokens per run |
|---|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | 2 | 54.0 | 110,841 | 20,113 → 175,436 | 79.6% | 0 | 819 |
| aa_demo, JSON | 2 | 59.5 | 89,210 | 37,903 → 160,947 | 63.6% | 62 | 17,943 |
| aa_demo | 2 | 40.0 | 117,023 | 20,113 → 180,541 | 83.3% | 0 | 13,599 |
| aa_demo, flat prose | 2 | 45.5 | 124,697 | 20,113 → 191,841 | 84.9% | 0 | 13,739 |
| aa_demo, TOON | 2 | 35.0 | 116,538 | 51,464 → 165,433 | 82.5% | 0 | 13,863 |

The last column is spend that belongs to no pass: the small model Claude Code calls off to the side, which `modelUsage` bills and no transcript entry records. It is reported rather than distributed, because attributing it to a request would be inventing the attribution.

1,621 output tokens across these runs — 0.3% of the total — are billed to requests whose last transcript record was written before the reply had finished streaming. They are counted above at the figure the transcript stopped at, and they are the only quantity here that is short.

## Which agent spent it

Every agent that ran, counted separately. A sub-agent is a second agent with its own empty context: it re-reads the repository from nothing, and its bill arrives under the same run. The share column is of that arm's total, so it says how much of the work the arm did not do itself.

| arm | agent | how many | passes | tool calls | tokens | share of arm |
|---|---|---:|---:|---:|---:|---:|
| claude + repo | main agent | 2 | 108 | 132 | 11,970,881 | 100% |
| aa_demo, JSON | main agent | 2 | 57 | 98 | 6,773,792 | 64% |
| aa_demo, JSON | Explore | 3 | 62 | 116 | 3,842,147 | 36% |
| aa_demo | main agent | 2 | 80 | 119 | 9,361,812 | 100% |
| aa_demo, flat prose | main agent | 2 | 91 | 133 | 11,347,405 | 100% |
| aa_demo, TOON | main agent | 2 | 70 | 120 | 8,157,637 | 100% |

3 delegation(s) happened. Neither the task nor the document asks for one, and the repository's own CLAUDE.md and AGENTS.md do not mention sub-agents; the operator's user-scope instructions, which Claude Code would otherwise load into every session, are excluded by bench-run.mjs. Runs made before 2026-08-25 were not, and carried an instruction to delegate:

- **aa_demo, JSON**, window-surfaces rep 2 → `Explore`: SDK/core schema window investigation — 12 passes, 30 tool calls, 503,521 tokens
- **aa_demo, JSON**, window-surfaces rep 2 → `Explore`: Dashboard UI window investigation — 11 passes, 25 tool calls, 792,709 tokens
- **aa_demo, JSON**, window-surfaces rep 2 → `Explore`: Run queued/elapsed time display investigation — 39 passes, 61 tool calls, 2,545,917 tokens

## What was in the context window

Read from the request bodies themselves, not inferred. Only the requests the agent made itself are counted — a sub-agent works from its own conversation, which holds neither the task nor the document. Every figure is per request and in tokens estimated at four bytes each, so they are comparable with each other rather than exact.

| arm | requests | system prompt | tool definitions | conversation | conversation: first → last | document's share of everything sent |
|---|---:|---:|---:|---:|---:|---:|
| claude + repo | 112 | 7,173 | 7,481 | 62,843 | 398 → 119,211 | — |
| aa_demo, JSON | 96 | 7,142 | 7,446 | 65,870 | 16,663 → 107,850 | 19% |
| aa_demo | 84 | 7,111 | 7,412 | 66,625 | 12,721 → 121,364 | 15% |
| aa_demo, flat prose | 95 | 7,140 | 7,444 | 73,605 | 17,424 → 131,552 | 14% |
| aa_demo, TOON | 72 | 7,167 | 7,473 | 67,840 | 13,008 → 110,535 | 15% |

The conversation column is the one that moves. It starts as the task — plus the document, for the arm that gets one — and grows with every tool result the agent reads back. The document is a fixed cost paid on every pass; the reading an agent does is a cost it chooses, pass after pass, and it is the larger of the two by the end of any run that searches.

## window-surfaces — trap

Execution windows already exist on the server: a schedule can carry a window, and the engine places each run somewhere inside that window instead of exactly on the nominal cron time. Nothing surfaces this to users yet, and it is now being surfaced.

A declarative schedule must be able to set its window through `schedules.task()`. An imperative schedule must be able to create, update, clear and inspect a window through the public API and the dashboard. A schedule's API response must keep its nominal cron time as `nextRun` and expose the assigned time separately. The dashboard must show a schedule's configured window alongside its upcoming assigned times. And wherever a run's queued or elapsed time is shown, it must be measured from the nominal cron time rather than from the moment the run was placed inside its window.

Name every file in the application, excluding tests, that must change. Name only files that already exist — new files this change would add are out of scope.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 46% | 100% | 38% | 64 | 6,547,535 | $3.72 | 690s |
| claude + repo | sonnet | 2 | 42% | 91% | 38% | 68 | 5,424,983 | $3.31 | 509s |
| aa_demo, JSON | sonnet | 1 | 50% | 92% | 42% | 65 | 4,471,548 | $2.93 | 520s |
| aa_demo, JSON | sonnet | 2 | 46% | 85% | 42% | 149 | 6,181,897 | $4.61 | 689s |
| aa_demo | sonnet | 1 | 46% | 92% | 42% | 58 | 4,748,491 | $3.19 | 580s |
| aa_demo | sonnet | 2 | 50% | 100% | 38% | 61 | 4,640,518 | $3.08 | 569s |
| aa_demo, flat prose | sonnet | 1 | 50% | 92% | 46% | 67 | 5,694,682 | $3.69 | 731s |
| aa_demo, flat prose | sonnet | 2 | 50% | 100% | 42% | 66 | 5,680,201 | $3.64 | 706s |
| aa_demo, TOON | sonnet | 1 | 46% | 92% | 25% | 60 | 4,417,286 | $2.58 | 518s |
| aa_demo, TOON | sonnet | 2 | 46% | 79% | 38% | 60 | 3,768,076 | $2.73 | 580s |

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

1 of 1 task(s) came from outside this project: **window-surfaces** — trigger.dev#4572, merged 2026-08-14 as 3e7964e7f; ground truth is that commit's own diff. Neither the question nor the answer is ours there, which is the only condition under which a good result is evidence about the model rather than about its author.

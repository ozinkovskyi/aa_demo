# Scheduled Tasks — benchmark, 2026-08-22

12 runs at commit `c668b72c3`. Two arms: **control** sees the repository alone, **model** sees the same repository plus the hand-built Feature Model.

## Verdict

Fixed before the first run: a gap of 0.25 or more in mean recall on the trap tasks means the model earns its keep; a gap within 0.1 means it does not. The floor task is excluded — both arms should pass it.

| model | trap tasks | control recall | model recall | gap | reading |
|---|---:|---:|---:|---:|---|
| sonnet | 3/3 | 73% | 87% | +13% | inconclusive — between the thresholds fixed beforehand |

## Against the baseline

The baseline of 2026-08-21 covers commit `c668b72c3`, tasks entitlement-on-update, instance-creation-sites, model document 42047078fb9a; this run covers commit `c668b72c3`, tasks entitlement-on-update, instance-creation-sites, schedule-removal-sites, model document 42047078fb9a. Recall and tokens mean different things on either side of that, so no delta is shown.

## What each arm opened

Read from the transcripts the runs already produced. The last column is the one to watch: a file the model had already named and anchored that the arm opened anyway. Those reads are the model failing to be believed rather than failing to be complete, and shrinking the document does not touch them.

| arm | runs | tool calls per run | tokens returned per run | opened though already named |
|---|---:|---:|---:|---:|
| control | 6 | 38 | 21,058 | 120 / 130 |
| model | 6 | 12 | 7,336 | 52 / 54 |

## Where the tokens went, pass by pass

One row per API request was summed back into these figures, so the column to read is the ramp: what the first request of a run paid to re-read its context, against what the last one paid. That growth, multiplied by the number of passes, is the whole cost difference between the arms — not the size of the document, which is paid for once.

| arm | runs | passes per run | tokens per pass | cache read: first → last pass | thinking share of output | sub-agent passes | off-transcript tokens per run |
|---|---:|---:|---:|---:|---:|---:|---:|
| control | 6 | 28.7 | 49,732 | 23,433 → 58,687 | 41.9% | 71 | 670 |
| model | 6 | 10.3 | 60,245 | 27,486 → 67,740 | 74.9% | 0 | 6,417 |

The last column is spend that belongs to no pass: the small model Claude Code calls off to the side, which `modelUsage` bills and no transcript entry records. It is reported rather than distributed, because attributing it to a request would be inventing the attribution.

821 output tokens across these runs — 0.5% of the total — are billed to requests whose last transcript record was written before the reply had finished streaming. They are counted above at the figure the transcript stopped at, and they are the only quantity here that is short.

## entitlement-on-update — trap

An organization that has reached its schedules limit should not be able to end up with one more active schedule than it had, by any route. Today the limit is only consulted on some of those routes. Name every file that must change so that it is consulted on all of them.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| control | sonnet | 1 | 60% | 100% | 60% | 61 | 2,331,703 | $1.66 | 172s |
| control | sonnet | 2 | 80% | 100% | 80% | 70 | 2,661,269 | $1.89 | 219s |
| model | sonnet | 1 | 60% | 100% | 60% | 19 | 892,916 | $1.02 | 195s |
| model | sonnet | 2 | 60% | 100% | 60% | 17 | 886,177 | $0.81 | 234s |

**Walked past by at least one run:**

- `apps/webapp/app/v3/services/upsertTaskSchedule.server.ts`
- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`

## instance-creation-sites — trap

A new required column is being added to the TaskScheduleInstance table, and every place that creates a row must populate it. Find every place in the application, excluding tests, where a TaskScheduleInstance row is created.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| control | sonnet | 1 | 50% | 100% | 50% | 5 | 267,595 | $0.29 | 22s |
| control | sonnet | 2 | 50% | 100% | 50% | 5 | 239,839 | $0.17 | 24s |
| model | sonnet | 1 | 100% | 100% | 100% | 6 | 360,137 | $0.39 | 48s |
| model | sonnet | 2 | 100% | 100% | 100% | 7 | 466,826 | $0.43 | 112s |

**Walked past by at least one run:**

- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`

## schedule-removal-sites — trap

An audit trail is being added: whenever a schedule stops applying to an environment, the system must record what caused it. Find every place in the application, excluding tests, where a schedule or one of its per-environment instances is removed from the database. Deactivating a schedule is out of scope — it still exists.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| control | sonnet | 1 | 100% | 100% | 100% | 18 | 965,519 | $0.74 | 86s |
| control | sonnet | 2 | 100% | 100% | 100% | 68 | 2,092,780 | $1.26 | 207s |
| model | sonnet | 1 | 100% | 100% | 100% | 10 | 385,431 | $0.43 | 59s |
| model | sonnet | 2 | 100% | 100% | 100% | 13 | 782,234 | $0.49 | 99s |

## What these numbers do not cover

Recall and precision measure where a change belongs, not whether the change would work. They also say nothing about a claim made confidently and wrongly: a run can name every right file and still assert something the source contradicts. That failure is real — it happened on the first dry run, where the model carried a false note and the arm holding it repeated the note while the arm without it read the code and got it right. Every answer is stored in full alongside this report for that reason.

The tasks and their ground truth were written by the same person who built the model. A good result here argues for repeating the measurement against real merged pull requests, where neither the task text nor the answer is ours.

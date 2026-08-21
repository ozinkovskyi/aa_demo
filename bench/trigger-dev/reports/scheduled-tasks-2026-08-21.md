# Scheduled Tasks — benchmark, 2026-08-21

8 runs at commit `c668b72c3`. Two arms: **control** sees the repository alone, **model** sees the same repository plus the hand-built Feature Model.

## Verdict

Fixed before the first run: a gap of 0.25 or more in mean recall on the trap tasks means the model earns its keep; a gap within 0.1 means it does not. The floor task is excluded — both arms should pass it.

| model | trap tasks | control recall | model recall | gap | reading |
|---|---:|---:|---:|---:|---|
| sonnet | 2/2 | 60% | 80% | +20% | inconclusive — between the thresholds fixed beforehand |

## Against the baseline

No baseline recorded. Once a result is worth holding on to, capture it with `node scripts/bench-report.mjs <project> --set-baseline`; later reports will show what moved against it.

## What each arm opened

Read from the transcripts the runs already produced. The last column is the one to watch: a file the model had already named, with a line range, that the arm opened anyway. Those reads are the model failing to be believed rather than failing to be complete, and shrinking the document does not touch them.

| arm | runs | tool calls per run | tokens returned per run | opened though already named |
|---|---:|---:|---:|---:|
| control | 4 | 15 | 8,264 | 35 / 35 |
| model | 4 | 9 | 7,219 | 38 / 38 |

## entitlement-on-update — trap

An organization that has reached its schedules limit should not be able to end up with one more active schedule than it had, by any route. Today the limit is only consulted on some of those routes. Name every file that must change so that it is consulted on all of them.

| arm | model | rep | recall | precision | symbols | turns | context | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| control | sonnet | 1 | 60% | 100% | 60% | 1 | 6,943 | $1.66 | 16s |
| control | sonnet | 2 | 80% | 100% | 80% | 1 | 6,104 | $1.89 | 12s |
| model | sonnet | 1 | 60% | 100% | 60% | 14 | 63,542 | $0.87 | 183s |
| model | sonnet | 2 | 60% | 100% | 60% | 12 | 28,808 | $0.52 | 143s |

**Walked past by at least one run:**

- `apps/webapp/app/v3/services/upsertTaskSchedule.server.ts`
- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`

## instance-creation-sites — trap

A new required column is being added to the TaskScheduleInstance table, and every place that creates a row must populate it. Find every place in the application, excluding tests, where a TaskScheduleInstance row is created.

| arm | model | rep | recall | precision | symbols | turns | context | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| control | sonnet | 1 | 50% | 100% | 50% | 6 | 32,674 | $0.29 | 22s |
| control | sonnet | 2 | 50% | 100% | 50% | 6 | 12,276 | $0.17 | 24s |
| model | sonnet | 1 | 100% | 100% | 100% | 9 | 37,866 | $0.36 | 36s |
| model | sonnet | 2 | 100% | 100% | 100% | 5 | 15,694 | $0.25 | 55s |

**Walked past by at least one run:**

- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`

## What these numbers do not cover

Recall and precision measure where a change belongs, not whether the change would work. They also say nothing about a claim made confidently and wrongly: a run can name every right file and still assert something the source contradicts. That failure is real — it happened on the first dry run, where the model carried a false note and the arm holding it repeated the note while the arm without it read the code and got it right. Every answer is stored in full alongside this report for that reason.

The tasks and their ground truth were written by the same person who built the model. A good result here argues for repeating the measurement against real merged pull requests, where neither the task text nor the answer is ours.

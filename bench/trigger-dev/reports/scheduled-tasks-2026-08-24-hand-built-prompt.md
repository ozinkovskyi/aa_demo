# Scheduled Tasks — benchmark, 2026-08-24

16 runs at commit `c668b72c3`. 2 arms: **claude + repo** sees the repository alone; **aa_demo** sees the same repository, plus the Feature Model.

## Verdict

Fixed before the first run: a gap of 0.25 or more in mean recall on the trap tasks means the document earns its keep; a gap within 0.1 means it does not. The floor task is excluded — both arms should pass it. Every treatment arm is read against the same repository-only arm, by that same rule.

| model | arm | trap tasks | claude + repo recall | arm recall | gap | reading |
|---|---|---:|---:|---:|---:|---|
| sonnet | aa_demo | 3/3 | 67% | 87% | +20% | inconclusive — between the thresholds fixed beforehand |

## Against the baseline

The baseline of 2026-08-21 covers commit `c668b72c3`, tasks entitlement-on-update, instance-creation-sites, model document 42047078fb9a; this run covers commit `c668b72c3`, tasks entitlement-on-update, instance-creation-sites, schedule-removal-sites, model document 42047078fb9a. Recall and tokens mean different things on either side of that, so no delta is shown.

## What each arm opened

Read from the transcripts the runs already produced. The last column is the one to watch: a file the model had already named and anchored that the arm opened anyway. Those reads are the model failing to be believed rather than failing to be complete, and shrinking the document does not touch them.

| arm | runs | tool calls per run | tokens returned per run | opened though already named |
|---|---:|---:|---:|---:|
| claude + repo | 8 | 23 | 22,299 | 89 / 97 |
| aa_demo | 8 | 11 | 5,165 | 43 / 43 |

## Where the tokens went, pass by pass

One row per API request was summed back into these figures, so the column to read is the ramp: what the first request of a run paid to re-read its context, against what the last one paid. That growth, multiplied by the number of passes, is the whole cost difference between the arms — not the size of the document, which is paid for once.

| arm | runs | passes per run | tokens per pass | cache read: first → last pass | thinking share of output | sub-agent passes | off-transcript tokens per run |
|---|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | 8 | 18.4 | 59,931 | 30,116 → 51,411 | 42.1% | 55 | 665 |
| aa_demo | 8 | 9.0 | 58,206 | 33,513 → 59,026 | 70.4% | 0 | 6,411 |

The last column is spend that belongs to no pass: the small model Claude Code calls off to the side, which `modelUsage` bills and no transcript entry records. It is reported rather than distributed, because attributing it to a request would be inventing the attribution.

1,588 output tokens across these runs — 1.1% of the total — are billed to requests whose last transcript record was written before the reply had finished streaming. They are counted above at the figure the transcript stopped at, and they are the only quantity here that is short.

## Which agent spent it

Every agent that ran, counted separately. A sub-agent is a second agent with its own empty context: it re-reads the repository from nothing, and its bill arrives under the same run. The share column is of that arm's total, so it says how much of the work the arm did not do itself.

| arm | agent | how many | passes | tool calls | tokens | share of arm |
|---|---|---:|---:|---:|---:|---:|
| claude + repo | main agent | 8 | 92 | 93 | 4,590,094 | 52% |
| claude + repo | Explore | 3 | 55 | 94 | 4,219,794 | 48% |
| aa_demo | main agent | 8 | 72 | 85 | 4,190,838 | 100% |

3 delegation(s) happened, each one a decision the agent made on its own — nothing in either prompt asks for it:

- **claude + repo**, declarative-delete rep 1 → `Explore`: Find schedule deletion rule — 8 passes, 13 tool calls, 195,067 tokens
- **claude + repo**, entitlement-on-update rep 1 → `Explore`: Find schedule limit enforcement paths — 23 passes, 44 tool calls, 2,158,867 tokens
- **claude + repo**, entitlement-on-update rep 2 → `Explore`: Find schedule limit enforcement points — 24 passes, 37 tool calls, 1,865,860 tokens

## What was in the context window

Read from the request bodies themselves, not inferred. Only the requests the agent made itself are counted — a sub-agent works from its own conversation, which holds neither the task nor the document. Every figure is per request and in tokens estimated at four bytes each, so they are comparable with each other rather than exact.

| arm | requests | system prompt | tool definitions | conversation | conversation: first → last | document's share of everything sent |
|---|---:|---:|---:|---:|---:|---:|
| claude + repo | 100 | 6,796 | 7,072 | 19,145 | 211 → 24,966 | — |
| aa_demo | 80 | 6,656 | 6,918 | 24,666 | 5,428 → 29,138 | 13% |

The conversation column is the one that moves. It starts as the task — plus the document, for the arm that gets one — and grows with every tool result the agent reads back. The document is a fixed cost paid on every pass; the reading an agent does is a cost it chooses, pass after pass, and it is the larger of the two by the end of any run that searches.

## declarative-delete — floor

Deleting a schedule from the dashboard fails for some schedules and succeeds for others. State the rule that decides which, and name the file that enforces it.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 100% | 100% | 100% | 21 | 589,974 | $0.45 | 70s |
| claude + repo | sonnet | 2 | 100% | 100% | 100% | 4 | 175,895 | $0.10 | 15s |
| aa_demo | sonnet | 1 | 100% | 100% | 100% | 3 | 186,253 | $0.11 | 15s |
| aa_demo | sonnet | 2 | 100% | 100% | 100% | 1 | 91,002 | $0.05 | 11s |

## entitlement-on-update — trap

An organization that has reached its schedules limit should not be able to end up with one more active schedule than it had, by any route. Today the limit is only consulted on some of those routes. Name every file that must change so that it is consulted on all of them.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 40% | 100% | 40% | 50 | 2,440,615 | $1.63 | 239s |
| claude + repo | sonnet | 2 | 60% | 100% | 60% | 60 | 3,164,490 | $2.14 | 255s |
| aa_demo | sonnet | 1 | 60% | 100% | 60% | 19 | 1,006,030 | $0.88 | 180s |
| aa_demo | sonnet | 2 | 60% | 100% | 60% | 28 | 1,208,636 | $0.80 | 177s |

**Walked past by at least one run:**

- `apps/webapp/app/v3/services/checkSchedule.server.ts`
- `apps/webapp/app/v3/services/upsertTaskSchedule.server.ts`
- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`

## instance-creation-sites — trap

A new required column is being added to the TaskScheduleInstance table, and every place that creates a row must populate it. Find every place in the application, excluding tests, where a TaskScheduleInstance row is created.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 50% | 100% | 50% | 2 | 115,664 | $0.19 | 11s |
| claude + repo | sonnet | 2 | 50% | 100% | 50% | 7 | 321,594 | $0.20 | 27s |
| aa_demo | sonnet | 1 | 100% | 100% | 100% | 8 | 474,126 | $0.41 | 43s |
| aa_demo | sonnet | 2 | 100% | 100% | 100% | 7 | 404,148 | $0.25 | 40s |

**Walked past by at least one run:**

- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`

## schedule-removal-sites — trap

An audit trail is being added: whenever a schedule stops applying to an environment, the system must record what caused it. Find every place in the application, excluding tests, where a schedule or one of its per-environment instances is removed from the database. Deactivating a schedule is out of scope — it still exists.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 100% | 100% | 100% | 23 | 1,263,248 | $0.71 | 87s |
| claude + repo | sonnet | 2 | 100% | 100% | 100% | 20 | 745,312 | $0.50 | 76s |
| aa_demo | sonnet | 1 | 100% | 100% | 100% | 7 | 259,942 | $0.36 | 52s |
| aa_demo | sonnet | 2 | 100% | 100% | 100% | 12 | 611,987 | $0.55 | 139s |

## What these numbers do not cover

Recall and precision measure where a change belongs, not whether the change would work. They also say nothing about a claim made confidently and wrongly: a run can name every right file and still assert something the source contradicts. That failure is real — it happened on the first dry run, where the model carried a false note and the arm holding it repeated the note while the arm without it read the code and got it right. Every answer is stored in full alongside this report for that reason.

The tasks and their ground truth were written by the same person who built the model. A good result here argues for repeating the measurement against real merged pull requests, where neither the task text nor the answer is ours.

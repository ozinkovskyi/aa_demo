# Scheduled Tasks — benchmark, 2026-08-24

24 runs at commit `c668b72c3`. 3 arms: **claude + repo** sees the repository alone; **aa_demo** sees the same repository, plus the Feature Model; **aa_demo, flat prose** sees the same repository, plus the same facts rendered as flat prose.

## Verdict

Fixed before the first run: a gap of 0.25 or more in mean recall on the trap tasks means the document earns its keep; a gap within 0.1 means it does not. The floor task is excluded — both arms should pass it. Every treatment arm is read against the same repository-only arm, by that same rule.

| model | arm | trap tasks | claude + repo recall | arm recall | gap | reading |
|---|---|---:|---:|---:|---:|---|
| sonnet | aa_demo | 3/3 | 67% | 87% | +20% | inconclusive — between the thresholds fixed beforehand |
| sonnet | aa_demo, flat prose | 3/3 | 67% | 90% | +23% | inconclusive — between the thresholds fixed beforehand |

**Structure against prose (sonnet):** 87% against 90%, -3% — the structure is not what helps — having the facts written down is. Both arms are handed the same facts, the same preamble and the same task; the flat rendering is refused if it drops one of them.

## Against the baseline

The baseline of 2026-08-21 covers commit `c668b72c3`, tasks entitlement-on-update, instance-creation-sites, model document 42047078fb9a; this run covers commit `c668b72c3`, tasks entitlement-on-update, instance-creation-sites, schedule-removal-sites, model document 649e98250cb8, c01965e15505. Recall and tokens mean different things on either side of that, so no delta is shown.

## What each arm opened

Read from the transcripts the runs already produced. The last column is the one to watch: a file the model had already named and anchored that the arm opened anyway. Those reads are the model failing to be believed rather than failing to be complete, and shrinking the document does not touch them.

| arm | runs | tool calls per run | tokens returned per run | opened though already named |
|---|---:|---:|---:|---:|
| claude + repo | 8 | 25 | 15,274 | 115 / 133 |
| aa_demo | 8 | 8 | 4,545 | 48 / 48 |
| aa_demo, flat prose | 8 | 11 | 6,122 | 52 / 52 |

## Where the tokens went, pass by pass

One row per API request was summed back into these figures, so the column to read is the ramp: what the first request of a run paid to re-read its context, against what the last one paid. That growth, multiplied by the number of passes, is the whole cost difference between the arms — not the size of the document, which is paid for once.

| arm | runs | passes per run | tokens per pass | cache read: first → last pass | thinking share of output | sub-agent passes | off-transcript tokens per run |
|---|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | 8 | 20.3 | 49,792 | 24,267 → 43,491 | 36.6% | 103 | 664 |
| aa_demo | 8 | 6.1 | 55,897 | 30,826 → 57,627 | 73.5% | 0 | 6,402 |
| aa_demo, flat prose | 8 | 8.0 | 61,287 | 30,974 → 60,985 | 71.3% | 0 | 6,372 |

The last column is spend that belongs to no pass: the small model Claude Code calls off to the side, which `modelUsage` bills and no transcript entry records. It is reported rather than distributed, because attributing it to a request would be inventing the attribution.

2,918 output tokens across these runs — 1.5% of the total — are billed to requests whose last transcript record was written before the reply had finished streaming. They are counted above at the figure the transcript stopped at, and they are the only quantity here that is short.

## Which agent spent it

Every agent that ran, counted separately. A sub-agent is a second agent with its own empty context: it re-reads the repository from nothing, and its bill arrives under the same run. The share column is of that arm's total, so it says how much of the work the arm did not do itself.

| arm | agent | how many | passes | tool calls | tokens | share of arm |
|---|---|---:|---:|---:|---:|---:|
| claude + repo | main agent | 8 | 59 | 58 | 2,413,169 | 30% |
| claude + repo | Explore | 4 | 103 | 138 | 5,653,178 | 70% |
| aa_demo | main agent | 8 | 49 | 61 | 2,738,949 | 100% |
| aa_demo, flat prose | main agent | 8 | 64 | 86 | 3,922,348 | 100% |

4 delegation(s) happened, each one a decision the agent made on its own — nothing in either prompt asks for it:

- **claude + repo**, declarative-delete rep 1 → `Explore`: Find schedule delete rule in webapp — 7 passes, 12 tool calls, 196,176 tokens
- **claude + repo**, entitlement-on-update rep 1 → `Explore`: Find schedule creation routes and limit checks — 34 passes, 33 tool calls, 1,856,576 tokens
- **claude + repo**, entitlement-on-update rep 2 → `Explore`: Find schedule limit enforcement paths — 40 passes, 59 tool calls, 2,587,687 tokens
- **claude + repo**, schedule-removal-sites rep 2 → `Explore`: Find schedule deletion code paths — 22 passes, 34 tool calls, 1,012,739 tokens

## What was in the context window

Read from the request bodies themselves, not inferred. Only the requests the agent made itself are counted — a sub-agent works from its own conversation, which holds neither the task nor the document. Every figure is per request and in tokens estimated at four bytes each, so they are comparable with each other rather than exact.

| arm | requests | system prompt | tool definitions | conversation | conversation: first → last | document's share of everything sent |
|---|---:|---:|---:|---:|---:|---:|
| claude + repo | 167 | 6,685 | 6,950 | 16,616 | 211 → 19,304 | — |
| aa_demo | 137 | 6,538 | 6,789 | 23,606 | 5,428 → 28,706 | 13% |
| aa_demo, flat prose | 72 | 6,578 | 6,833 | 26,151 | 5,736 → 31,632 | 13% |

The conversation column is the one that moves. It starts as the task — plus the document, for the arm that gets one — and grows with every tool result the agent reads back. The document is a fixed cost paid on every pass; the reading an agent does is a cost it chooses, pass after pass, and it is the larger of the two by the end of any run that searches.

## declarative-delete — floor

Deleting a schedule from the dashboard fails for some schedules and succeeds for others. State the rule that decides which, and name the file that enforces it.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 100% | 100% | 100% | 14 | 308,897 | $0.54 | 62s |
| claude + repo | sonnet | 2 | 100% | 100% | 100% | 4 | 177,663 | $0.11 | 17s |
| aa_demo | sonnet | 1 | 100% | 100% | 100% | 2 | 138,238 | $0.21 | 11s |
| aa_demo | sonnet | 2 | 100% | 100% | 100% | 2 | 139,366 | $0.10 | 16s |
| aa_demo, flat prose | sonnet | 1 | 100% | 100% | 100% | 1 | 97,222 | $0.21 | 14s |
| aa_demo, flat prose | sonnet | 2 | 100% | 100% | 100% | 1 | 96,844 | $0.08 | 12s |

## entitlement-on-update — trap

An organization that has reached its schedules limit should not be able to end up with one more active schedule than it had, by any route. Today the limit is only consulted on some of those routes. Name every file that must change so that it is consulted on all of them.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 60% | 100% | 60% | 46 | 2,404,316 | $1.53 | 299s |
| claude + repo | sonnet | 2 | 40% | 100% | 40% | 66 | 2,889,846 | $1.64 | 265s |
| aa_demo | sonnet | 1 | 60% | 100% | 60% | 13 | 735,317 | $0.85 | 236s |
| aa_demo | sonnet | 2 | 60% | 100% | 60% | 14 | 556,738 | $0.56 | 155s |
| aa_demo, flat prose | sonnet | 1 | 80% | 100% | 80% | 18 | 933,839 | $0.87 | 179s |
| aa_demo, flat prose | sonnet | 2 | 60% | 100% | 60% | 24 | 1,286,346 | $0.95 | 207s |

**Walked past by at least one run:**

- `apps/webapp/app/v3/services/upsertTaskSchedule.server.ts`
- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`
- `apps/webapp/app/v3/services/checkSchedule.server.ts`

## instance-creation-sites — trap

A new required column is being added to the TaskScheduleInstance table, and every place that creates a row must populate it. Find every place in the application, excluding tests, where a TaskScheduleInstance row is created.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 50% | 100% | 50% | 3 | 148,107 | $0.20 | 13s |
| claude + repo | sonnet | 2 | 50% | 100% | 50% | 4 | 191,188 | $0.14 | 17s |
| aa_demo | sonnet | 1 | 100% | 100% | 100% | 9 | 324,527 | $0.40 | 51s |
| aa_demo | sonnet | 2 | 100% | 100% | 100% | 5 | 302,282 | $0.24 | 44s |
| aa_demo, flat prose | sonnet | 1 | 100% | 100% | 100% | 5 | 307,510 | $0.38 | 61s |
| aa_demo, flat prose | sonnet | 2 | 100% | 100% | 100% | 7 | 327,409 | $0.30 | 60s |

**Walked past by at least one run:**

- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`

## schedule-removal-sites — trap

An audit trail is being added: whenever a schedule stops applying to an environment, the system must record what caused it. Find every place in the application, excluding tests, where a schedule or one of its per-environment instances is removed from the database. Deactivating a schedule is out of scope — it still exists.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 100% | 100% | 100% | 18 | 607,710 | $0.52 | 75s |
| claude + repo | sonnet | 2 | 100% | 100% | 100% | 41 | 1,346,852 | $0.94 | 167s |
| aa_demo | sonnet | 1 | 100% | 100% | 100% | 8 | 256,992 | $0.34 | 45s |
| aa_demo | sonnet | 2 | 100% | 100% | 100% | 8 | 336,706 | $0.30 | 62s |
| aa_demo, flat prose | sonnet | 1 | 100% | 100% | 100% | 15 | 391,588 | $0.46 | 68s |
| aa_demo, flat prose | sonnet | 2 | 100% | 100% | 100% | 15 | 532,565 | $0.43 | 92s |

## What these numbers do not cover

Recall and precision measure where a change belongs, not whether the change would work. They also say nothing about a claim made confidently and wrongly: a run can name every right file and still assert something the source contradicts. That failure is real — it happened on the first dry run, where the model carried a false note and the arm holding it repeated the note while the arm without it read the code and got it right. Every answer is stored in full alongside this report for that reason.

The tasks and their ground truth were written by the same person who built the model. A good result here argues for repeating the measurement against real merged pull requests, where neither the task text nor the answer is ours.

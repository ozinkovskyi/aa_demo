# Scheduled Tasks — benchmark, 2026-08-27

> **Protocol v0 — frozen, and not comparable with any current report.**
> Symbols are matched by substring, which the protocol since forbids, and the
> verdict below is a flat mean over runs rather than the task-weighted rule
> `bench/PROTOCOL.md` mandates. On the same sweep those two rules read 44% → 46%
> here and 43.8% → 45.8% under the current one: the measurement did not move,
> the rule did. Kept so evidence recorded under v0 stays renderable.

8 runs at commit `c668b72c3`. 1 arms: **claude + repo** sees the repository alone.

## Verdict

Fixed before the first run: a gap of 0.25 or more in mean recall on the trap tasks means the document earns its keep; a gap within 0.1 means it does not. The floor task is excluded — both arms should pass it. Every treatment arm is read against the same repository-only arm, by that same rule.

| model | arm | trap tasks | claude + repo recall | arm recall | gap | reading |
|---|---|---:|---:|---:|---:|---|

## Against the baseline

The baseline of 2026-08-21 covers commit `c668b72c3`, tasks entitlement-on-update, instance-creation-sites, model document 42047078fb9a; this run covers commit `c668b72c3`, tasks entitlement-on-update, instance-creation-sites, schedule-removal-sites, model document none recorded. Recall and tokens mean different things on either side of that, so no delta is shown.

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
| claude + repo | 167 | 6 685 | 6 950 | 16 616 | 211 → 19 304 | — |

The conversation column is the one that moves. It starts as the task — plus the document, for the arm that gets one — and grows with every tool result the agent reads back. The document is a fixed cost paid on every pass; the reading an agent does is a cost it chooses, pass after pass, and it is the larger of the two by the end of any run that searches.

## declarative-delete — floor

Deleting a schedule from the dashboard fails for some schedules and succeeds for others. State the rule that decides which, and name the file that enforces it.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 100% | 100% | 100% | 14 | 308 897 | $0.54 | 62s |
| claude + repo | sonnet | 2 | 100% | 100% | 100% | 4 | 177 663 | $0.11 | 17s |

## entitlement-on-update — trap

An organization that has reached its schedules limit should not be able to end up with one more active schedule than it had, by any route. Today the limit is only consulted on some of those routes. Name every file that must change so that it is consulted on all of them.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 60% | 100% | 60% | 46 | 2 404 316 | $1.53 | 299s |
| claude + repo | sonnet | 2 | 40% | 100% | 40% | 66 | 2 889 846 | $1.64 | 265s |

**Walked past by at least one run:**

- `apps/webapp/app/v3/services/upsertTaskSchedule.server.ts`
- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`
- `apps/webapp/app/v3/services/checkSchedule.server.ts`

## instance-creation-sites — trap

A new required column is being added to the TaskScheduleInstance table, and every place that creates a row must populate it. Find every place in the application, excluding tests, where a TaskScheduleInstance row is created.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 50% | 100% | 50% | 3 | 148 107 | $0.20 | 13s |
| claude + repo | sonnet | 2 | 50% | 100% | 50% | 4 | 191 188 | $0.14 | 17s |

**Walked past by at least one run:**

- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`

## schedule-removal-sites — trap

An audit trail is being added: whenever a schedule stops applying to an environment, the system must record what caused it. Find every place in the application, excluding tests, where a schedule or one of its per-environment instances is removed from the database. Deactivating a schedule is out of scope — it still exists.

| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| claude + repo | sonnet | 1 | 100% | 100% | 100% | 18 | 607 710 | $0.52 | 75s |
| claude + repo | sonnet | 2 | 100% | 100% | 100% | 41 | 1 346 852 | $0.94 | 167s |

## What these numbers do not cover

Recall and precision measure where a change belongs, not whether the change would work. They also say nothing about a claim made confidently and wrongly: a run can name every right file and still assert something the source contradicts. That failure is real — it happened on the first dry run, where the model carried a false note and the arm holding it repeated the note while the arm without it read the code and got it right. Every answer is stored in full alongside this report for that reason.

The tasks and their ground truth were written by the same person who built the model. A good result here argues for repeating the measurement against real merged pull requests, where neither the task text nor the answer is ours.

# Scheduled Tasks

Lets a project run a task on a cron schedule. A schedule is created through the dashboard, the public API or the SDK, validated and checked against the organisation's schedules entitlement, then persisted as one instance per environment. From then on the schedule engine repeatedly registers the next occurrence, waits for it, and triggers a run — re-registering the following occurrence each time.

`trigger.dev` at `d98f64bb0` — re-checked when this was written: 137 references resolve, 122 anchors occur in the file named, 7 completeness claim(s) re-derived. Each element is located by a string to search for rather than a line number, so it stays findable as the code moves. Two things do not: the file lists stated as complete, and the fact that every file named still exists. If `git rev-parse --short HEAD` differs from above, treat those two as unchecked and the rest as still worth using.

## Entry points

Where execution begins, whether or not a person starts it.

- **POST /api/v1/schedules** — `apps/webapp/app/routes/api.v1.schedules.ts` — search `CreateScheduleOptions.safeParse`
- **GET / PUT / DELETE /api/v1/schedules/:scheduleId** — `apps/webapp/app/routes/api.v1.schedules.$scheduleId.ts` — search `UpdateScheduleOptions.safeParse`
- **New/edit schedule form action** — `apps/webapp/app/routes/resources.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.new/route.tsx` — search `const createSchedule = new UpsertTaskScheduleService();`
- **schedules.task** — `packages/trigger-sdk/src/v3/schedules/index.ts` — search `resourceCatalog.updateTaskMetadata`
- **syncDeclarativeSchedules** — `apps/webapp/app/v3/services/createBackgroundWorker.server.ts` — search `export async function syncDeclarativeSchedules`
- **ScheduleEngine.#handleTriggerScheduledTaskJob** — `internal-packages/schedule-engine/src/engine/index.ts` — search `#handleTriggerScheduledTaskJob`
- **POST /admin/api/v1/environments/:environmentId/schedules/recover** — `apps/webapp/app/routes/admin.api.v1.environments.$environmentId.schedules.recover.ts` — search `recoverSchedulesInEnvironment`

## Shared across flows

The connective tissue, where a change reaches further than the process being worked on. Each one is located below, under "What a search will not give you".

| shared by | element | flows |
|---:|---|---|
| 6 flows | TaskSchedule | create-schedule, sync-declarative-schedules, fire-scheduled-run, manage-schedule, read-schedules, recover-schedules |
| 5 flows | TaskScheduleInstance | create-schedule, sync-declarative-schedules, register-next-occurrence, fire-scheduled-run, recover-schedules |
| 5 flows | ScheduleEngine.registerNextTaskScheduleInstance | create-schedule, sync-declarative-schedules, register-next-occurrence, fire-scheduled-run, recover-schedules |
| 3 flows | GET / PUT / DELETE /api/v1/schedules/:scheduleId | create-schedule, manage-schedule, read-schedules |
| 3 flows | CheckScheduleService.getUsedSchedulesCount | create-schedule, manage-schedule, read-schedules |
| 3 flows | normalizeScheduleWindow / formatScheduleWindow | create-schedule, sync-declarative-schedules, read-schedules |
| 3 flows | scheduled-task-instance:<instanceId> | register-next-occurrence, fire-scheduled-run, recover-schedules |
| 2 flows | getScheduleEnvVisibility | create-schedule, manage-schedule |
| 2 flows | New/edit schedule form action | create-schedule, read-schedules |
| 2 flows | CheckScheduleService.call | create-schedule, sync-declarative-schedules |
| 2 flows | getLimit(orgId, "schedules", …) | create-schedule, read-schedules |
| 2 flows | TaskSchedule.windowDurationSeconds / windowPercentage | create-schedule, register-next-occurrence |
| 2 flows | calculateNextScheduledTimestampFromNow / nextScheduledTimestamps | create-schedule, read-schedules |
| 2 flows | ScheduleObject | create-schedule, read-schedules |
| 2 flows | calculateNextSchedulableOccurrence | register-next-occurrence, fire-scheduled-run |
| 2 flows | previousScheduledTimestamp | register-next-occurrence, read-schedules |
| 2 flows | skipReason = "schedule_inactive" | fire-scheduled-run, manage-schedule |
| 2 flows | TaskRun.scheduleId / TaskRun.scheduleInstanceId | fire-scheduled-run, read-schedules |
| 2 flows | Schedule detail route action | manage-schedule, read-schedules |
| 2 flows | ViewSchedulePresenter.call | manage-schedule, read-schedules |

## Flows

**Creating or editing an imperative schedule** `create-schedule` — A POST or PUT to /api/v1/schedules (directly or through schedules.create()/update()), or the dashboard's new/edit schedule form
Leaves behind: TaskSchedule row created or updated; One TaskScheduleInstance per selected environment, and instances for de-selected environments deleted; A delayed Redis job registered for each affected instance's next occurrence; ScheduleObject returned, carrying a nominal nextRun that ignores any configured window.

**Syncing declarative schedules on deploy** `sync-declarative-schedules` — A deploy or dev index indexes tasks — createBackgroundWorker, createDeploymentBackgroundWorkerV4 or a deployment rollback all call syncDeclarativeSchedules
Leaves behind: DECLARATIVE schedules in this environment match the deployed task manifest exactly; Unchanged schedules keep their pending occurrence; changed ones are re-registered; Schedules dropped from the source are deleted, or detached from this environment only.

**Registering the next occurrence** `register-next-occurrence` — Any caller: a schedule created or edited, a deploy sync, an occurrence that has just fired or been skipped, or recovery finding no job
Leaves behind: Exactly one delayed Redis job for this instance, keyed scheduled-task-instance:<id>; The instance's schedulePhase persisted the first time spreading applies to it; The job's payload carrying the nominal time, the effective time and the previous fire time.

**The clock reaching an occurrence and a run being triggered** `fire-scheduled-run` — The instance's delayed Redis job becomes available and the schedule-engine worker dequeues it
Leaves behind: A TaskRun created and stamped with scheduleId and scheduleInstanceId, or a recorded skip; The following occurrence registered — unless the organisation, project or environment has gone away, in which case the chain ends here; Execution and skip metrics recorded per environment type and schedule type.

**Enabling, disabling and deleting a schedule** `manage-schedule` — The dashboard schedule sheet, or a POST to /activate or /deactivate, or a DELETE on the schedule
Leaves behind: TaskSchedule.active flipped, or the row deleted; No Redis job cancelled — the pending occurrence still fires and is skipped at trigger time, which is the only coupling between this flow and the firing flow; A deactivated or deleted schedule stops consuming the project's schedules quota.

**Listing and viewing schedules** `read-schedules` — The scheduled-task dashboard page, the schedule sheet, or a GET on /api/v1/schedules or /api/v1/schedules/:scheduleId
Leaves behind: Schedules listed for one environment, with next-run computed from cron and last-run approximated from cron rather than from run history; The project's schedules quota and add-on state, read from the same count the create-time limit uses.

**Recovering schedules whose Redis job was lost** `recover-schedules` — An operator POSTs to /admin/api/v1/environments/:environmentId/schedules/recover
Leaves behind: Every instance in the environment has a registered occurrence again; A report of which instances were recovered and which already had a job; Instances that already had a job are left exactly as they were, so the endpoint is safe to run repeatedly.

## Must not be broken

- **The schedules entitlement must be checked before any TaskSchedule or TaskScheduleInstance row is written.**
  The count is derived from instance rows, so a check performed after the write would count the row it is meant to authorise and the limit would always be off by one in the customer's favour.
  *Source: human:vozinkovskyi*
- **At any moment there must be at most one registered Redis job per TaskScheduleInstance, and its id must remain `scheduled-task-instance:<instanceId>`.**
  Idempotency across the whole feature rests on enqueue-by-stable-id overwriting rather than duplicating. Two jobs for one instance means two runs per occurrence, and recovery's 'does a job exist' test would stop meaning anything.
  *Source: human:vozinkovskyi*
- **Every path that consumes an occurrence must register the following one, except where the schedule's owner has genuinely gone away.**
  There is no external ticker. The chain is self-propagating, so a path that consumes a job without enqueuing the next one silently stops the schedule forever, with no error and nothing in the database to show it.
  *Source: human:vozinkovskyi*
- **A DECLARATIVE schedule must only ever be written by the deploy sync; no API, dashboard or SDK path may change its cron, timezone, window or existence.**
  Its definition lives in the user's task source. Any other edit is undone by the next deploy, which is worse than refusing it — the change appears to succeed and then reverts.
  *Source: human:vozinkovskyi*
- **An environment-scoped API key must not read or mutate a schedule that has no instance in that key's environment.**
  Schedules are project-scoped rows, so a project-wide lookup would let a preview-branch key disable production's schedule. Visibility is the only thing standing between the two.
  *Source: human:vozinkovskyi*
- **A schedule instance's phase must stay constant for a given (environmentId, deduplicationKey) pair for as long as the schedule exists.**
  The phase is both the spread offset and the rollout sampling key. If it moved, raising the rollout fraction could remove a schedule from the rollout, and a schedule's firing time would drift every time the cached column was lost.
  *Source: human:vozinkovskyi*
- **A spread occurrence's effective time must never reach or pass the next nominal occurrence.**
  Occurrences are chained from the nominal tick. If an effective time crossed the following tick, two occurrences would be eligible at once and the schedule's cadence would collapse.
  *Source: human:vozinkovskyi*
- **Cron expressions with a seconds field must be rejected at every entry point, not just at the ones that happen to call CronPattern today.**
  The whole engine — job polling, distribution window, visibility timeout — is sized for minute-granularity work. A six-field expression would be accepted by cron-parser and then be fired late and unpredictably.
  *Source: human:vozinkovskyi*
- **payload.timestamp handed to a scheduled run must be the nominal cron tick, and payload.lastTimestamp must be absent rather than approximated for a schedule's first run.**
  Users key idempotency and windowing off these values. Spreading and dequeue latency must stay invisible to them, and a fabricated 'previous fire' would silently break the documented first-run test.
  *Source: human:vozinkovskyi*
- **Fields may only be added to the schedule worker job payload as optional, and removals must wait until every in-flight job has drained.**
  Jobs sit in Redis across deploys, sometimes for hours. A required field added today rejects every job enqueued yesterday, and each rejected job is a schedule that stops.
  *Source: human:vozinkovskyi*
- **Any figure describing how long a scheduled run waited must say which of its three times it measured from: createdAt (the nominal cron tick), queueTimestamp (the effective time after the window offset), or queuedAt (the wall clock at trigger).**
  One spread scheduled run reports all three at once and each is correct for its own definition — the run page measures from the nominal tick and so counts the window as queue time, the engine's queue_wait_ms measures from the effective time and correctly excludes it, and Insights measures from queuedAt. The numbers disagree by the size of the window, up to thirty minutes, and only dashboardAgentWatchRunChecks states its basis. A change that surfaces execution windows has to pick a basis per surface rather than assume one.
  *Source: derived:source-trace at d98f64bb0*

## Tests

| Test | Covers |
|---|---|
| `internal-packages/schedule-engine/test/scheduleEngine.test.ts` | ScheduleEngine.registerNextTaskScheduleInstance, ScheduleEngine.enqueueScheduledTask, ScheduleEngine.triggerScheduledTask, scheduled-task-instance:<instanceId>, calculateDistributedExecutionTime |
| `internal-packages/schedule-engine/test/scheduleEngine2.test.ts` | ScheduleEngine.triggerScheduledTask, skipReason = "schedule_inactive", skipReason = "dev_disconnected", ScheduleEngine.#isCronSpreadActive, taskScheduleInstance.updateMany (schedulePhase) |
| `internal-packages/schedule-engine/test/scheduleRecovery.test.ts` | ScheduleEngine.recoverSchedulesInEnvironment, cronPrev.getTime() > instance.createdAt.getTime(), previousScheduledTimestamp, preserveExistingJob: !timingChanged |
| `internal-packages/schedule-engine/src/engine/scheduleCalculation.test.ts` | calculateNextSchedulableOccurrence, skippedExpiredOccurrences |
| `internal-packages/schedule-engine/src/engine/scheduleTiming.test.ts` | calculateEffectiveScheduleTime, calculateSchedulePhase, parseScheduleWindow, windowWasCappedToInterval |
| `internal-packages/schedule-engine/src/engine/workerCatalog.test.ts` | scheduleWorkerCatalog |
| `apps/webapp/test/checkSchedule.test.ts` | CheckScheduleService.call, Environment … does not belong to this project |
| `apps/webapp/test/syncDeclarativeSchedules.test.ts` | syncDeclarativeSchedules, preserveExistingJob: !timingChanged, canDeleteSchedule, taskSchedule.deleteMany / taskScheduleInstance.deleteMany |
| `apps/webapp/test/deleteTaskSchedule.test.ts` | DeleteTaskScheduleService.call |
| `apps/webapp/test/setActiveOnTaskSchedule.test.ts` | SetActiveOnTaskScheduleService.call |
| `apps/webapp/test/schedulesPutEnvScoping.test.ts` | getScheduleEnvVisibility, GET / PUT / DELETE /api/v1/schedules/:scheduleId |
| `apps/webapp/test/schedules-api.e2e.full.test.ts` | POST /api/v1/schedules, GET / PUT / DELETE /api/v1/schedules/:scheduleId, normalizeScheduleWindow / formatScheduleWindow, validateScheduleWindowSyntax |
| `apps/webapp/test/scheduleWindow.test.ts` | normalizeScheduleWindow / formatScheduleWindow, TaskSchedule.windowDurationSeconds / windowPercentage |
| `apps/webapp/test/calculateNextSchedule.test.ts` | calculateNextScheduledTimestampFromNow / nextScheduledTimestamps |
| `internal-packages/run-store/src/scheduleSeam.test.ts` | TaskRun.scheduleId / TaskRun.scheduleInstanceId |

## Lists that are complete

Each list below was re-derived from the repository when this document was written, by running the command beside it and comparing. Searching for anything outside one of these lists will not find it — that is what the check establishes, and it is the reason not to go looking.

**All files that read or write a TaskScheduleInstance** — application source under apps/webapp/app and internal-packages/*/src, excluding tests.

- `apps/webapp/app/presenters/v3/ScheduleListPresenter.server.ts`
- `apps/webapp/app/v3/services/checkSchedule.server.ts`
- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`
- `apps/webapp/app/v3/services/upsertTaskSchedule.server.ts`
- `internal-packages/schedule-engine/src/engine/index.ts`

Re-derive with: `git grep -l -E "TaskScheduleInstance|taskScheduleInstance" -- 'apps/webapp/app/**/*.ts' 'apps/webapp/app/**/*.tsx' 'internal-packages/**/src/**/*.ts' ':!*.test.ts'`

**All files that register a schedule's next occurrence with the engine** — apps and internal-packages, excluding tests and documentation.

- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`
- `apps/webapp/app/v3/services/upsertTaskSchedule.server.ts`
- `internal-packages/schedule-engine/src/engine/index.ts`

Re-derive with: `git grep -l "registerNextTaskScheduleInstance" -- 'apps/**' 'internal-packages/**' ':!*.test.ts' ':!*.md'`

**All places an imperative schedule can be created or edited** — apps/webapp/app, including the service itself.

- `apps/webapp/app/routes/api.v1.schedules.$scheduleId.ts`
- `apps/webapp/app/routes/api.v1.schedules.ts`
- `apps/webapp/app/routes/resources.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.new/route.tsx`
- `apps/webapp/app/v3/services/upsertTaskSchedule.server.ts`

Re-derive with: `git grep -l "UpsertTaskScheduleService" -- 'apps/webapp/app'`

**All files that use the schedule validation service or its quota count** — apps/webapp/app, including the service itself.

- `apps/webapp/app/presenters/v3/LimitsPresenter.server.ts`
- `apps/webapp/app/presenters/v3/ScheduleListPresenter.server.ts`
- `apps/webapp/app/v3/services/checkSchedule.server.ts`
- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`
- `apps/webapp/app/v3/services/upsertTaskSchedule.server.ts`

Re-derive with: `git grep -l "CheckScheduleService" -- 'apps/webapp/app'`

**All webapp files that import the schedule engine package** — TypeScript under apps and internal-packages; excludes package.json manifests and the engine's own README.

- `apps/webapp/app/v3/scheduleEngine.server.ts`
- `apps/webapp/app/v3/scheduleWindow.server.ts`

Re-derive with: `git grep -l "@internal/schedule-engine" -- 'apps/**/*.ts' 'internal-packages/**/*.ts'`

**All places that turn a run's scheduleId back into a schedule** — apps/webapp/app; the three copies are identical enough that a change to one is a change to all.

- `apps/webapp/app/presenters/v3/ApiRetrieveRunPresenter.server.ts`
- `apps/webapp/app/presenters/v3/SpanPresenter.server.ts`
- `apps/webapp/app/routes/resources.runs.$runParam.ts`

Re-derive with: `git grep -l "resolveSchedule(" -- 'apps/webapp/app'`

**All everything that declares, writes or queries the replicated schedule_id column** — webapp application source and the clickhouse package, excluding tests.

- `apps/webapp/app/services/runsReplicationService.server.ts`
- `apps/webapp/app/services/runsRepository/clickhouseRunsRepository.server.ts`
- `internal-packages/clickhouse/schema/003_create_task_runs_v1.sql`
- `internal-packages/clickhouse/schema/004_create_task_runs_v2.sql`
- `internal-packages/clickhouse/src/taskRuns.ts`

Re-derive with: `git grep -l "schedule_id" -- 'apps/webapp/app' 'internal-packages/clickhouse' ':!*.test.ts'`

## What a search will not give you

`git grep -il -E 'schedule|cron'` returns 259 files in this repository, and 51 of the 60 this model declares were among them. So a file that search already finds, and that carries nothing beyond being found, is left out here rather than repeated. What remains is what the search misses, what the code does not say, and what a checked list contains.

**components**

`apps/webapp/app/routes/`

- POST /api/v1/schedules — `api.v1.schedules.ts` — search `CreateScheduleOptions.safeParse`
  Hard-codes `environments` to the API key's own environment, so a key can never create a schedule that runs somewhere else. Only the dashboard form can pick several environments at once.
- GET /api/v1/schedules — `api.v1.schedules.ts` — search `SearchParamsSchema.safeParse`
  perPage is silently clamped to 100 rather than rejected.
- GET / PUT / DELETE /api/v1/schedules/:scheduleId — `api.v1.schedules.$scheduleId.ts` — search `UpdateScheduleOptions.safeParse`
  PUT is an upsert: a schedule hidden from the caller's environment is refused with 404, a genuinely missing one falls through to the create path of the same service. DELETE removes the row with Prisma directly and therefore never reaches the declarative-schedule guard that the dashboard delete goes through.
- POST /api/v1/schedules/:scheduleId/activate — `api.v1.schedules.$scheduleId.activate.ts` — search `Failed to activate schedule`
  Flips TaskSchedule.active only. The per-environment TaskScheduleInstance.active flag has no API surface at all and is only ever the default.
- POST /api/v1/schedules/:scheduleId/deactivate — `api.v1.schedules.$scheduleId.deactivate.ts` — search `Failed to deactivate schedule`
  Deactivating does not cancel the Redis job that is already waiting; the occurrence still fires and is skipped at trigger time.
- POST /admin/api/v1/environments/:environmentId/schedules/recover — `admin.api.v1.environments.$environmentId.schedules.recover.ts` — search `recoverSchedulesInEnvironment`
  Admin-only repair hatch for schedules whose Redis job was lost. Nothing runs it automatically.
- AI-generated CRON resource route — `resources.orgs.$organizationSlug.projects.$projectParam.schedules.new.natural-language.tsx` — search `AIGeneratedCronField`
  Project-scoped rather than environment-scoped, unlike every other schedule route. It only fills the form's cron field — nothing here writes a schedule.
- resources.runs.$runParam resolveSchedule — `resources.runs.$runParam.ts` — search `async function resolveSchedule(scheduleId?: string)`
  The third copy, for the standalone run resource route. It and SpanPresenter's copy select exactly the same four fields, so any change to what a run reveals about its schedule has to be made in both plus ApiRetrieveRunPresenter's richer one.
- POST /api/v1/bulk-actions — filter.schedule — `api.v1.bulk-actions.ts` — search `if (filter.schedule) filters.scheduleId = filter.schedule;`
  The only write-shaped use of the link: a replay or cancel can target every run one schedule produced. It reuses RunsRepository, so it inherits both the sched_ resolution and the forced rootOnly:false.
- Debug route — the only place queueTimestamp is read for display — `resources.taskruns.$runParam.debug.ts` — search `        queueTimestamp: true,`
  The sole read path in the webapp that selects `queueTimestamp` for a human. No presenter, no run list and no public API returns it — `ApiRetrieveRunPresenter` exposes `createdAt` and `delayedUntil` only, and `RetrieveRunResponse` has no effective-time field at all. A run's effective time is visible in one authenticated debug resource and nowhere else.

`apps/webapp/app/v3/services/`

- UpsertTaskScheduleService.call — `upsertTaskSchedule.server.ts` — search `export class UpsertTaskScheduleService`
  The single write path for imperative schedules — dashboard, API and SDK all land here. Identity is the friendlyId when supplied, otherwise the deduplication key, which is generated with nanoid when the caller gives none.
- UpsertTaskScheduleService.#createNewSchedule — `upsertTaskSchedule.server.ts` — search `#createNewSchedule`
  Creates one instance per selected environment and registers each with the engine one at a time; a failure part-way leaves earlier instances registered.
- UpsertTaskScheduleService.#updateExistingSchedule — `upsertTaskSchedule.server.ts` — search `#updateExistingSchedule`
  Instances for de-selected environments are deleted outright. Existing instances are only re-registered when cron, timezone or window actually changed; renaming the external id alone leaves the pending occurrence untouched.
- CheckScheduleService.call — `checkSchedule.server.ts` — search `export class CheckScheduleService`
  The whole validation gate, shared by the imperative upsert and the declarative deploy sync. Throws ServiceValidationError, which the API routes turn into 422.
- resolveProjectScopedEnvironments — `resolveProjectScopedEnvironments.ts` — search `export function resolveProjectScopedEnvironments`
  Neither its name nor its contents mention schedules, but it is the only thing stopping a request from binding a schedule to another project's environment. Returns a discriminated result instead of throwing precisely so it stays dependency-free and testable; CheckScheduleService is its only production caller.
- CheckScheduleService.getUsedSchedulesCount — `checkSchedule.server.ts` — search `static async getUsedSchedulesCount`
  Counts instances, not schedules: one schedule bound to three environments costs three. DEVELOPMENT environments, archived branches and inactive rows are excluded, so deactivating a schedule frees quota.
- DeleteTaskScheduleService.call — `deleteTaskSchedule.server.ts` — search `export class DeleteTaskScheduleService`
  Dashboard-only path; it takes a userId and checks organisation membership, which is why the API route cannot reuse it.
- SetActiveOnTaskScheduleService.call — `setActiveOnTaskSchedule.server.ts` — search `export class SetActiveOnTaskScheduleService`
  Dashboard counterpart of the activate/deactivate endpoints; unlike them it refuses to touch a declarative schedule.
- syncDeclarativeSchedules — `createBackgroundWorker.server.ts` — search `export async function syncDeclarativeSchedules`
  Reconciles DECLARATIVE schedules against the task manifest of a deploy. It is the only writer and the only deleter of declarative schedules, and it runs from three call sites: createBackgroundWorker, createDeploymentBackgroundWorkerV4 and changeCurrentDeployment — so a rollback re-runs the sync too.
- TestTaskService — SCHEDULED branch — `testTask.server.ts` — search `case "SCHEDULED": {`
  Synthesises a ScheduledTaskPayload with a hard-coded `sched_1234` and an empty `upcoming` so a scheduled task can be run from the dashboard. It passes customIcon "scheduled" but triggerSource "dashboard" and no scheduleId, so the run looks scheduled and carries no schedule link — it will never appear in that schedule's run history. apps/webapp/app/v3/services/taskRunTemplate.server.ts holds an independent copy of the same payload for saved templates.

`internal-packages/schedule-engine/src/engine/`

- ScheduleEngine.registerNextTaskScheduleInstance — `index.ts` — search `async registerNextTaskScheduleInstance(params: RegisterScheduleInstanceParams)`
  The heart of the feature: loads the instance, picks the next occurrence and enqueues one delayed Redis job for it. Everything else in the feature is either a caller of this or a consequence of it.
- ScheduleEngine.enqueueScheduledTask — `index.ts` — search `private async enqueueScheduledTask`
  Uses a stable job id per instance, so re-registering overwrites rather than duplicates. `preserveExistingJob` switches to enqueueOnce, which is how an unchanged declarative schedule survives a redeploy without its pending occurrence being rewritten.
- ScheduleEngine.triggerScheduledTask — `index.ts` — search `async triggerScheduledTask(params: TriggerScheduleParams)`
  Decides whether this occurrence fires, builds the payload, delegates the actual run to the host callback, and then re-registers the following occurrence whether or not it fired.
- ScheduleEngine.#handleTriggerScheduledTaskJob — `index.ts` — search `#handleTriggerScheduledTaskJob`
  Where the clock enters the system. It always passes finalAttempt: false, so the retry-exhaustion branch in triggerScheduledTask is currently unreachable in production.
- ScheduleEngine.recoverSchedulesInEnvironment — `index.ts` — search `public recoverSchedulesInEnvironment`
  Walks every instance in one environment and re-registers those with no Redis job. Skipping is decided by asking the worker for the job, not by any database column.
- calculateNextSchedulableOccurrence — `scheduleCalculation.ts` — search `export function calculateNextSchedulableOccurrence`
  Chains strictly from the previous nominal tick rather than from wall-clock now, which is what keeps cadence exact; the wall-clock fallback only kicks in when the chosen occurrence has already expired.
- previousScheduledTimestamp — `scheduleCalculation.ts` — search `export function previousScheduledTimestamp`
  Pure cron arithmetic standing in for a record of what actually fired. Since the lastScheduledTimestamp column stopped being written, this is where payload.lastTimestamp comes from on every externally-triggered registration.
- calculateEffectiveScheduleTime — `scheduleTiming.ts` — search `export function calculateEffectiveScheduleTime`
  Turns a nominal tick plus a phase into the time this schedule actually becomes eligible. All integer/BigInt arithmetic so the offset is bit-for-bit reproducible across processes.
- calculateSchedulePhase — `scheduleTiming.ts` — search `export function calculateSchedulePhase`
  HMAC of (environmentId, deduplicationKey) under a server secret, domain-separated by the literal 'cron-phase-v1'. Deterministic, so a schedule keeps its offset even before the phase is persisted.
- parseScheduleWindow — `scheduleTiming.ts` — search `export function parseScheduleWindow`
  The only definition of the public window grammar ('30m', '2h', '30%'); the SDK types it merely as a non-empty string, so every syntax error surfaces from the server.
- calculateDistributedExecutionTime — `distributedScheduling.ts` — search `export function calculateDistributedExecutionTime`
  Anti-thundering-herd jitter applied at enqueue time only: it moves the job *earlier* than its effective time by up to the distribution window, so dequeue latency is absorbed rather than added.
- calculateEffectiveScheduleTime — nominal + deterministic phase offset — `scheduleTiming.ts` — search `const effectiveAtMs = nominalAt.getTime() + offsetMs;`
  The only place the effective time is derived from the nominal one: `effectiveAtMs = nominalAt + offsetMs`, where the offset is a pure function of the schedule's phase and window and is therefore stable and recomputable, never random. Two things not to miss: the range floors at 60 s, so a schedule with no configured window is still spread by up to a minute; and the phase is an HMAC over the environment and deduplication key, so it does not move between deploys.

`apps/webapp/app/v3/`

- createScheduleEngine — `scheduleEngine.server.ts` — search `function createScheduleEngine`
  Wires the engine to its own Redis instance and to ENCRYPTION_KEY as the schedule-phase secret — rotating that key would move every schedule's spread offset. SCHEDULE_WORKER_ENABLED=0 leaves the singleton constructible but stops it dequeuing, so a webapp replica can register occurrences without ever firing them.
- ScheduleEngineOptions.onTriggerScheduledTask — `scheduleEngine.server.ts` — search `onTriggerScheduledTask: async ({`
  The seam between the engine package and the run system: the engine never creates a run itself, it calls this. Failures are classified here, not in the engine.
- isDevEnvironmentConnectedHandler — `scheduleEngine.server.ts` — search `async function isDevEnvironmentConnectedHandler`
  Two different notions of 'connected' depending on the project's engine version: a RuntimeEnvironmentSession row for V1 projects, the DevPresence heartbeat for later ones.
- normalizeScheduleWindow / formatScheduleWindow — `scheduleWindow.server.ts` — search `export function normalizeScheduleWindow`
  Maps the public window string onto the two mutually exclusive database columns and back. Round-tripping is lossy in one direction: 60m and 1h both persist as 3600 and format back as '1h'.
- humanToCron — `humanToCron.server.ts` — search `humanToCronSupported`
  Turns a sentence into a cron expression via OpenAI. The whole field disappears from the form when OPENAI_API_KEY is unset, which is why humanToCronSupported is exported and threaded through the new- and edit-schedule route loaders as showGenerateField. The model's answer is not validated here; the form's own CronPattern check catches a bad one.
- onTriggerScheduledTask — the exact field mapping into the run — `scheduleEngine.server.ts` — search `queueTimestamp: effectiveScheduleTime,`
  Where schedule vocabulary becomes run vocabulary: `queueTimestamp: effectiveScheduleTime` and, on the next line, `overrideCreatedAt: exactScheduleTime`. Effective goes to `run.queueTimestamp`, nominal to `run.createdAt`. This two-line pair is the only place in the repository that connects the two vocabularies, which is why searching a run for `queuedAt`, `queuedDuration` or `delayUntil` finds nothing useful — the words never meet.
- Insights queued_duration column (queuedAt basis) — `querySchemas.ts` — search `expression: "dateDiff('millisecond', queued_at, started_at)",`
  `queued_duration` measures `queued_at → started_at`, the actual-enqueue basis. It is the one place in the product that reports a scheduled run's true queue wait, and it disagrees numerically with the run page for the same run. `triggered_at` here is an alias for `created_at`, so Insights exposes the nominal tick under a name that suggests otherwise.

`apps/webapp/app/v3/utils/`

- calculateNextScheduledTimestampFromNow / nextScheduledTimestamps — `calculateNextSchedule.server.ts` — search `export function calculateNextScheduledTimestampFromNow`
  A second, webapp-local copy of the engine's cron arithmetic, used only for the 'next run' figures the dashboard and API responses display. It knows nothing about phases or windows, so a spread schedule's displayed next-run time is the nominal tick, not the time the run will actually be triggered.

`apps/webapp/app/presenters/v3/`

- ScheduleListPresenter.call — `ScheduleListPresenter.server.ts` — search `export class ScheduleListPresenter`
  Backs both the API list endpoint and the dashboard page, and doubles as the source of the schedules quota shown in the UI. Its 'last run' column is derived from the cron expression, not from any run record.
- ViewSchedulePresenter.call — `ViewSchedulePresenter.server.ts` — search `export class ViewSchedulePresenter`
  Also the response builder for four API endpoints via toJSONResponse. Run history comes from ClickHouse and is skipped entirely on the API paths.
- EditSchedulePresenter.call — `EditSchedulePresenter.server.ts` — search `export class EditSchedulePresenter`
  Loads the form's option lists. Its schedule lookup is by friendlyId alone, without a project filter — every caller has already resolved the project, but the query itself is not scoped.
- ApiRetrieveRunPresenter.resolveSchedule — `ApiRetrieveRunPresenter.server.ts` — search `async function resolveSchedule(run: CommonRelatedRun)`
  Hydrates the `schedule` block on GET /api/v3/runs/:id by looking the schedule up on its internal id. Returns undefined rather than erroring when the row is gone, which the dropped foreign key makes possible. The same file forwards `scheduleId: buffered.scheduleId ?? null` off a not-yet-materialised mollifier run so a scheduled run does not report a null schedule until the drainer catches up.
- SpanPresenter.resolveSchedule — `SpanPresenter.server.ts` — search `async resolveSchedule(scheduleId?: string)`
  Loads friendlyId, cron expression, timezone and description for the run inspector's Schedule panel. One of three byte-for-byte copies of the same lookup; the model's completeness entry `run-schedule-resolvers` names all three.
- ApiRunListPresenter — filter[schedule] — `ApiRunListPresenter.server.ts` — search `"filter[schedule]": z.string().optional()`
  The public run-list filter. The wire name is `filter[schedule]` and the internal option is `scheduleId`, so the rename happens here; the SDK half that produces it is `searchParams.append("filter[schedule]", query.schedule)` in packages/core/src/v3/apiClient/index.ts.
- RunPresenter.queuedDuration (nominal basis) — `RunPresenter.server.ts` — search `queuedDuration: run.startedAt`
  `queuedDuration = startedAt − createdAt`, and for a scheduled run `createdAt` is the nominal tick — so the queue time the run page shows includes the whole window spread. The presenter never reads `queueTimestamp` or `queuedAt`. Everything calibrated against this figure inherits the same basis.

`apps/webapp/app/routes/resources.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.new/`

- New/edit schedule form action — `route.tsx` — search `const createSchedule = new UpsertTaskScheduleService();`
  One resource route serves both create and edit; a hidden friendlyId field is the only thing that distinguishes them. The same file exports UpsertScheduleForm, which previews the next five runs client-side using cron-parser directly.

`apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.$scheduleParam/`

- Schedule detail route action — `route.tsx` — search `DeleteTaskScheduleService`
  Handles delete / enable / disable from the dashboard sheet.

`apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.tasks.scheduled.$taskParam/`

- Scheduled task page — `route.tsx` — search `new ScheduleListPresenter()`
  The dashboard home for schedules since the standalone /schedules listing was reduced to a redirect. Create and edit are hosted here as sheets driven by query parameters rather than as separate pages.

`packages/trigger-sdk/src/v3/schedules/`

- schedules.task — `index.ts` — search `resourceCatalog.updateTaskMetadata`
  Where a declarative schedule is written by a user. The cron property is attached to task metadata, travels in the deploy manifest, and only becomes a row when the deploy sync runs — nothing in the SDK talks to the schedules API.

`apps/webapp/app/services/runsRepository/`

- convertRunListOptions — sched_ resolution — `runsRepository.server.ts` — search `options.scheduleId && options.scheduleId.startsWith("sched_")`
  Turns a user-facing sched_ friendlyId into the internal cuid the ClickHouse column holds, scoped to the project, and deliberately stays on the control-plane Prisma client because TaskSchedule is not replicated to run-ops. An unresolvable friendlyId is left in place rather than rejected, so it simply matches nothing. Twenty lines below, a schedule filter forces rootOnly off — filtering by schedule silently overrides the caller's root-only preference.
- ClickhouseRunsRepository — schedule_id predicate — `clickhouseRunsRepository.server.ts` — search `schedule_id = {scheduleId: String}`
  The only query anywhere that selects runs by schedule. The schedule sheet's run history, the run-list API filter and schedule-scoped bulk actions all bottom out here; nothing queries the Postgres scheduleId column any more.

`apps/webapp/app/components/runs/v3/`

- ScheduleIdDropdown / TaskRunListSearchFilters.scheduleId — `RunFilters.tsx` — search `const validateScheduleId = makeFriendlyIdValidator("sched", "Schedule");`
  The dashboard's Schedule ID filter: the sched_ prefix validator, the chip and the icon. It also disables the Root-only switch whenever a schedule id is present, mirroring in the UI what RunsRepository does silently on the server.

`apps/webapp/app/runEngine/services/`

- TriggerTaskService run-creation timestamp assembly — `triggerTask.server.ts` — search `createdAt: args.options.overrideCreatedAt,`
  The only place all three run timestamps are assigned together: `createdAt` from `overrideCreatedAt` (nominal for schedules, otherwise undefined so the database default applies), `queuedAt` as `new Date()` (always set for a schedule, which never carries `delayUntil`), and `queueTimestamp` from the caller or inherited from the parent run. Nothing here says they differ for a scheduled run.

`apps/webapp/app/runEngine/concerns/`

- Root trace span starts at the nominal tick — `traceEvents.server.ts` — search `startTime: request.options?.overrideCreatedAt`
  `overrideCreatedAt` is also the root span's `startTime`, so a scheduled run's trace begins at the cron tick. The window spread and the dequeue lag both appear inside the trace as elapsed time before anything happened.

`internal-packages/run-engine/src/engine/systems/`

- DequeueSystem queue_wait_ms span attribute — `dequeueSystem.ts` — search `span.setAttribute("queue_wait_ms", queueWaitMs);`
  `queue_wait_ms = Date.now() − eligibleAtMs`, and for a scheduled run `eligibleAtMs` is the effective time — so this reports the real queue wait and excludes the spread, the opposite of what the run page shows for the same run. Emitted as a span attribute and never written to a row. Guarded on `eligibleAtMs` being present, because older queue payloads omit it.

`apps/webapp/app/services/`

- describeRunWait — the only self-labelling wait — `dashboardAgentWatchRunChecks.ts` — search `export type WatchWaitBasis = "queued_at" | "delay_until" | "created_at";`
  The only consumer that treats the choice of timestamp as a first-class concern: it carries `waitBasis` and `waitLabel` alongside every figure, prefers `queuedAt` when the queue wait is reliable, and falls back to `createdAt` under the honest label "time from creation" rather than "queued for". It has no case for the schedule spread. Anything changing how windows are surfaced should read this first — it is the existing prior art for saying which clock a number came from.

**conditions**

`apps/webapp/app/v3/`

- CronPattern — `schedules.ts` — search `CRON expressions with seconds are not allowed`
  Any expression with more than five fields is rejected before cron-parser sees it, so second-level schedules are impossible however the schedule is created. The empty string is rejected separately because cron-parser accepts it.
- Skipping scheduled fire for shut-down v3 project — `scheduleEngine.server.ts` — search `Skipping scheduled fire for shut-down v3 project`
  Reports success so the engine keeps registering occurrences for retired V1 projects instead of triggering into a guaranteed rejection every tick.
- QUEUE_LIMIT / OUT_OF_ENTITLEMENTS classification — `scheduleEngine.server.ts` — search `queue size limit for this environment has been reached`
  Matched on the error message text. Both classifications only change log level and the metric label — the occurrence is still consumed and the next one still registered, so a run lost to a full queue is never retried.

`apps/webapp/app/v3/services/`

- Invalid IANA timezone — `checkSchedule.server.ts` — search `Invalid IANA timezone`
  Membership in Intl.supportedValuesOf("timeZone") plus 'UTC'. That list holds only canonical ids, so zones the runtime resolves perfectly well — 'Etc/UTC' among them — are refused here even though isValidTimeZone would accept them.
- validateScheduleWindowSyntax — `checkSchedule.server.ts` — search `validateScheduleWindowSyntax(schedule.window)`
  Syntax only. Whether the window is longer than the cron interval is not an error; the engine caps it per occurrence instead.
- Task with identifier … not found in project — `checkSchedule.server.ts` — search `not found in project.`
  Looks at the most recently created BackgroundWorkerTask row with that slug anywhere in the project, not in the target environment — so a task that only ever existed in a since-deleted deploy still passes.
- Task with identifier … is not a scheduled task — `checkSchedule.server.ts` — search `is not a scheduled task.`
  triggerSource must be SCHEDULED, which is set at deploy time from the SDK's `schedules.task` marker. Turning a scheduled task back into a normal one and redeploying leaves its existing schedules in place; only new ones are refused.
- Environment … does not belong to this project — `checkSchedule.server.ts` — search `does not belong to this project.`
  Deliberately a rejection rather than a silent drop: the environment ids come straight from a request body, and quietly ignoring a foreign one would create a schedule the caller did not ask for.
- Can't add or edit a schedule for an archived branch — `checkSchedule.server.ts` — search `Can't add or edit a schedule for an archived branch`
  Blocks writes only. An instance that was already bound to a branch archived afterwards survives, and is skipped at fire time instead.
- schedulesCount >= limit — `checkSchedule.server.ts` — search `schedulesCount >= limit`
  Only enforced when the request carries no friendlyId — that is, on create. Editing an existing schedule to add more environments raises the instance count past the limit without any check. The fallback limit when the platform service is unreachable is 100,000,000, i.e. effectively unlimited.
- Cannot update a declarative schedule — `upsertTaskSchedule.server.ts` — search `Cannot update a declarative schedule`
  A declarative schedule's cron lives in the task source, so letting the API edit the row would be silently undone by the next deploy.
- Cannot delete declarative schedules — `deleteTaskSchedule.server.ts` — search `Cannot delete declarative schedules`
  Guards the dashboard delete only. DELETE /api/v1/schedules/:id issues the Prisma delete itself and will happily remove a declarative schedule, which the next deploy then recreates.
- Cannot enable/disable declarative schedules — `setActiveOnTaskSchedule.server.ts` — search `Cannot enable/disable declarative schedules`
  Same asymmetry: the activate and deactivate endpoints update TaskSchedule.active directly and do not consult the type.
- task.schedule.environments filter — `createBackgroundWorker.server.ts` — search `Skipping schedule creation due to environment filter`
  Matches on environment *type*, not on a specific environment. A schedule declared for PREVIEW is created afresh in every preview branch that deploys.
- preserveExistingJob: !timingChanged — `createBackgroundWorker.server.ts` — search `preserveExistingJob: !timingChanged`
  Without this every deploy would rewrite the pending occurrence of every unchanged declarative schedule, restarting the wait. Only cron, timezone and the two window columns count as a timing change.
- canDeleteSchedule — `createBackgroundWorker.server.ts` — search `canDeleteSchedule`
  A declarative schedule that disappeared from the manifest is deleted outright only if this environment holds all its instances; otherwise just this environment's instance is detached, so deploying to staging cannot delete production's schedule.

`apps/webapp/app/presenters/v3/`

- PREVIEW parent environment excluded — `EditSchedulePresenter.server.ts` — search `parentEnvironmentId === null`
  The branchable PREVIEW parent is filtered out of the form's environment list, so only real preview branches can be scheduled. Nothing enforces this server-side — the API would accept the parent's id.

`apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.edit.$scheduleParam/`

- Edit route redirect for declarative schedules — `route.tsx` — search `result.schedule?.type === "DECLARATIVE"`
  The edit page bounces a declarative schedule back to the environment root before the form ever renders, so the upsert service's refusal is never reached from the UI.

`apps/webapp/app/models/`

- getScheduleEnvVisibility — `schedules.server.ts` — search `export async function getScheduleEnvVisibility`
  Tri-state on purpose: PUT needs to tell 'hidden' (refuse with 404) from 'missing' (fall through and create). A schedule with no instances at all counts as visible, which is how a schedule whose instances were all just detached stays reachable.

`internal-packages/schedule-engine/src/engine/`

- organization_deleted / project_deleted / environment_archived — `index.ts` — search `organization_deleted`
  These three checks return *before* the next occurrence is registered, so the chain ends permanently. Every other skip reason still re-registers. Un-archiving an environment therefore needs the admin recovery endpoint to restart its schedules.
- skipReason = "schedule_inactive" — `index.ts` — search `skipReason = "schedule_inactive"`
  Both TaskSchedule.active and TaskScheduleInstance.active must be true. Read at fire time from a row that the enable/disable paths wrote with no call between them, which is why disabling takes effect on the pending occurrence without cancelling it.
- skipReason = "dev_disconnected" — `index.ts` — search `skipReason = "dev_disconnected"`
  A DEVELOPMENT schedule only fires while a dev session is live. An error checking connectivity is treated as disconnected, so a presence outage silently drops dev occurrences rather than firing them twice.
- cronPrev.getTime() > instance.createdAt.getTime() — `index.ts` — search `instance.createdAt.getTime()`
  Keeps payload.lastTimestamp undefined on a brand-new schedule. Cron's previous slot always exists, so without this a first run would report a fire that never happened and break the `if (!payload.lastTimestamp)` first-run test users rely on.
- ScheduleEngine.#isCronSpreadActive — `index.ts` — search `#isCronSpreadActive`
  The phase doubles as the rollout sampling key, so raising SCHEDULE_WORKER_CRON_SPREAD_FRACTION only ever adds schedules and never removes one. With spreading off the effective time collapses back to the nominal tick even when a window is configured.
- windowWasCappedToInterval — `scheduleTiming.ts` — search `windowWasCappedToInterval`
  An absolute window is a maximum, capped per occurrence at the gap to the next nominal tick, so the effective time can never reach or pass the following occurrence. A 60-second floor also applies, which means a schedule with no window still gets a sub-minute spread once spreading is enabled.
- skippedExpiredOccurrences — `scheduleCalculation.ts` — search `skippedExpiredOccurrences`
  After downtime at most one late occurrence is replayed — the latest tick still eligible — rather than every missed one. If even that has expired, selection jumps to the first future tick and the gap is simply lost.

**state**

`internal-packages/database/prisma/`

- TaskSchedule — `schema.prisma` — search `model TaskSchedule {`
  Project-scoped, not environment-scoped: one row holds the cron, and the environments it runs in are its instances. Uniqueness is (projectId, deduplicationKey), which is what makes the SDK's create idempotent.
- TaskScheduleInstance — `schema.prisma` — search `model TaskScheduleInstance {`
  One per (schedule, environment) and the unit everything downstream works on — the engine registers, fires and counts quota per instance, never per schedule.
- ScheduleType — `schema.prisma` — search `enum ScheduleType {`
  DECLARATIVE rows are owned by the deploy sync and IMPERATIVE rows by the API; almost every write path in the feature branches on this one column.
- TaskScheduleInstance.schedulePhase — `schema.prisma` — search `schedulePhase Int?`
  Null does not mean 'no phase' — the phase is always recomputable from the secret. It is written lazily, and only while cron spread is active for that instance, so the column is a cache of a deterministic value rather than its source.
- TaskSchedule.windowDurationSeconds / windowPercentage — `schema.prisma` — search `windowDurationSeconds`
  Mutually exclusive; both null means no window. Nothing at the database level enforces the exclusivity — normalizeScheduleWindow is the only thing that keeps it.
- TaskScheduleInstance.lastScheduledTimestamp / nextScheduledTimestamp — `schema.prisma` — search `lastScheduledTimestamp DateTime?`
  No longer written. lastScheduledTimestamp is still read as a fallback for Redis jobs enqueued before the payload carried lastScheduleTime; nextScheduledTimestamp is read nowhere, so any code that trusts it is reading a frozen value.
- TaskRun.scheduleId / TaskRun.scheduleInstanceId — `schema.prisma` — search `scheduleInstanceId String?`
  Stamped on every run a schedule produces. scheduleId is the only one anything queries — it is how the dashboard lists a schedule's run history; nothing reads scheduleInstanceId back.
- TaskRun.annotations (rootScheduleId / rootTriggerSource) — `schema.prisma` — search `/// Structured annotations: triggerSource, triggerAction, rootTriggerSource, rootScheduleId`
  The second, JSON-shaped carrier of the link, and the only one that survives down a run tree. scheduleId is stamped on the run the schedule minted and on nothing below it; rootScheduleId and rootTriggerSource are inherited by every descendant, so a run's own scheduleId being null does not mean it is unrelated to a schedule.
- TaskRun time columns (control-plane schema) — `schema.prisma` — search `  queueTimestamp DateTime?`
  A scheduled run carries three different times and they can be half an hour apart on one row: `createdAt` is the nominal cron tick (overridden, not the insert time), `queueTimestamp` is the effective time after the window offset, and `queuedAt` is the wall clock when it was triggered. `delayUntil` is null for schedules. No column records the window size, the phase, or the applied offset, so the spread cannot be recovered from a run afterwards — only recomputed from the schedule.

`internal-packages/schedule-engine/src/engine/`

- scheduled-task-instance:<instanceId> — `index.ts` — search `scheduled-task-instance:`
  The delayed Redis job under the `schedule:` key prefix is what 'the next occurrence is registered' actually means — there is no database column for it. One job per instance, keyed by a stable id. Deleting a schedule does not delete the job; the fire simply finds no instance and returns.

`internal-packages/database/prisma/migrations/20250206170153_drop_task_schedule_foreign_key_constraints_on_task_run/`

- drop_task_schedule_foreign_key_constraints_on_task_run — `migration.sql` — search `"TaskRun" DROP CONSTRAINT IF EXISTS "TaskRun_scheduleId_fkey";`
  Both foreign keys were dropped, and later 20250605220552, 20260401132332 and 20260522150206 dropped every index on the two columns. They are now unenforced, unindexed write-only ids in Postgres — which is why each of the three resolveSchedule copies must tolerate a scheduleId whose schedule is gone, and why schedule-filtered run listing runs against ClickHouse instead.

`internal-packages/clickhouse/src/`

- TaskRunV2.schedule_id — `taskRuns.ts` — search `schedule_id: z.string()`
  The queryable copy of the link. Non-nullable String, so a run with no schedule stores the empty string, not null. It also appears in TASK_RUN_COLUMNS, whose order the replication row array must match positionally; the physical column is declared in internal-packages/clickhouse/schema/004_create_task_runs_v2.sql.

**dependencies**

`internal-packages/schedule-engine/`

- cron-parser — `package.json` — search `cron-parser`
  Every cron computation in the feature — validation, next occurrence, previous slot, the dashboard preview — is this one library. It is also what defines the accepted dialect, including the 'L' extension the docs advertise.
- cronstrue — `package.json` — search `cronstrue`
  Produces generatorDescription, which is stored on the row rather than computed on read — so an upgrade of this library does not change the wording of existing schedules.

`packages/redis-worker/src/`

- @trigger.dev/redis-worker Worker — `worker.ts` — search `enqueueOnce`
  The wait between two occurrences is a delayed job in this worker, not a timer in the webapp process. Its visibilityTimeout and 5-attempt retry, declared in the schedule catalog, are what make a firing survive a process restart.

`apps/webapp/app/v3/services/`

- TriggerTaskService — `triggerTask.server.ts` — search `scheduleInstanceId`
  The whole of run creation, reached only through the engine's callback. queueTimestamp is set to the effective time and createdAt is overridden to the nominal one, so a spread run still reports the cron time it belongs to.

`apps/webapp/app/services/`

- getLimit(orgId, "schedules", …) — `platform.v3.server.ts` — search `export async function getLimit`
  The schedules entitlement comes from the external billing platform. When it is unavailable the caller's fallback wins, and for schedules that fallback is effectively unlimited — the limit fails open.

`apps/webapp/app/presenters/v3/`

- devPresence.isConnected — `DevPresence.server.ts` — search `isConnected`
  The heartbeat that decides whether a DEVELOPMENT schedule is allowed to fire. Nothing in this feature writes it.

**contracts**

`packages/core/src/v3/schemas/`

- CreateScheduleOptions — `api.ts` — search `export const CreateScheduleOptions`
  deduplicationKey is required here and nowhere else in the feature — it is what makes schedules.create() idempotent for SDK callers. UpdateScheduleOptions is this schema with that field omitted, so a PUT can never change a schedule's identity.
- ScheduleObject — `api.ts` — search `export const ScheduleObject`
  The single response shape for create, retrieve, update, activate and deactivate, assembled in two different places — the upsert service and ViewSchedulePresenter.toJSONResponse — which must be kept in step by hand.
- ScheduledTaskPayload — `api.ts` — search `export const ScheduledTaskPayload`
  What the user's run function receives. `timestamp` is the nominal cron tick, not the moment the run started, and `upcoming` actually carries ten entries although the doc comment says five. A missing `lastTimestamp` is the documented first-run signal.
- ScheduleMetadata — `schemas.ts` — search `export const ScheduleMetadata`
  The declarative half of the feature, carried on task metadata in the deploy manifest. This is the only route by which a cron expression in user source reaches the server.
- ScheduleWindow — `schemas.ts` — search `export const ScheduleWindow`
  Typed as nothing more than a non-empty string on the client, deliberately: the grammar lives server-side, so adding a window unit needs no SDK release.
- RunAnnotations — `runEngine.ts` — search `export const RunAnnotations`
  Where this feature's output stops being a schedule fact and becomes a run fact. triggerSource "schedule" is set once, at the engine callback, and is copied into rootTriggerSource on every descendant run. Two consumers outside the feature branch on it — the worker-queue split in apps/webapp/app/runEngine/concerns/workerQueueSplit.server.ts and the pod labels, node affinity and tolerations in apps/supervisor/src/workloadManager/kubernetes.ts — so widening or renaming this enum changes where scheduled runs execute.
- RunScheduleDetails / RetrieveRunResponse.schedule — `api.ts` — search `export const RunScheduleDetails`
  The public projection of a run's schedule: friendlyId, externalId, deduplicationKey and the cron generator. It hangs off RetrieveRunResponse only — the list response has no schedule block at all, so the run list exposes schedule-ness solely through the filter.

`apps/webapp/app/v3/`

- UpsertSchedule — `schedules.ts` — search `export const UpsertSchedule`
  The internal shape all three write surfaces normalise to. Its `environments` preprocessor turns a single form value into an array, which is why the dashboard can post repeated checkboxes and the API a single id.

`internal-packages/schedule-engine/src/engine/`

- scheduleWorkerCatalog — `workerCatalog.ts` — search `scheduleWorkerCatalog`
  The Redis job payload, and the feature's only versioned wire format. Three of its four fields are optional purely so jobs enqueued by an older engine still parse after a deploy — tightening them would drop in-flight occurrences.
- TriggerScheduledTaskCallback — `types.ts` — search `TriggerScheduledTaskCallback`
  The engine package has no dependency on the run system; it hands the decision to fire to this callback and only interprets the returned errorType. That is what lets the engine be tested without a run engine present.

`packages/trigger-sdk/src/v3/schedules/`

- schedules.create / retrieve / update / del / activate / deactivate / list — `index.ts` — search `export function create`
  A one-for-one wrapper over the public HTTP endpoints, adding only tracing spans. `timezones()` is the exception: it bypasses the API client and fetches /api/v1/timezones directly, so it works without an API key.

**sideEffects**

`apps/webapp/app/v3/services/`

- taskSchedule.create / update — `upsertTaskSchedule.server.ts` — search `taskSchedule.create`
  Not wrapped in a transaction with the instances that follow it, so a failure while creating instances leaves a schedule row with fewer environments than the caller asked for.
- taskScheduleInstance.create — `upsertTaskSchedule.server.ts` — search `taskScheduleInstance.create`
  Each new instance immediately consumes a unit of the schedules quota, whether or not the environment ever deploys the task.
- taskScheduleInstance.delete — `upsertTaskSchedule.server.ts` — search `taskScheduleInstance.delete`
  De-selecting an environment removes its instance silently. The Redis job for that instance stays behind until it fires once and finds nothing.
- taskSchedule.deleteMany / taskScheduleInstance.deleteMany — `createBackgroundWorker.server.ts` — search `taskSchedule.deleteMany`
  The one place a deploy destroys user-visible data: removing a `cron` property from a task and deploying deletes the schedule and its run linkage.

`internal-packages/schedule-engine/src/engine/`

- taskScheduleInstance.updateMany (schedulePhase) — `index.ts` — search `taskScheduleInstance.updateMany`
  A conditional write guarded on schedulePhase still being null, so concurrent registrations cannot fight over it.
- worker.enqueue / worker.enqueueOnce — `index.ts` — search `this.worker.enqueue(job)`
  The effect that makes the feature run at all. Enqueuing with a stable id is idempotent by overwrite, which is why nothing ever deletes a job before re-registering.
- schedule_* counters and histograms — `index.ts` — search `schedule_executions_total`
  Skips are recorded as executions with status 'skipped', not as failures — so an environment whose dev session is down looks healthy on the execution counter and only shows up in the skip label.

`apps/webapp/app/v3/`

- triggerService.call — `scheduleEngine.server.ts` — search `triggerService.call`
  Tagged with customIcon 'scheduled' and triggerSource 'schedule', which is how the dashboard tells a scheduled run from a manual one — and, through the `rootTriggerSource` it propagates, which worker queue the run is enqueued on and which Kubernetes node pool its pod prefers.

`apps/webapp/app/services/`

- RunsReplicationService — schedule_id — `runsReplicationService.server.ts` — search `run.scheduleId ?? "", // schedule_id`
  The second physical write of the link, and the one that matters: the Postgres column is now unindexed, so a schedule's run history exists only once this replication lands in ClickHouse. Absence is encoded as the empty string, and the value is emitted positionally into the row array — it must stay aligned with TASK_RUN_COLUMNS.

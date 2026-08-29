F Scheduled Tasks
? Line 1 char is the kind. @ id dir: a path written `id/name` is `name` in that directory — expand it before naming the file. E: an entry point. N: a file of this feature, then what searching the repository will not tell you about it. >: an edge from one file to another, and how; a bare > is a call. L: a file list this model claims complete, with the command that re-derives it.
V d98f64bb0: every path below occurs in the source.
@ 1 apps/webapp/app/routes
@ 2 apps/webapp/app/v3/services
@ 3 internal-packages/schedule-engine/src/engine
@ 4 apps/webapp/app/v3
@ 5 apps/webapp/app/v3/utils
@ 6 apps/webapp/app/presenters/v3
@ 7 apps/webapp/app/routes/resources.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.new
@ 8 apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.$scheduleParam
@ 9 apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.tasks.scheduled.$taskParam
@ 10 packages/trigger-sdk/src/v3/schedules
@ 11 apps/webapp/app/services/runsRepository
@ 12 apps/webapp/app/services
@ 13 apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.edit.$scheduleParam
@ 14 apps/webapp/app/models
@ 15 internal-packages/database/prisma
@ 16 internal-packages/schedule-engine
@ 17 packages/redis-worker/src
@ 18 packages/core/src/v3/schemas
E 1/api.v1.schedules.ts POST /api/v1/schedules
E 1/api.v1.schedules.$scheduleId.ts GET / PUT / DELETE /api/v1/schedules/:scheduleId
E 7/route.tsx New/edit schedule form action
E 10/index.ts schedules.task
E 2/createBackgroundWorker.server.ts syncDeclarativeSchedules
E 3/index.ts ScheduleEngine.#handleTriggerScheduledTaskJob
E 1/admin.api.v1.environments.$environmentId.schedules.recover.ts POST /admin/api/v1/environments/:environmentId/schedules/recover
N 1/api.v1.schedules.ts Hard-codes `environments` to the API key's own environment,…
N 1/api.v1.schedules.$scheduleId.ts PUT is an upsert: a schedule hidden from the caller's…
N 1/api.v1.schedules.$scheduleId.activate.ts active only.
N 1/api.v1.schedules.$scheduleId.deactivate.ts Deactivating does not cancel the Redis job that is already…
N 1/admin.api.v1.environments.$environmentId.schedules.recover.ts Admin-only repair hatch for schedules whose Redis job was…
N 2/upsertTaskSchedule.server.ts The single write path for imperative schedules — dashboard,…
N 2/checkSchedule.server.ts The whole validation gate, shared by the imperative upsert…
N 2/resolveProjectScopedEnvironments.ts Neither its name nor its contents mention schedules, but it is the only thing stopping a request from binding a schedule to another project's environment. Returns a discriminated result instead of throwing precisely so…
N 2/deleteTaskSchedule.server.ts Dashboard-only path; it takes a userId and checks…
N 2/setActiveOnTaskSchedule.server.ts Dashboard counterpart of the activate/deactivate endpoints;…
N 2/createBackgroundWorker.server.ts Reconciles DECLARATIVE schedules against the task manifest…
N 3/index.ts The heart of the feature: loads the instance, picks the next…
N 4/scheduleEngine.server.ts Wires the engine to its own Redis instance and to…
N 3/scheduleCalculation.ts Chains strictly from the previous nominal tick rather than…
N 3/scheduleTiming.ts Turns a nominal tick plus a phase into the time this…
N 3/distributedScheduling.ts Anti-thundering-herd jitter applied at enqueue time only: it…
N 4/scheduleWindow.server.ts Maps the public window string onto the two mutually…
N 5/calculateNextSchedule.server.ts A second, webapp-local copy of the engine's cron arithmetic,…
N 6/ScheduleListPresenter.server.ts Backs both the API list endpoint and the dashboard page, and…
N 6/ViewSchedulePresenter.server.ts Also the response builder for four API endpoints via…
N 6/EditSchedulePresenter.server.ts Loads the form's option lists.
N 7/route.tsx One resource route serves both create and edit; a hidden…
N 8/route.tsx Handles delete / enable / disable from the dashboard sheet.
N 9/route.tsx The dashboard home for schedules since the standalone…
N 1/resources.orgs.$organizationSlug.projects.$projectParam.schedules.new.natural-language.tsx Project-scoped rather than environment-scoped, unlike every…
N 4/humanToCron.server.ts Turns a sentence into a cron expression via OpenAI.
N 10/index.ts Where a declarative schedule is written by a user.
N 6/ApiRetrieveRunPresenter.server.ts Hydrates the `schedule` block on GET /api/v3/runs/:id by…
N 6/SpanPresenter.server.ts Loads friendlyId, cron expression, timezone and description…
N 1/resources.runs.$runParam.ts The third copy, for the standalone run resource route.
N 11/runsRepository.server.ts Turns a user-facing sched_ friendlyId into the internal cuid…
N 11/clickhouseRunsRepository.server.ts The only query anywhere that selects runs by schedule.
N 6/ApiRunListPresenter.server.ts The public run-list filter.
N 1/api.v1.bulk-actions.ts The only write-shaped use of the link: a replay or cancel…
N apps/webapp/app/components/runs/v3/RunFilters.tsx The dashboard's Schedule ID filter: the sched_ prefix…
N 2/testTask.server.ts Synthesises a ScheduledTaskPayload with a hard-coded…
N apps/webapp/app/runEngine/services/triggerTask.server.ts The only place all three run timestamps are assigned…
N apps/webapp/app/runEngine/concerns/traceEvents.server.ts `overrideCreatedAt` is also the root span's `startTime`, so a scheduled run's trace begins at the cron tick. The window spread and the dequeue lag both appear inside the trace as elapsed time before anything happened.
N 6/RunPresenter.server.ts `queuedDuration = startedAt − createdAt`, and for a scheduled run `createdAt` is the nominal tick — so the queue time the run page shows includes the whole window spread. The presenter never reads `queueTimestamp` or…
N internal-packages/run-engine/src/engine/systems/dequeueSystem.ts now() − eligibleAtMs`, and for a scheduled run `eligibleAtMs` is the effective time — so this reports the real queue wait and excludes the spread, the opposite of what the run page shows for the same run. Emitted as a…
N 4/querySchemas.ts `queued_duration` measures `queued_at → started_at`, the…
N 12/dashboardAgentWatchRunChecks.ts The only consumer that treats the choice of timestamp as a…
N 1/resources.taskruns.$runParam.debug.ts The sole read path in the webapp that selects `queueTimestamp` for a human. No presenter, no run list and no public API returns it — `ApiRetrieveRunPresenter` exposes `createdAt` and `delayedUntil` only, and…
N 4/schedules.ts Any expression with more than five fields is rejected before…
N 13/route.tsx The edit page bounces a declarative schedule back to the…
N 14/schedules.server.ts Tri-state on purpose: PUT needs to tell 'hidden' (refuse…
N 15/schema.prisma Project-scoped, not environment-scoped: one row holds the cron, and the environments it runs in are its instances. Uniqueness is (projectId, deduplicationKey), which is what makes the SDK's create idempotent.
N internal-packages/database/prisma/migrations/20250206170153_drop_task_schedule_foreign_key_constraints_on_task_run/migration.sql Both foreign keys were dropped, and later 20250605220552, 20260401132332 and 20260522150206 dropped every index on the two columns. They are now unenforced, unindexed write-only ids in Postgres — which is why each of the…
N internal-packages/clickhouse/src/taskRuns.ts The queryable copy of the link.
N 16/package.json Every cron computation in the feature — validation, next occurrence, previous slot, the dashboard preview — is this one library. It is also what defines the accepted dialect, including the 'L' extension the docs…
N 17/worker.ts The wait between two occurrences is a delayed job in this…
N 2/triggerTask.server.ts The whole of run creation, reached only through the engine's…
N 12/platform.v3.server.ts The schedules entitlement comes from the external billing…
N 6/DevPresence.server.ts The heartbeat that decides whether a DEVELOPMENT schedule is allowed to fire. Nothing in this feature writes it.
N 18/api.ts create() idempotent for SDK callers.
N 18/schemas.ts The declarative half of the feature, carried on task…
N 3/workerCatalog.ts The Redis job payload, and the feature's only versioned wire…
N 3/types.ts The engine package has no dependency on the run system; it…
N 18/runEngine.ts Where this feature's output stops being a schedule fact and…
N 12/runsReplicationService.server.ts The second physical write of the link, and the one that…
> 10/index.ts 1/api.v1.schedules.ts REQUESTS
> 10/index.ts 1/api.v1.schedules.$scheduleId.ts REQUESTS
> 1/api.v1.schedules.ts 18/api.ts HANDLES
> 1/api.v1.schedules.$scheduleId.ts 14/schedules.server.ts
> 14/schedules.server.ts 15/schema.prisma READS
> 7/route.tsx 1/resources.orgs.$organizationSlug.projects.$projectParam.schedules.new.natural-language.tsx RENDERS
> 1/resources.orgs.$organizationSlug.projects.$projectParam.schedules.new.natural-language.tsx 4/humanToCron.server.ts
> 7/route.tsx 4/schedules.ts HANDLES
> 4/schedules.ts 18/schemas.ts DEPENDS_ON
> 1/api.v1.schedules.ts 2/upsertTaskSchedule.server.ts
> 1/api.v1.schedules.$scheduleId.ts 2/upsertTaskSchedule.server.ts
> 7/route.tsx 2/upsertTaskSchedule.server.ts
> 2/upsertTaskSchedule.server.ts 2/checkSchedule.server.ts
> 2/checkSchedule.server.ts 4/schedules.ts
> 2/checkSchedule.server.ts 2/resolveProjectScopedEnvironments.ts
> 2/resolveProjectScopedEnvironments.ts 2/checkSchedule.server.ts
> 2/checkSchedule.server.ts 12/platform.v3.server.ts DEPENDS_ON
> 2/checkSchedule.server.ts 15/schema.prisma READS
> 2/upsertTaskSchedule.server.ts 15/schema.prisma READS,WRITES
> 2/upsertTaskSchedule.server.ts 16/package.json DEPENDS_ON
> 2/upsertTaskSchedule.server.ts 4/scheduleWindow.server.ts
> 4/scheduleWindow.server.ts 3/scheduleTiming.ts
> 4/scheduleWindow.server.ts 15/schema.prisma WRITES
> 2/upsertTaskSchedule.server.ts 3/index.ts
> 2/upsertTaskSchedule.server.ts 5/calculateNextSchedule.server.ts
> 2/upsertTaskSchedule.server.ts 18/api.ts RETURNS
> 10/index.ts 18/schemas.ts EMITS
> 2/createBackgroundWorker.server.ts 18/schemas.ts READS
> 2/createBackgroundWorker.server.ts 2/checkSchedule.server.ts
> 2/createBackgroundWorker.server.ts 4/scheduleWindow.server.ts
> 2/createBackgroundWorker.server.ts 15/schema.prisma WRITES
> 2/createBackgroundWorker.server.ts 3/index.ts
> 3/index.ts 15/schema.prisma READS,WRITES
> 3/index.ts 3/scheduleTiming.ts
> 3/index.ts 3/scheduleCalculation.ts BRANCHES_TO
> 3/scheduleCalculation.ts 16/package.json DEPENDS_ON
> 3/scheduleCalculation.ts 3/scheduleTiming.ts
> 3/scheduleTiming.ts 15/schema.prisma READS
> 3/scheduleCalculation.ts 3/index.ts
> 3/index.ts 3/distributedScheduling.ts
> 3/index.ts 3/workerCatalog.ts DEPENDS_ON
> 3/index.ts 17/worker.ts DEPENDS_ON
> 4/scheduleEngine.server.ts 3/index.ts TRIGGERS
> 3/index.ts 4/scheduleEngine.server.ts
> 4/scheduleEngine.server.ts 6/DevPresence.server.ts DEPENDS_ON
> 3/index.ts 18/api.ts EMITS
> 3/index.ts 3/types.ts
> 3/types.ts 4/scheduleEngine.server.ts HANDLES
> 4/scheduleEngine.server.ts 2/triggerTask.server.ts
> 4/scheduleEngine.server.ts 15/schema.prisma WRITES
> 8/route.tsx 2/deleteTaskSchedule.server.ts
> 2/deleteTaskSchedule.server.ts 15/schema.prisma WRITES
> 8/route.tsx 2/setActiveOnTaskSchedule.server.ts
> 2/setActiveOnTaskSchedule.server.ts 15/schema.prisma WRITES
> 1/api.v1.schedules.$scheduleId.ts 15/schema.prisma WRITES
> 1/api.v1.schedules.$scheduleId.activate.ts 14/schedules.server.ts
> 1/api.v1.schedules.$scheduleId.activate.ts 15/schema.prisma WRITES
> 1/api.v1.schedules.$scheduleId.deactivate.ts 14/schedules.server.ts
> 1/api.v1.schedules.$scheduleId.deactivate.ts 15/schema.prisma WRITES
> 1/api.v1.schedules.$scheduleId.activate.ts 6/ViewSchedulePresenter.server.ts
> 1/api.v1.schedules.$scheduleId.deactivate.ts 6/ViewSchedulePresenter.server.ts
> 9/route.tsx 6/ScheduleListPresenter.server.ts
> 1/api.v1.schedules.ts 6/ScheduleListPresenter.server.ts
> 6/ScheduleListPresenter.server.ts 15/schema.prisma READS
> 6/ScheduleListPresenter.server.ts 2/checkSchedule.server.ts
> 6/ScheduleListPresenter.server.ts 12/platform.v3.server.ts DEPENDS_ON
> 6/ScheduleListPresenter.server.ts 5/calculateNextSchedule.server.ts
> 6/ScheduleListPresenter.server.ts 3/scheduleCalculation.ts
> 6/ScheduleListPresenter.server.ts 4/scheduleWindow.server.ts
> 1/api.v1.schedules.$scheduleId.ts 6/ViewSchedulePresenter.server.ts
> 8/route.tsx 6/ViewSchedulePresenter.server.ts
> 6/ViewSchedulePresenter.server.ts 15/schema.prisma READS
> 6/ViewSchedulePresenter.server.ts 5/calculateNextSchedule.server.ts
> 6/ViewSchedulePresenter.server.ts 18/api.ts RETURNS
> 9/route.tsx 6/EditSchedulePresenter.server.ts RENDERS
> 6/EditSchedulePresenter.server.ts 13/route.tsx BRANCHES_TO
> 6/EditSchedulePresenter.server.ts 15/schema.prisma READS
> 6/EditSchedulePresenter.server.ts 7/route.tsx RENDERS
> 1/admin.api.v1.environments.$environmentId.schedules.recover.ts 3/index.ts
L git grep -l -E "TaskScheduleInstance|taskScheduleInstance" -- 'apps/webapp/app/**/*.ts' 'apps/webapp/app/**/*.tsx' 'internal-packages/**/src/**/*.ts' ':!*.test.ts' :: files that read or write a TaskScheduleInstance
L git grep -l "registerNextTaskScheduleInstance" -- 'apps/**' 'internal-packages/**' ':!*.test.ts' ':!*.md' :: files that register a schedule's next occurrence with the engine
L git grep -l "UpsertTaskScheduleService" -- 'apps/webapp/app' :: places an imperative schedule can be created or edited
L git grep -l "CheckScheduleService" -- 'apps/webapp/app' :: files that use the schedule validation service or its quota count
L git grep -l "@internal/schedule-engine" -- 'apps/**/*.ts' 'internal-packages/**/*.ts' :: webapp files that import the schedule engine package
L git grep -l "resolveSchedule(" -- 'apps/webapp/app' :: places that turn a run's scheduleId back into a schedule
L git grep -l "schedule_id" -- 'apps/webapp/app' 'internal-packages/clickhouse' ':!*.test.ts' :: everything that declares, writes or queries the replicated schedule_id column

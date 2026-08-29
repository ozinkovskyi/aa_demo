F Scheduled Tasks
? Line 1 char is the kind. @ id dir names a directory. E: an entry point. N: a file of this feature, then what searching the repository will not tell you about it. >: an edge from one file to another, and how. L: a file list this model claims complete, with the command that re-derives it. A path written `dN/name` is `name` inside the directory `dN` names in `directories`; expand it before naming the file. An edge is a call unless it says otherwise.
V d98f64bb0: every path below occurs in the source.
@ d1 apps/webapp/app/routes
@ d2 apps/webapp/app/v3/services
@ d3 internal-packages/schedule-engine/src/engine
@ d4 apps/webapp/app/v3
@ d5 apps/webapp/app/v3/utils
@ d6 apps/webapp/app/presenters/v3
@ d7 apps/webapp/app/routes/resources.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.new
@ d8 apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.$scheduleParam
@ d9 apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.tasks.scheduled.$taskParam
@ d10 packages/trigger-sdk/src/v3/schedules
@ d11 apps/webapp/app/services/runsRepository
@ d12 apps/webapp/app/services
@ d13 apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.edit.$scheduleParam
@ d14 apps/webapp/app/models
@ d15 internal-packages/database/prisma
@ d16 internal-packages/schedule-engine
@ d17 packages/redis-worker/src
@ d18 packages/core/src/v3/schemas
E d1/api.v1.schedules.ts POST /api/v1/schedules
E d1/api.v1.schedules.$scheduleId.ts GET / PUT / DELETE /api/v1/schedules/:scheduleId
E d7/route.tsx New/edit schedule form action
E d10/index.ts schedules.task
E d2/createBackgroundWorker.server.ts syncDeclarativeSchedules
E d3/index.ts ScheduleEngine.#handleTriggerScheduledTaskJob
E d1/admin.api.v1.environments.$environmentId.schedules.recover.ts POST /admin/api/v1/environments/:environmentId/schedules/recover
N d1/api.v1.schedules.ts Hard-codes `environments` to the API key's own environment,…
N d1/api.v1.schedules.$scheduleId.ts PUT is an upsert: a schedule hidden from the caller's…
N d1/api.v1.schedules.$scheduleId.activate.ts active only.
N d1/api.v1.schedules.$scheduleId.deactivate.ts Deactivating does not cancel the Redis job that is already…
N d1/admin.api.v1.environments.$environmentId.schedules.recover.ts Admin-only repair hatch for schedules whose Redis job was…
N d2/upsertTaskSchedule.server.ts The single write path for imperative schedules — dashboard,…
N d2/checkSchedule.server.ts The whole validation gate, shared by the imperative upsert…
N d2/resolveProjectScopedEnvironments.ts Neither its name nor its contents mention schedules, but it is the only thing stopping a request from binding a schedule to another project's environment. Returns a discriminated result instead of throwing precisely so…
N d2/deleteTaskSchedule.server.ts Dashboard-only path; it takes a userId and checks…
N d2/setActiveOnTaskSchedule.server.ts Dashboard counterpart of the activate/deactivate endpoints;…
N d2/createBackgroundWorker.server.ts Reconciles DECLARATIVE schedules against the task manifest…
N d3/index.ts The heart of the feature: loads the instance, picks the next…
N d4/scheduleEngine.server.ts Wires the engine to its own Redis instance and to…
N d3/scheduleCalculation.ts Chains strictly from the previous nominal tick rather than…
N d3/scheduleTiming.ts Turns a nominal tick plus a phase into the time this…
N d3/distributedScheduling.ts Anti-thundering-herd jitter applied at enqueue time only: it…
N d4/scheduleWindow.server.ts Maps the public window string onto the two mutually…
N d5/calculateNextSchedule.server.ts A second, webapp-local copy of the engine's cron arithmetic,…
N d6/ScheduleListPresenter.server.ts Backs both the API list endpoint and the dashboard page, and…
N d6/ViewSchedulePresenter.server.ts Also the response builder for four API endpoints via…
N d6/EditSchedulePresenter.server.ts Loads the form's option lists.
N d7/route.tsx One resource route serves both create and edit; a hidden…
N d8/route.tsx Handles delete / enable / disable from the dashboard sheet.
N d9/route.tsx The dashboard home for schedules since the standalone…
N d1/resources.orgs.$organizationSlug.projects.$projectParam.schedules.new.natural-language.tsx Project-scoped rather than environment-scoped, unlike every…
N d4/humanToCron.server.ts Turns a sentence into a cron expression via OpenAI.
N d10/index.ts Where a declarative schedule is written by a user.
N d6/ApiRetrieveRunPresenter.server.ts Hydrates the `schedule` block on GET /api/v3/runs/:id by…
N d6/SpanPresenter.server.ts Loads friendlyId, cron expression, timezone and description…
N d1/resources.runs.$runParam.ts The third copy, for the standalone run resource route.
N d11/runsRepository.server.ts Turns a user-facing sched_ friendlyId into the internal cuid…
N d11/clickhouseRunsRepository.server.ts The only query anywhere that selects runs by schedule.
N d6/ApiRunListPresenter.server.ts The public run-list filter.
N d1/api.v1.bulk-actions.ts The only write-shaped use of the link: a replay or cancel…
N apps/webapp/app/components/runs/v3/RunFilters.tsx The dashboard's Schedule ID filter: the sched_ prefix…
N d2/testTask.server.ts Synthesises a ScheduledTaskPayload with a hard-coded…
N apps/webapp/app/runEngine/services/triggerTask.server.ts The only place all three run timestamps are assigned…
N apps/webapp/app/runEngine/concerns/traceEvents.server.ts `overrideCreatedAt` is also the root span's `startTime`, so a scheduled run's trace begins at the cron tick. The window spread and the dequeue lag both appear inside the trace as elapsed time before anything happened.
N d6/RunPresenter.server.ts `queuedDuration = startedAt − createdAt`, and for a scheduled run `createdAt` is the nominal tick — so the queue time the run page shows includes the whole window spread. The presenter never reads `queueTimestamp` or…
N internal-packages/run-engine/src/engine/systems/dequeueSystem.ts now() − eligibleAtMs`, and for a scheduled run `eligibleAtMs` is the effective time — so this reports the real queue wait and excludes the spread, the opposite of what the run page shows for the same run. Emitted as a…
N d4/querySchemas.ts `queued_duration` measures `queued_at → started_at`, the…
N d12/dashboardAgentWatchRunChecks.ts The only consumer that treats the choice of timestamp as a…
N d1/resources.taskruns.$runParam.debug.ts The sole read path in the webapp that selects `queueTimestamp` for a human. No presenter, no run list and no public API returns it — `ApiRetrieveRunPresenter` exposes `createdAt` and `delayedUntil` only, and…
N d4/schedules.ts Any expression with more than five fields is rejected before…
N d13/route.tsx The edit page bounces a declarative schedule back to the…
N d14/schedules.server.ts Tri-state on purpose: PUT needs to tell 'hidden' (refuse…
N d15/schema.prisma Project-scoped, not environment-scoped: one row holds the cron, and the environments it runs in are its instances. Uniqueness is (projectId, deduplicationKey), which is what makes the SDK's create idempotent.
N internal-packages/database/prisma/migrations/20250206170153_drop_task_schedule_foreign_key_constraints_on_task_run/migration.sql Both foreign keys were dropped, and later 20250605220552, 20260401132332 and 20260522150206 dropped every index on the two columns. They are now unenforced, unindexed write-only ids in Postgres — which is why each of the…
N internal-packages/clickhouse/src/taskRuns.ts The queryable copy of the link.
N d16/package.json Every cron computation in the feature — validation, next occurrence, previous slot, the dashboard preview — is this one library. It is also what defines the accepted dialect, including the 'L' extension the docs…
N d17/worker.ts The wait between two occurrences is a delayed job in this…
N d2/triggerTask.server.ts The whole of run creation, reached only through the engine's…
N d12/platform.v3.server.ts The schedules entitlement comes from the external billing…
N d6/DevPresence.server.ts The heartbeat that decides whether a DEVELOPMENT schedule is allowed to fire. Nothing in this feature writes it.
N d18/api.ts create() idempotent for SDK callers.
N d18/schemas.ts The declarative half of the feature, carried on task…
N d3/workerCatalog.ts The Redis job payload, and the feature's only versioned wire…
N d3/types.ts The engine package has no dependency on the run system; it…
N d18/runEngine.ts Where this feature's output stops being a schedule fact and…
N d12/runsReplicationService.server.ts The second physical write of the link, and the one that…
> d10/index.ts d1/api.v1.schedules.ts REQUESTS
> d10/index.ts d1/api.v1.schedules.$scheduleId.ts REQUESTS
> d1/api.v1.schedules.ts d18/api.ts HANDLES
> d1/api.v1.schedules.$scheduleId.ts d14/schedules.server.ts
> d14/schedules.server.ts d15/schema.prisma READS
> d7/route.tsx d1/resources.orgs.$organizationSlug.projects.$projectParam.schedules.new.natural-language.tsx RENDERS
> d1/resources.orgs.$organizationSlug.projects.$projectParam.schedules.new.natural-language.tsx d4/humanToCron.server.ts
> d7/route.tsx d4/schedules.ts HANDLES
> d4/schedules.ts d18/schemas.ts DEPENDS_ON
> d1/api.v1.schedules.ts d2/upsertTaskSchedule.server.ts
> d1/api.v1.schedules.$scheduleId.ts d2/upsertTaskSchedule.server.ts
> d7/route.tsx d2/upsertTaskSchedule.server.ts
> d2/upsertTaskSchedule.server.ts d2/checkSchedule.server.ts
> d2/checkSchedule.server.ts d4/schedules.ts
> d2/checkSchedule.server.ts d2/resolveProjectScopedEnvironments.ts
> d2/resolveProjectScopedEnvironments.ts d2/checkSchedule.server.ts
> d2/checkSchedule.server.ts d12/platform.v3.server.ts DEPENDS_ON
> d2/checkSchedule.server.ts d15/schema.prisma READS
> d2/upsertTaskSchedule.server.ts d15/schema.prisma READS,WRITES
> d2/upsertTaskSchedule.server.ts d16/package.json DEPENDS_ON
> d2/upsertTaskSchedule.server.ts d4/scheduleWindow.server.ts
> d4/scheduleWindow.server.ts d3/scheduleTiming.ts
> d4/scheduleWindow.server.ts d15/schema.prisma WRITES
> d2/upsertTaskSchedule.server.ts d3/index.ts
> d2/upsertTaskSchedule.server.ts d5/calculateNextSchedule.server.ts
> d2/upsertTaskSchedule.server.ts d18/api.ts RETURNS
> d10/index.ts d18/schemas.ts EMITS
> d2/createBackgroundWorker.server.ts d18/schemas.ts READS
> d2/createBackgroundWorker.server.ts d2/checkSchedule.server.ts
> d2/createBackgroundWorker.server.ts d4/scheduleWindow.server.ts
> d2/createBackgroundWorker.server.ts d15/schema.prisma WRITES
> d2/createBackgroundWorker.server.ts d3/index.ts
> d3/index.ts d15/schema.prisma READS,WRITES
> d3/index.ts d3/scheduleTiming.ts
> d3/index.ts d3/scheduleCalculation.ts BRANCHES_TO
> d3/scheduleCalculation.ts d16/package.json DEPENDS_ON
> d3/scheduleCalculation.ts d3/scheduleTiming.ts
> d3/scheduleTiming.ts d15/schema.prisma READS
> d3/scheduleCalculation.ts d3/index.ts
> d3/index.ts d3/distributedScheduling.ts
> d3/index.ts d3/workerCatalog.ts DEPENDS_ON
> d3/index.ts d17/worker.ts DEPENDS_ON
> d4/scheduleEngine.server.ts d3/index.ts TRIGGERS
> d3/index.ts d4/scheduleEngine.server.ts
> d4/scheduleEngine.server.ts d6/DevPresence.server.ts DEPENDS_ON
> d3/index.ts d18/api.ts EMITS
> d3/index.ts d3/types.ts
> d3/types.ts d4/scheduleEngine.server.ts HANDLES
> d4/scheduleEngine.server.ts d2/triggerTask.server.ts
> d4/scheduleEngine.server.ts d15/schema.prisma WRITES
> d8/route.tsx d2/deleteTaskSchedule.server.ts
> d2/deleteTaskSchedule.server.ts d15/schema.prisma WRITES
> d8/route.tsx d2/setActiveOnTaskSchedule.server.ts
> d2/setActiveOnTaskSchedule.server.ts d15/schema.prisma WRITES
> d1/api.v1.schedules.$scheduleId.ts d15/schema.prisma WRITES
> d1/api.v1.schedules.$scheduleId.activate.ts d14/schedules.server.ts
> d1/api.v1.schedules.$scheduleId.activate.ts d15/schema.prisma WRITES
> d1/api.v1.schedules.$scheduleId.deactivate.ts d14/schedules.server.ts
> d1/api.v1.schedules.$scheduleId.deactivate.ts d15/schema.prisma WRITES
> d1/api.v1.schedules.$scheduleId.activate.ts d6/ViewSchedulePresenter.server.ts
> d1/api.v1.schedules.$scheduleId.deactivate.ts d6/ViewSchedulePresenter.server.ts
> d9/route.tsx d6/ScheduleListPresenter.server.ts
> d1/api.v1.schedules.ts d6/ScheduleListPresenter.server.ts
> d6/ScheduleListPresenter.server.ts d15/schema.prisma READS
> d6/ScheduleListPresenter.server.ts d2/checkSchedule.server.ts
> d6/ScheduleListPresenter.server.ts d12/platform.v3.server.ts DEPENDS_ON
> d6/ScheduleListPresenter.server.ts d5/calculateNextSchedule.server.ts
> d6/ScheduleListPresenter.server.ts d3/scheduleCalculation.ts
> d6/ScheduleListPresenter.server.ts d4/scheduleWindow.server.ts
> d1/api.v1.schedules.$scheduleId.ts d6/ViewSchedulePresenter.server.ts
> d8/route.tsx d6/ViewSchedulePresenter.server.ts
> d6/ViewSchedulePresenter.server.ts d15/schema.prisma READS
> d6/ViewSchedulePresenter.server.ts d5/calculateNextSchedule.server.ts
> d6/ViewSchedulePresenter.server.ts d18/api.ts RETURNS
> d9/route.tsx d6/EditSchedulePresenter.server.ts RENDERS
> d6/EditSchedulePresenter.server.ts d13/route.tsx BRANCHES_TO
> d6/EditSchedulePresenter.server.ts d15/schema.prisma READS
> d6/EditSchedulePresenter.server.ts d7/route.tsx RENDERS
> d1/admin.api.v1.environments.$environmentId.schedules.recover.ts d3/index.ts
L git grep -l -E "TaskScheduleInstance|taskScheduleInstance" -- 'apps/webapp/app/**/*.ts' 'apps/webapp/app/**/*.tsx' 'internal-packages/**/src/**/*.ts' ':!*.test.ts' :: files that read or write a TaskScheduleInstance
L git grep -l "registerNextTaskScheduleInstance" -- 'apps/**' 'internal-packages/**' ':!*.test.ts' ':!*.md' :: files that register a schedule's next occurrence with the engine
L git grep -l "UpsertTaskScheduleService" -- 'apps/webapp/app' :: places an imperative schedule can be created or edited
L git grep -l "CheckScheduleService" -- 'apps/webapp/app' :: files that use the schedule validation service or its quota count
L git grep -l "@internal/schedule-engine" -- 'apps/**/*.ts' 'internal-packages/**/*.ts' :: webapp files that import the schedule engine package
L git grep -l "resolveSchedule(" -- 'apps/webapp/app' :: places that turn a run's scheduleId back into a schedule
L git grep -l "schedule_id" -- 'apps/webapp/app' 'internal-packages/clickhouse' ':!*.test.ts' :: everything that declares, writes or queries the replicated schedule_id column

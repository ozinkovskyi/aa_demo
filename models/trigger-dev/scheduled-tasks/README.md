# Scheduled Tasks

Lets a project run a task on a cron schedule. A schedule is created through the dashboard, the public API or the SDK, validated and checked against the organisation's schedules entitlement, then persisted as one instance per environment. From then on the schedule engine repeatedly registers the next occurrence, waits for it, and triggers a run — re-registering the following occurrence each time.

`trigger.dev` at `c668b72c3` — re-checked when this was written: 130 references resolve, 114 anchors occur in the file named, 2 completeness claim(s) re-derived. Each element is located by a string to search for rather than a line number, so it stays findable as the code moves. Two things do not: the file lists under "Lists that are complete", and the fact that every file named still exists. If `git rev-parse --short HEAD` differs from above, treat those two as unchecked and the rest as still worth using.

## Entry points

Where execution begins, whether or not a person starts it.

- **action — POST /api/v1/schedules** — `apps/webapp/app/routes/api.v1.schedules.ts` — search `action`
- **action — new/edit schedule form submit** — `apps/webapp/app/routes/resources.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.new/route.tsx` — search `action`
- **schedules.create** — `packages/trigger-sdk/src/v3/schedules/index.ts` — search `create`
- **syncDeclarativeSchedules** — `apps/webapp/app/v3/services/createBackgroundWorker.server.ts` — search `syncDeclarativeSchedules`
- **ScheduleEngine.triggerScheduledTask** — `internal-packages/schedule-engine/src/engine/index.ts` — search `triggerScheduledTask`

## Shared across flows

The connective tissue, where a change reaches further than the process being worked on. Each one is located below, under "What a search will not give you".

| shared by | element | flows |
|---:|---|---|
| 6 flows | TaskSchedule | flow-upsert, flow-declarative-sync, flow-set-active, flow-delete, flow-recover, flow-read |
| 4 flows | TaskScheduleInstance | flow-upsert, flow-declarative-sync, flow-fire, flow-set-active |
| 4 flows | ScheduleEngine.registerNextTaskScheduleInstance | flow-upsert, flow-declarative-sync, flow-fire, flow-recover |
| 4 flows | @trigger.dev/database | flow-upsert, flow-declarative-sync, flow-fire, flow-delete |
| 3 flows | scheduleEngine | flow-upsert, flow-declarative-sync, flow-recover |
| 3 flows | getScheduleEnvVisibility | flow-set-active, flow-delete, flow-read |
| 2 flows | action — PUT/DELETE /api/v1/schedules/:id | flow-upsert, flow-delete |
| 2 flows | CheckScheduleService | flow-upsert, flow-declarative-sync |
| 2 flows | getTimezones | flow-upsert, flow-read |
| 2 flows | getLimit | flow-upsert, flow-entitlement |
| 2 flows | normalizeScheduleWindow | flow-upsert, flow-declarative-sync |
| 2 flows | ScheduleEngine.enqueueScheduledTask | flow-upsert, flow-fire |
| 2 flows | cronstrue | flow-upsert, flow-declarative-sync |
| 2 flows | createScheduleEngine | flow-upsert, flow-fire |
| 2 flows | @trigger.dev/redis-worker | flow-fire, flow-recover |
| 2 flows | ViewSchedulePresenter | flow-set-active, flow-read |
| 2 flows | action — single schedule page | flow-set-active, flow-delete |
| 2 flows | scheduleUniqWhereClause | flow-set-active, flow-delete |
| 2 flows | scheduleWhereClause | flow-delete, flow-read |

## Flows

**Creating or updating a schedule** `flow-upsert` — A person submits the schedule form, or an API/SDK client calls create or update
Leaves behind: TaskSchedule persisted; One TaskScheduleInstance per selected environment; Next occurrence registered with the engine.

**Syncing declarative schedules on deploy** `flow-declarative-sync` — A version deploys carrying schedules.task(...) declarations
Leaves behind: Declared schedules created or updated; Schedules no longer declared are removed; Next occurrence registered.

**Firing a scheduled run** `flow-fire` — The clock reaches a registered occurrence and the queue delivers the job
Leaves behind: A run is triggered for the task; The following occurrence is registered, which is what makes the schedule repeat.

**Activating or deactivating a schedule** `flow-set-active` — A person toggles the schedule, or an API/SDK client calls activate or deactivate
Leaves behind: Instance marked active or inactive; Next occurrence registered on activate, abandoned on deactivate.

**Deleting a schedule** `flow-delete` — A person deletes the schedule, or an API/SDK client calls delete
Leaves behind: TaskSchedule and its instances removed; No further occurrences fire.

**Recovering lost schedule instances** `flow-recover` — An operator calls the admin recovery endpoint for an environment
Leaves behind: Instances missing a registered occurrence are re-registered.

**Viewing schedules** `flow-read` — A person opens the schedules list, a schedule page, or calls the read API
Leaves behind: Schedules with their next run times rendered or returned.

**Raising the schedules entitlement** `flow-entitlement` — A person purchases the schedules add-on after hitting the limit
Leaves behind: Organisation's schedules limit raised, unblocking creation.

## Must not be broken

- **An environment id that does not belong to the authorized project must be rejected, never silently dropped from the list.**
  A silent drop would create a schedule that appears saved but quietly runs in fewer environments than the user asked for — a failure nobody sees until a run does not happen.
  *Source: code comment authored by a maintainer at apps/webapp/app/v3/services/checkSchedule.server.ts:99*
- **The exactScheduleTime field name in the schedule.triggerScheduledTask message must not be renamed.**
  Jobs enqueued before effective schedule times were introduced are still in flight in the queue; renaming the field would strand them.
  *Source: code comment authored by a maintainer at internal-packages/schedule-engine/src/engine/workerCatalog.ts:6*

## Tests

| Test | Covers |
|---|---|
| `apps/webapp/test/checkSchedule.test.ts` | CheckScheduleService, Every environment id belongs to the authorized project |
| `apps/webapp/test/deleteTaskSchedule.test.ts` | DeleteTaskScheduleService |
| `apps/webapp/test/setActiveOnTaskSchedule.test.ts` | SetActiveOnTaskScheduleService |
| `apps/webapp/test/calculateNextSchedule.test.ts` | calculateNextScheduledTimestampFromNow, previousScheduledTimestamp, nextScheduledTimestamps |
| `apps/webapp/test/scheduleWindow.test.ts` | normalizeScheduleWindow, formatScheduleWindow, calculateNextScheduleRunTimes, validateScheduleWindowSyntax |
| `apps/webapp/test/scheduleTimings.test.ts` | resolveScheduleTimings |
| `apps/webapp/test/schedules-api.e2e.full.test.ts` | action — POST /api/v1/schedules, loader — GET /api/v1/schedules, action — PUT/DELETE /api/v1/schedules/:id, loader — GET /api/v1/schedules/:id, action — POST /api/v1/schedules/:id/activate, action — POST /api/v1/schedules/:id/deactivate |
| `apps/webapp/test/schedulesPutEnvScoping.test.ts` | action — PUT/DELETE /api/v1/schedules/:id, Every environment id belongs to the authorized project |
| `apps/webapp/test/syncDeclarativeSchedules.test.ts` | syncDeclarativeSchedules |
| `internal-packages/schedule-engine/src/engine/scheduleCalculation.test.ts` | calculateNextNominalTimestamp, calculateNextSchedulableOccurrence |
| `internal-packages/schedule-engine/src/engine/scheduleTiming.test.ts` | validateScheduleWindow, resolveScheduleWindowMs, calculateEffectiveScheduleTime, calculateSchedulePhase, Schedule window is within allowed bounds |
| `internal-packages/schedule-engine/src/engine/workerCatalog.test.ts` | schedule.triggerScheduledTask |
| `internal-packages/schedule-engine/test/scheduleEngine.test.ts` | ScheduleEngine.registerNextTaskScheduleInstance, ScheduleEngine.triggerScheduledTask, ScheduleEngine.enqueueScheduledTask |
| `internal-packages/schedule-engine/test/scheduleRecovery.test.ts` | ScheduleEngine.recoverSchedulesInEnvironment, ScheduleEngine.recoverTaskScheduleInstance |
| `packages/core/src/v3/schemas/scheduleWindow.test.ts` | ScheduleWindow, parseScheduleWindow |
| `packages/trigger-sdk/src/v3/schedules/index.test.ts` | schedules.create, schedules.retrieve, schedules.list |

## Lists that are complete

Each list below was re-derived from the repository when this document was written, by running the command beside it and comparing. Searching for anything outside one of these lists will not find it — that is what the check establishes, and it is the reason not to go looking.

**All files that touch a TaskScheduleInstance** — TypeScript outside tests and outside the database package.

- `apps/webapp/app/presenters/v3/ScheduleListPresenter.server.ts`
- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`
- `apps/webapp/app/v3/services/upsertTaskSchedule.server.ts`
- `internal-packages/schedule-engine/src/engine/index.ts`

Re-derive with: `git grep -l TaskScheduleInstance -- ':(glob)**/*.ts' ':(glob)**/*.tsx' ':!*.test.*' ':!*/test/*' ':!internal-packages/database/**'`

**All files that use CheckScheduleService** — TypeScript outside tests and outside the database package.

- `apps/webapp/app/presenters/v3/LimitsPresenter.server.ts`
- `apps/webapp/app/presenters/v3/ScheduleListPresenter.server.ts`
- `apps/webapp/app/v3/services/checkSchedule.server.ts`
- `apps/webapp/app/v3/services/createBackgroundWorker.server.ts`
- `apps/webapp/app/v3/services/upsertTaskSchedule.server.ts`

Re-derive with: `git grep -l CheckScheduleService -- ':(glob)**/*.ts' ':(glob)**/*.tsx' ':!*.test.*' ':!*/test/*' ':!internal-packages/database/**'`

## What a search will not give you

`git grep -il -E 'schedule|cron'` returns 277 files in this repository, and 51 of the 57 this model declares were among them. So a file that search already finds, and that carries nothing beyond being found, is left out here rather than repeated. What remains is what the search misses, what the code does not say, and what a checked list contains.

**components**

`apps/webapp/app/routes/`

- action — POST /api/v1/schedules — `api.v1.schedules.ts` — search `action`
- action — admin schedule recovery — `admin.api.v1.environments.$environmentId.schedules.recover.ts` — search `action`
  Operator escape hatch: re-registers instances for an environment after they were lost.
- loader — GET /api/v1/timezones — `api.v1.timezones.ts` — search `loader`
  Serves the IANA list the SDK and the form offer. Belongs to the feature but carries no 'schedule' in its name, so a name search never reaches it.

`apps/webapp/app/routes/resources.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.new/`

- action — new/edit schedule form submit — `route.tsx` — search `action`

`apps/webapp/app/v3/services/`

- CheckScheduleService — `checkSchedule.server.ts` — search `CheckScheduleService`
  The gatekeeper. Every write path goes through it, and it is where all of the feature's conditions live.
- UpsertTaskScheduleService — `upsertTaskSchedule.server.ts` — search `UpsertTaskScheduleService`
- syncDeclarativeSchedules — `createBackgroundWorker.server.ts` — search `syncDeclarativeSchedules`
  The third way a schedule comes into existence: declared in code as schedules.task(...) and synced when a version deploys. Its callers are deployment code and name no schedules, so tracing schedule creation from the API or the dashboard never arrives here. It validates through CheckScheduleService but writes taskSchedule directly with Prisma instead of going through UpsertTaskScheduleService, so the feature has two independent write paths.
- CreateBackgroundWorkerService — `createBackgroundWorker.server.ts` — search `CreateBackgroundWorkerService`
- ChangeCurrentDeploymentService — `changeCurrentDeployment.server.ts` — search `ChangeCurrentDeploymentService`
  Promoting an already-built deployment re-syncs its declarative schedules, so a schedule can change without any deploy of new code.
- TriggerTaskService — `triggerTask.server.ts` — search `TriggerTaskService`
  Owned by Runs, not by this feature. Included because it is where a schedule stops being a schedule and becomes a run.

`apps/webapp/app/presenters/v3/`

- ScheduleListPresenter — `ScheduleListPresenter.server.ts` — search `ScheduleListPresenter`

`apps/webapp/app/v3/`

- scheduleEngine — `scheduleEngine.server.ts` — search `scheduleEngine`
  The webapp's single handle on the engine; every registration call goes through it.
- createScheduleEngine — `scheduleEngine.server.ts` — search `createScheduleEngine`
  Builds the engine and injects onTriggerScheduledTask. That callback is the bridge from a fired schedule to an actual run — without it the firing flow reaches the engine and stops.
- humanToCron — `humanToCron.server.ts` — search `humanToCron`
  Turns 'every monday at 9' into a cron expression via an LLM. Gated on OPENAI_API_KEY, so the field silently disappears when the key is unset.

`internal-packages/schedule-engine/src/engine/`

- ScheduleEngine.registerNextTaskScheduleInstance — `index.ts` — search `registerNextTaskScheduleInstance`
  Computes the next occurrence and enqueues the job that will fire it. Called on create, on activate, and again after every run — this is what makes the schedule repeat.
- ScheduleEngine.handleTriggerScheduledTaskJob — `index.ts` — search `handleTriggerScheduledTaskJob`
- ScheduleEngine.triggerScheduledTask — `index.ts` — search `triggerScheduledTask`
  Entered from the queue when a schedule's time arrives — never from a user action.
- ScheduleEngine.enqueueScheduledTask — `index.ts` — search `enqueueScheduledTask`
- ScheduleEngine.recoverSchedulesInEnvironment — `index.ts` — search `recoverSchedulesInEnvironment`
- ScheduleEngine.recoverTaskScheduleInstance — `index.ts` — search `recoverTaskScheduleInstance`
- calculateSchedulePhase — `scheduleTiming.ts` — search `calculateSchedulePhase`
  Spreads schedules that share a cron expression across the window so they do not all fire at once.

`packages/trigger-sdk/src/v3/schedules/`

- schedules.create — `index.ts` — search `create`

`apps/webapp/app/components/scheduled/`

- TimezoneList — `timezones.tsx` — search `TimezoneList`

`apps/webapp/app/services/`

- setSchedulesAddOn — `platform.v3.server.ts` — search `setSchedulesAddOn`
  Reaches the billing platform. Raising the entitlement happens outside this application, so the limit changes without anything in this feature being written to.
- requireAdminApiRequest — `personalAccessToken.server.ts` — search `requireAdminApiRequest`

**conditions**

`apps/webapp/app/v3/services/`

- Cron expression parses and has no seconds field — `checkSchedule.server.ts` — search `CronPattern.parse`
  Six-part expressions are rejected: schedules are minute-granular at finest.
- Timezone is a known IANA zone — `checkSchedule.server.ts` — search `Invalid IANA timezone`
- Schedule window syntax is valid — `checkSchedule.server.ts` — search `validateScheduleWindowSyntax`
- Target task exists in the project — `checkSchedule.server.ts` — search `backgroundWorkerTask.findFirst`
- Target task was declared with triggerSource SCHEDULED — `checkSchedule.server.ts` — search `task.triggerSource !== "SCHEDULED"`
  A schedule cannot point at an ordinary task; the task itself must opt in at declaration time.
- Every environment id belongs to the authorized project — `checkSchedule.server.ts` — search `resolveProjectScopedEnvironments`
  Foreign ids are rejected outright rather than silently dropped — a silent drop would produce a schedule that quietly runs nowhere.
- No target environment is an archived branch — `checkSchedule.server.ts` — search `archived branch`
- Organisation is under its schedules limit — `checkSchedule.server.ts` — search `getUsedSchedulesCount`
  The eligibility gate. Enforced only when creating — editing an existing schedule skips it, so an organisation already over its limit can still change what it has.
- User is a member of the organisation owning the project — `deleteTaskSchedule.server.ts` — search `User does not have access to the project`
  Checked in the service rather than the route, so every caller inherits it.
- Schedule is not DECLARATIVE — `deleteTaskSchedule.server.ts` — search `Cannot delete declarative schedules`
  A schedule that came from code cannot be deleted; the declaration must be removed and the project redeployed. The dashboard hides the delete control for these (ScheduleInspector.tsx:264), so this guard is the backstop for the public API, whose DELETE route has no such gate.

`internal-packages/schedule-engine/src/engine/`

- No job is already registered for the instance — `index.ts` — search `Job already exists for instance`
  Makes recovery idempotent: running it twice does not double-register an occurrence.

**state**

`internal-packages/database/prisma/`

- TaskSchedule — `schema.prisma` — search `TaskSchedule`
  The schedule itself — cron expression, timezone, window. One row per schedule, regardless of how many environments it targets.
- TaskScheduleInstance — `schema.prisma` — search `TaskScheduleInstance`
  One row per targeted environment, and the row the engine reads when firing. This is the only thing joining the management flows to the firing flow: nothing calls across that gap, the connection exists purely through this table.

**dependencies**

`apps/webapp/app/v3/services/`

- @trigger.dev/database — `checkSchedule.server.ts` — search `@trigger.dev/database`
  Evidence points at where the feature imports the dependency, not at the dependency's own source.
- cronstrue — `upsertTaskSchedule.server.ts` — search `cronstrue`
  Renders a cron expression as English for display; not used for any decision.
- resolveProjectScopedEnvironments — `resolveProjectScopedEnvironments.ts` — search `resolveProjectScopedEnvironments`

`internal-packages/schedule-engine/src/engine/`

- @trigger.dev/redis-worker — `index.ts` — search `@trigger.dev/redis-worker`
  The queue the engine enqueues occurrences into. Delivery guarantees of this worker are what decide whether a schedule can be missed or double-fired.

`apps/webapp/app/services/`

- getLimit — `platform.v3.server.ts` — search `getLimit`
  Billing-side entitlement lookup. The schedules limit is not a constant in this feature — it comes from the organisation's plan.

`apps/webapp/app/utils/`

- getTimezones — `timezones.server.ts` — search `getTimezones`

**contracts**

`apps/webapp/app/v3/`

- UpsertSchedule — `schedules.ts` — search `UpsertSchedule`
  Request body for create and update, shared by the public API routes and the dashboard form.

`packages/core/src/v3/schemas/`

- ScheduleObject — `api.ts` — search `ScheduleObject`
  Response shape returned by the public API and parsed by the SDK. Published SDK versions in the wild depend on it, so a change here breaks clients that were never rebuilt.

`internal-packages/schedule-engine/src/engine/`

- schedule.triggerScheduledTask — `workerCatalog.ts` — search `triggerScheduledTask`
  The queue message carrying a schedule from its registered time to the run that executes it. A contract with no HTTP surface — and the one that crosses time rather than a network.

**sideEffects**

`internal-packages/schedule-engine/src/engine/`

- Next occurrence enqueued on the worker — `index.ts` — search `this.worker.enqueueOnce(job)`
- A task run is created — `index.ts` — search `this.onTriggerScheduledTask(`
  Crosses out of this feature: the run itself belongs to Runs, and Scheduled Tasks only causes it to exist.

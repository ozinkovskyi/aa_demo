# Scheduled Tasks

Lets a project run a task on a cron schedule. A schedule is created through the dashboard, the public API or the SDK, validated and checked against the organisation's schedules entitlement, then persisted as one instance per environment. From then on the schedule engine repeatedly registers the next occurrence, waits for it, and triggers a run — re-registering the following occurrence each time.

`trigger.dev` at `c668b72c3` — re-checked when this was written: 130 references resolve, 93 symbols verified in range, 2 completeness claim(s) re-derived. None of it holds at any other commit: run `git rev-parse --short HEAD` first, and if it differs, trust the code over this document.

## Entry points

Where execution begins, whether or not a person starts it.

- **action — POST /api/v1/schedules** — `apps/webapp/app/routes/api.v1.schedules.ts:23-87`
- **action — new/edit schedule form submit** — `apps/webapp/app/routes/resources.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.new/route.tsx:69-142`
- **schedules.create** — `packages/trigger-sdk/src/v3/schedules/index.ts:120-147`
- **syncDeclarativeSchedules** — `apps/webapp/app/v3/services/createBackgroundWorker.server.ts:819-1011`
- **ScheduleEngine.triggerScheduledTask** — `internal-packages/schedule-engine/src/engine/index.ts:388-778`

## Shared across flows

The connective tissue, where a change reaches further than the process being worked on. Every element, shared or not, is listed with its source under "Where everything lives".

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

## Where everything lives

**components**

`apps/webapp/app/routes/`

- action — POST /api/v1/schedules — `api.v1.schedules.ts:23-87`
- loader — GET /api/v1/schedules — `api.v1.schedules.ts:89-143`
- action — PUT/DELETE /api/v1/schedules/:id — `api.v1.schedules.$scheduleId.ts:20-147`
- loader — GET /api/v1/schedules/:id — `api.v1.schedules.$scheduleId.ts:149-190`
- action — POST /api/v1/schedules/:id/activate — `api.v1.schedules.$scheduleId.activate.ts:14-79`
- action — POST /api/v1/schedules/:id/deactivate — `api.v1.schedules.$scheduleId.deactivate.ts:14-79`
- action — admin schedule recovery — `admin.api.v1.environments.$environmentId.schedules.recover.ts:12-40`
- action — natural language to cron — `resources.orgs.$organizationSlug.projects.$projectParam.schedules.new.natural-language.tsx:21-52`
- AIGeneratedCronField — `resources.orgs.$organizationSlug.projects.$projectParam.schedules.new.natural-language.tsx:58-125`
- action — purchase schedules add-on — `resources.orgs.$organizationSlug.schedules-addon.ts:23-79`
- loader — GET /api/v1/timezones — `api.v1.timezones.ts:11-28`
- PurchaseSchema — `resources.orgs.$organizationSlug.schedules-addon.ts:10-22`

`apps/webapp/app/routes/resources.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.new/`

- action — new/edit schedule form submit — `route.tsx:69-142`
- UpsertScheduleForm — `route.tsx:163-570`

`apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules._index/`

- loader — schedules index page — `route.tsx:14-22`

`apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.$scheduleParam/`

- loader — single schedule page — `route.tsx:26-56`
- action — single schedule page — `route.tsx:70-182`

`apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.new/`

- loader — new schedule page — `route.tsx:12-28`

`apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.schedules.edit.$scheduleParam/`

- loader — edit schedule page — `route.tsx:12-32`

`apps/webapp/app/routes/_app.orgs.$organizationSlug.projects.$projectParam.env.$envParam.tasks.scheduled.$taskParam/`

- loader — scheduled task page — `route.tsx:125-233`

`apps/webapp/app/v3/services/`

- CheckScheduleService — `checkSchedule.server.ts:19-157`
- UpsertTaskScheduleService — `upsertTaskSchedule.server.ts:33-291`
- DeleteTaskScheduleService — `deleteTaskSchedule.server.ts:10-54`
- SetActiveOnTaskScheduleService — `setActiveOnTaskSchedule.server.ts:11-58`
- SetSchedulesAddOnService — `setSchedulesAddOn.server.ts:24-102`
- syncDeclarativeSchedules — `createBackgroundWorker.server.ts:819-1011`
- CreateBackgroundWorkerService — `createBackgroundWorker.server.ts:50-320`
- CreateDeploymentBackgroundWorkerServiceV4 — `createDeploymentBackgroundWorkerV4.server.ts:24-346`
- ChangeCurrentDeploymentService — `changeCurrentDeployment.server.ts:18-229`
- TriggerTaskService — `triggerTask.server.ts:57-119`

`apps/webapp/app/presenters/v3/`

- ScheduleListPresenter — `ScheduleListPresenter.server.ts:53-362`
- EditSchedulePresenter — `EditSchedulePresenter.server.ts:26-164`
- ViewSchedulePresenter — `ViewSchedulePresenter.server.ts:19-190`

`apps/webapp/app/v3/`

- CronPattern — `schedules.ts:5-47`
- scheduleEngine — `scheduleEngine.server.ts:13-47`
- normalizeScheduleWindow — `scheduleWindow.server.ts:24-45`
- formatScheduleWindow — `scheduleWindow.server.ts:47-68`
- calculateNextScheduleRunTimes — `scheduleWindow.server.ts:70-121`
- validateScheduleWindowSyntax — `scheduleWindow.server.ts:123-139`
- resolveScheduleTimings — `scheduleTimings.server.ts:82-131`
- createScheduleEngine — `scheduleEngine.server.ts:49-154`
- humanToCron — `humanToCron.server.ts:17-90`

`apps/webapp/app/v3/utils/`

- calculateNextScheduledTimestampFromNow — `calculateNextSchedule.server.ts:3-5`
- previousScheduledTimestamp — `calculateNextSchedule.server.ts:25-37`
- nextScheduledTimestamps — `calculateNextSchedule.server.ts:43-62`

`apps/webapp/app/models/`

- scheduleUniqWhereClause — `schedules.server.ts:3-20`
- scheduleWhereClause — `schedules.server.ts:22-37`
- getScheduleEnvVisibility — `schedules.server.ts:64-82`

`internal-packages/schedule-engine/src/engine/`

- ScheduleEngine.registerNextTaskScheduleInstance — `index.ts:136-371`
- ScheduleEngine.handleTriggerScheduledTaskJob — `index.ts:373-383`
- ScheduleEngine.triggerScheduledTask — `index.ts:388-778`
- ScheduleEngine.enqueueScheduledTask — `index.ts:793-886`
- ScheduleEngine.recoverSchedulesInEnvironment — `index.ts:888-980`
- ScheduleEngine.recoverTaskScheduleInstance — `index.ts:982-1018`
- calculateDistributedExecutionTime — `distributedScheduling.ts:6-35`
- calculateNextNominalTimestamp — `scheduleCalculation.ts:8-14`
- calculateNextSchedulableOccurrence — `scheduleCalculation.ts:40-100`
- validateScheduleWindow — `scheduleTiming.ts:34-58`
- resolveScheduleWindowMs — `scheduleTiming.ts:60-77`
- calculateEffectiveScheduleTime — `scheduleTiming.ts:85-126`
- calculateSchedulePhase — `scheduleTiming.ts:129-145`
- ScheduleEngineOptions — `types.ts:1-95`

`packages/core/src/v3/schemas/`

- parseScheduleWindow — `scheduleWindow.ts:91-123`

`packages/trigger-sdk/src/v3/schedules/`

- schedules.task — `index.ts:74-108`
- schedules.create — `index.ts:120-147`
- schedules.retrieve — `index.ts:154-182`
- schedules.update — `index.ts:194-223`
- schedules.del — `index.ts:229-257`
- schedules.deactivate — `index.ts:263-291`
- schedules.activate — `index.ts:297-325`
- schedules.list — `index.ts:334-350`
- schedules.timezones — `index.ts:356-369`
- CreateScheduleOptions — `api.ts:1-23`

`apps/webapp/app/components/schedules/`

- ScheduleInspector — `ScheduleInspector.tsx:88-349`
- PurchaseSchedulesModal — `PurchaseSchedulesModal.tsx:40-295`
- ScheduleLimitActions — `ScheduleLimitActions.tsx:22-81`
- SchedulesUsageBar — `SchedulesUsageBar.tsx:21-94`

`apps/webapp/app/components/scheduled/`

- TimezoneList — `timezones.tsx:6-38`

`apps/webapp/app/components/runs/v3/`

- ScheduleListFilters — `ScheduleFilters.tsx:3-12`
- ScheduleTypeCombo — `ScheduleType.tsx:5-12`

`apps/webapp/app/assets/icons/`

- ScheduleIcon — `ScheduleIcon.tsx:4-6`

`internal-packages/schedule-engine/src/`

- schedule-engine index — `index.ts:1-24`

`apps/webapp/app/services/`

- setSchedulesAddOn — `platform.v3.server.ts:670-684`
- requireAdminApiRequest — `personalAccessToken.server.ts:226-226`

**conditions**

`apps/webapp/app/v3/services/`

- Cron expression parses and has no seconds field — `checkSchedule.server.ts:21-32`
- Timezone is a known IANA zone — `checkSchedule.server.ts:34-42`
- Schedule window syntax is valid — `checkSchedule.server.ts:44-47`
- Target task exists in the project — `checkSchedule.server.ts:50-67`
- Target task was declared with triggerSource SCHEDULED — `checkSchedule.server.ts:69-73`
- Every environment id belongs to the authorized project — `checkSchedule.server.ts:101-109`
- No target environment is an archived branch — `checkSchedule.server.ts:112-114`
- Organisation is under its schedules limit — `checkSchedule.server.ts:117-129`
- User is a member of the organisation owning the project — `deleteTaskSchedule.server.ts:13-29`
- Schedule exists in the project — `deleteTaskSchedule.server.ts:35-37`
- Schedule is not DECLARATIVE — `deleteTaskSchedule.server.ts:39-41`

`internal-packages/schedule-engine/src/engine/`

- Schedule window is within allowed bounds — `scheduleTiming.ts:34-58`
- No job is already registered for the instance — `index.ts:994-997`

`apps/webapp/app/routes/`

- Caller holds an admin personal access token — `admin.api.v1.environments.$environmentId.schedules.recover.ts:13-13`

**state**

`internal-packages/database/prisma/`

- TaskSchedule — `schema.prisma:2355-2402`
- TaskScheduleInstance — `schema.prisma:2416-2445`

**dependencies**

`apps/webapp/app/v3/services/`

- @trigger.dev/database — `checkSchedule.server.ts:8-8`
- cronstrue — `upsertTaskSchedule.server.ts:2-2`
- resolveProjectScopedEnvironments — `resolveProjectScopedEnvironments.ts:11-11`

`internal-packages/schedule-engine/src/engine/`

- @trigger.dev/redis-worker — `index.ts:5-5`

`apps/webapp/app/v3/`

- cron-parser — `schedules.ts:2-2`

`apps/webapp/app/services/`

- getLimit — `platform.v3.server.ts:422-431`

`apps/webapp/app/utils/`

- getTimezones — `timezones.server.ts:1-1`

**contracts**

`apps/webapp/app/v3/`

- UpsertSchedule — `schedules.ts:49-62`

`packages/core/src/v3/schemas/`

- ScheduleObject — `api.ts:1157-1180`
- ScheduleWindow — `scheduleWindow.ts:126-136`

`internal-packages/schedule-engine/src/engine/`

- schedule.triggerScheduledTask — `workerCatalog.ts:3-24`

**sideEffects**

`internal-packages/schedule-engine/src/engine/`

- Next occurrence enqueued on the worker — `index.ts:856-858`
- A task run is created — `index.ts:600-600`

`apps/webapp/app/v3/services/`

- Schedule and its instances removed — `deleteTaskSchedule.server.ts:43-43`

## What the code does not say

- **action — admin schedule recovery** — Operator escape hatch: re-registers instances for an environment after they were lost.
- **CheckScheduleService** — The gatekeeper. Every write path goes through it, and it is where all of the feature's conditions live.
- **syncDeclarativeSchedules** — The third way a schedule comes into existence: declared in code as schedules.task(...) and synced when a version deploys. None of its callers name schedules, so searching the repository for 'schedule' never surfaces this file. It validates through CheckScheduleService but writes taskSchedule directly with Prisma instead of going through UpsertTaskScheduleService, so the feature has two independent write paths.
- **ChangeCurrentDeploymentService** — Promoting an already-built deployment re-syncs its declarative schedules, so a schedule can change without any deploy of new code.
- **scheduleEngine** — The webapp's single handle on the engine; every registration call goes through it.
- **ScheduleEngine.registerNextTaskScheduleInstance** — Computes the next occurrence and enqueues the job that will fire it. Called on create, on activate, and again after every run — this is what makes the schedule repeat.
- **ScheduleEngine.triggerScheduledTask** — Entered from the queue when a schedule's time arrives — never from a user action.
- **calculateSchedulePhase** — Spreads schedules that share a cron expression across the window so they do not all fire at once.
- **loader — GET /api/v1/timezones** — Serves the IANA list the SDK and the form offer. Belongs to the feature but carries no 'schedule' in its name, so a name search never reaches it.
- **createScheduleEngine** — Builds the engine and injects onTriggerScheduledTask. That callback is the bridge from a fired schedule to an actual run — without it the firing flow reaches the engine and stops.
- **TriggerTaskService** — Owned by Runs, not by this feature. Included because it is where a schedule stops being a schedule and becomes a run.
- **humanToCron** — Turns 'every monday at 9' into a cron expression via an LLM. Gated on OPENAI_API_KEY, so the field silently disappears when the key is unset.
- **setSchedulesAddOn** — Reaches the billing platform. Raising the entitlement happens outside this application, so the limit changes without anything in this feature being written to.
- **Cron expression parses and has no seconds field** — Six-part expressions are rejected: schedules are minute-granular at finest.
- **Target task was declared with triggerSource SCHEDULED** — A schedule cannot point at an ordinary task; the task itself must opt in at declaration time.
- **Every environment id belongs to the authorized project** — Foreign ids are rejected outright rather than silently dropped — a silent drop would produce a schedule that quietly runs nowhere.
- **Organisation is under its schedules limit** — The eligibility gate. Enforced only when creating — editing an existing schedule skips it, so an organisation already over its limit can still change what it has.
- **User is a member of the organisation owning the project** — Checked in the service rather than the route, so every caller inherits it.
- **Schedule is not DECLARATIVE** — A schedule that came from code cannot be deleted; the declaration must be removed and the project redeployed. The dashboard hides the delete control for these (ScheduleInspector.tsx:264), so this guard is the backstop for the public API, whose DELETE route has no such gate.
- **No job is already registered for the instance** — Makes recovery idempotent: running it twice does not double-register an occurrence.
- **TaskSchedule** — The schedule itself — cron expression, timezone, window. One row per schedule, regardless of how many environments it targets.
- **TaskScheduleInstance** — One row per targeted environment, and the row the engine reads when firing. This is the only thing joining the management flows to the firing flow: nothing calls across that gap, the connection exists purely through this table.
- **@trigger.dev/database** — Evidence points at where the feature imports the dependency, not at the dependency's own source.
- **@trigger.dev/redis-worker** — The queue the engine enqueues occurrences into. Delivery guarantees of this worker are what decide whether a schedule can be missed or double-fired.
- **cronstrue** — Renders a cron expression as English for display; not used for any decision.
- **getLimit** — Billing-side entitlement lookup. The schedules limit is not a constant in this feature — it comes from the organisation's plan.
- **UpsertSchedule** — Request body for create and update, shared by the public API routes and the dashboard form.
- **ScheduleObject** — Response shape returned by the public API and parsed by the SDK. Published SDK versions in the wild depend on it, so a change here breaks clients that were never rebuilt.
- **schedule.triggerScheduledTask** — The queue message carrying a schedule from its registered time to the run that executes it. A contract with no HTTP surface — and the one that crosses time rather than a network.
- **A task run is created** — Crosses out of this feature: the run itself belongs to Runs, and Scheduled Tasks only causes it to exist.

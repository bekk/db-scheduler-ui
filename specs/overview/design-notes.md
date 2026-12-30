# Overview and task page: design notes

Why the Overview (`/overview`) and the task page (`/tasks/:taskName`) are built the way they are,
and the limits they work within. What the pages show is in the code; this file is for what the
code does not say. Open work is in `../future_features.md`.

Both pages and their endpoints sit behind `db-scheduler-ui.overview` (default off). The legacy
Scheduled and History pages, and their endpoints, are left unchanged until it becomes the default.

## Scale

A single task can have millions of executions, so nothing may load a task's full set, on the
server or in the browser:

- Lists are keyset-paged queries bounded by the page size.
- Counts come from db-scheduler's per-task summary (`getScheduledExecutionsSummaryByTask`, one
  `GROUP BY`), never from counting loaded rows.
- Group actions walk the database in batches.
- Nothing goes through `TaskLogic` or `Caching`, which load every execution and filter in Java.
  That is why the legacy drill-down (`/tasks/details`) was replaced rather than extended.

## Data model

- **Recurring** means the registered definition is a `RecurringTask`; only that type has one
  schedule for the whole task (`RecurringTaskWithPersistentSchedule` is per instance). Checking
  `taskInstance == "recurring"` would be wrong for persistent schedules and custom ids.
- **Dormant** rows are one-time/custom definitions with no executions. A recurring task is never
  dormant: one with no execution is broken, not idle.
- **Without task definitions** (a bare `SchedulerClient`), `recurring` is null and there are no
  dormant rows; nothing else degrades.
- **Status**, worst first: failing > running > scheduled > dormant. An instance is Running when
  picked, else Failed when `consecutiveFailures > 0`, else Scheduled; overdue when unpicked and
  its execution time has passed.
- **"Running for"** is `now − executionTime`. db-scheduler exposes no start time or heartbeat,
  so this is a proxy, right only when the execution was picked promptly. `version` is not
  exposed either.

## Paging (`GET /tasks/executions`)

- The cursor is db-scheduler's `ExecutionTimeAndId` encoded string, ordered by execution time
  then instance id, so rows sharing a time are neither skipped nor repeated. `from` starts the
  walk at a time; a cursor wins over it.
- **Always pass an explicit filter.** The one-argument `getScheduledExecutionsForTask(taskName)`
  narrows to `picked=false`, so a running execution would vanish from the list while it runs.
- **Overdue ordering trap.** `before(...)` alone switches db-scheduler's query to descending
  order. Overdue therefore always sends a lower bound too, which makes it an ascending range.
- **Index.** Paging one task in time order needs `(task_name, execution_time, task_instance)`.
  The stock schema lacks it; the README recommends it and the example apps add it.
- **Counts.** The summary has no overdue count and no count of executions due later, so the
  Overdue tab and "Run all upcoming" show no number. Both are upstream additions.
- **Task data** is deserialized lazily by db-scheduler, so one row whose class changed would fail
  the page; such a row shows a placeholder instead.

## Instance details (`GET /tasks/instance`)

- One execution by primary key, plus its log rows through `InstanceLogRepository` (one indexed
  query on `(task_name, task_instance)`, stack trace read only for the failure shown).
  `history` is null when `db-scheduler-ui.history` is off, so the client needs no flag.
- Without `id` it returns the task's only execution (409 for several, 404 for none).

## Instance actions

- **Own endpoints** (`/tasks/instance/reschedule`, `/tasks/instance/delete`) so the Scheduled
  page's `/tasks/rerun` and `/tasks/delete` keep their behaviour.
- **Stale check.** The client sends the execution time it showed. The server refuses with 409
  when the execution is running or its time differs, and 404 when it is gone; the page then
  refreshes instead of acting on something the user did not see. Times compare to the
  millisecond, since databases keep microseconds and clients may not send them back.
- **Not atomic.** The check and the update are separate statements: `tryReschedule` and `cancel`
  condition only on `picked`. Closing the gap needs an expected-time or version condition in
  db-scheduler.

## Group actions

- Batches of 500 in keyset order, one `tryReschedule` (an `UPDATE`) per execution, in one
  request. 1M executions take minutes; a proxy may time out first, so the UI treats 502/504 as
  "still running" (the server carries on).
- **Rerun all failed** reruns failing, unpicked executions whose last failure is before the
  click. The client's cutoff is clamped to the server's clock. A rerun clears the failure, so a
  rerun row leaves the walk's filter, and one that fails again has a later last failure: no
  execution is rerun twice. Filtering on execution time would not work, since a failure handler
  usually moves the execution to a later retry.
- **Run all upcoming** moves executions due later to now and leaves due ones alone (the
  scheduler runs them anyway). It walks forward from now, so a moved execution lands behind the
  walk. One the scheduler runs and reschedules ahead of the walk is skipped because its last
  success or failure is after the click.
- No lock spans the walk. A row picked or deleted meanwhile is skipped and not counted; a row
  that fails again between the batch read and its update is still rerun (not atomic, as above).

## UI decisions

- **Details expand inline under the row**, not in a drawer. A slide-over drawer shipped first;
  testing found it far from the row on wide screens, and the Overview confusing when
  one-instance rows opened a drawer while others opened a page. Every Overview row now opens the
  task page. A one-instance task opens with its row expanding after a short pause.
- **Filters are single-select.** The Overview's stat cards first AND-combined; picking Failing
  while another was on read as a bug, because the cards look like a one-of-N choice.
- **No Scheduled tab or stat.** Scheduled is the normal state; a count of it says nothing about
  whether something is wrong. Zero failing or running is shown muted, not in the alert colour.
- **Overview rows are alphabetical** in Recurring and One-time sections and never reorder by
  status, so a task stays where the operator last saw it.
- **State lives in the URL** (`filter`, `status`, `from`, `instance`, `autoRefresh`), so reload,
  Back and shared links restore the view. Opening a row pushes a history entry, so Back
  collapses it; closing pops that entry rather than pushing another.
- **While a row is open the list is not refetched**, so rows above it don't shift it or its
  buttons; its details and the counts keep refreshing.

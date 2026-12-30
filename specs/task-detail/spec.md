# Task detail — per-task instance list (implementation spec)

A page per task that lists its scheduled executions, filtered by status and paged through the
database, with the selected row expanding in place to the instance's details (the contents of
`../instance-panel/spec.md`, which first shipped as a side drawer).
It is the parent view the instance panel was always meant to have, and it replaces the legacy
`/scheduled/:taskName` drill-down for Overview users.

Builds on `../overview-tasks-table/spec.md` (status model, row wording) and
`../instance-panel/spec.md` (details, actions, history gating).

**Why inline, not a drawer:** user testing found the drawer far from the row on wide screens,
and the Overview confusing when one-instance rows opened a drawer while others opened a page.
Every Overview row now opens the task page, and details expand under their row.

## Who it is for

An **on-call operator triaging failures**: a task on the Overview is red, they click it and want
to see the failing instances first, open one, read the exception, and rerun. Checking a task's
backlog ("what is queued for the next hour?") is the secondary use and is served by the same
list.

## Scale

The page must stay usable when a single task has **millions of instances**. Assume nothing fits
in memory, on the server or in the browser:

- Every list request is a **keyset-paged query** bounded by the page size. No request loads a
  task's full execution set, and nothing goes through `TaskLogic` or `Caching`.
- Counts come from the per-task summary, never from counting loaded rows.
- The task-level actions (run all upcoming, rerun failed) walk the database in batches and never
  materialise the set.

This is why the legacy drill-down (`GET /tasks/details`, which loads every execution in the
system and pages in Java) is replaced rather than extended.

## db-scheduler version

Every tab is a seeked query, because the failure-state filter now exists in db-scheduler:
`ScheduledExecutionsFilter.withFailing(boolean)` (db-scheduler #971) is
`coalesce(consecutive_failures, 0) > 0` / `= 0`, matching the `failing_count` /
`scheduled_count` columns of `getScheduledExecutionsSummaryByTask()`. Tab counts therefore equal
tab contents.

This raises the minimum db-scheduler version to the first release that contains it, a 17.x
release. Bump `db-scheduler.version` and `db-scheduler-boot4.version` in the root pom, and the
minimum version in the README.

**17.x migration (first commit).** db-scheduler 17 starters no longer register a default
`DbSchedulerCustomizer` bean (`UPGRADING.md`, "Upgrading to 17.x"). They read an optional
`DbSchedulerOverrides` or the deprecated `DbSchedulerCustomizer` through `ObjectProvider`. Both of
our starters inject `DbSchedulerCustomizer` directly (`UiApiAutoConfiguration`,
`DbSchedulerUiLogAutoConfiguration`) to find the scheduler's data source, so an application with
neither bean fails at startup. Resolve the data source the way the db-scheduler starter does:
overrides, then customizer, then the application's `DataSource`. Both of them are optional. Do
this in both starters, with a test for each case: no bean, overrides only, customizer only.

**Index recommendation.** A per-task, time-ordered page is fast only with an index on
`(task_name, execution_time, task_instance)`. The stock schema has only the primary key
`(task_name, task_instance)` and a global `execution_time_idx`, so without it a page either sorts
all of the task's rows or walks other tasks' rows in the time index. Recommend it in this
project's README and release notes, and add it to the example-app schema. Existing deployments add
it by hand, like `stl_task_instance_idx` (`../future_features.md`). Recommending it in
db-scheduler's own schema files is a separate upstream change.

**Overdue count.** `TaskSummary` has no overdue count, so the Overdue tab ships without a badge.
Adding one is an upstream change for later.

## Navigation

- **Route:** `/tasks/:taskName`, registered only when `db-scheduler-ui.overview` is on, like
  `/overview`. The task name is `encodeURIComponent`-encoded in the path.
- **Query string** (all optional, all restored on reload and back/forward):

  | Param         | Meaning                                                              |
  |---------------|----------------------------------------------------------------------|
  | `status`      | `all` · `failing` · `running` · `overdue` · `scheduled`             |
  | `from`        | ISO instant; the list starts at this execution time                  |
  | `instance`    | the instance expanded in the list (ids may contain `/ : space`, so never in the path) |
  | `autoRefresh` | same param and default (off) as the Overview (`useAutoRefresh`)     |

- **From the Overview:** every row with instances navigates to `/tasks/:taskName`, replacing
  the old `/scheduled/:taskName` target. The whole row is clickable, with "Opens the task page"
  as a tooltip; the task name is the link keyboard and middle-click reach, and a chevron ends the
  row. Its Instances column shows the count and, when any fail, `· N failing` (`—` for a
  recurring task's single instance). Dormant rows (0 instances) stay non-clickable.
- **One-instance tasks:** the page shows the header and the single row only (no tabs, toolbar
  or paging). The row is shown closed, then opens after ~150 ms with its details already
  fetched, so the reader sees the page they landed on become the details. Collapsing it keeps
  it closed.
- **Breadcrumb:** `Overview / <taskName>`. It returns to the Overview with its own query string
  (filters, auto-refresh) intact: link with the previous location when there is one, otherwise
  plain `/overview`.
- The legacy **Scheduled** tab and `/scheduled/:taskName` remain unchanged until the overview
  flag becomes default-on. Retiring them is not part of this spec.

## Page structure

Sketch:

```
Overview / send-invoice-email
SEND-INVOICE-EMAIL                                                     Auto-refresh ( )
One-time
[1 204 311 ALL] [12 FAILING] [3 RUNNING] [– OVERDUE]
[→ Exact instance id] [Open]  [From: earliest ▾]                       [Group actions ▾]
INSTANCE                              STATUS       NEXT RUN       LAST RUN
OVERDUE · 40
invoice-2026-11-0088121               Failed ³     due 3m ago     failed 4 minutes ago   Details ⌄
[customerId 4411] [amount 100]        (task-data preview)
NEXT HOUR · 50
…
Showing 50 of 1 204 311   [Load 50 more]
View history for this task →                               (history=true only)
```

### Header

The task name, uppercase as on the Overview, with no status dot, and under it what kind of
task it is: "One-time", or "Recurring · every 5m" with the schedule when it is known. Next
and last run are left to the rows, and counts to the status cards. The wording helpers are
shared with the Overview (`utils/overviewWording.tsx`).

Source: the task's `OverviewTask` from `GET /tasks/overview`, under the same query key the Overview
uses. *(Builder's call: a single-task summary endpoint is a later optimisation; the all-tasks
summary is one `GROUP BY` and is already paid for by the Overview.)*

### Status tabs

The tabs are the Overview's stat cards (same look as the summary strip), single-select. As on the Overview, a card with a count of 0 is inert unless it is the current one (Overdue has no count and stays selectable). Each shows its count from the task summary; the header line above them only says what kind of task it is, so counts appear once.

| Tab       | Contents                                              | Filter                                        | Count           |
|-----------|-------------------------------------------------------|-----------------------------------------------|-----------------|
| All       | every execution                                       | none                                          | `instanceCount` |
| Failing   | not running, `consecutiveFailures > 0`                | `withPicked(false).withFailing(true)`         | `counts.failing`|
| Running   | picked                                                | `withPicked(true)`                            | `counts.running`|
| Overdue   | not running, execution time in the past               | `withPicked(false)` + `before(now)` + lower bound (see *Backend*) | none (see *db-scheduler version*) |

- Overdue **overlaps** Failing (a failed instance whose retry is due). That is intended: it
  answers "what should have run by now", not a partition.
- There is no **Scheduled** tab: scheduled is the normal state and mostly equals All. The
  server still accepts `status=scheduled`; the page drops it from the URL like any unknown value.
- **Default tab** when `status` is absent: **All**, matching the Overview row it came from.
  The default is not written into the URL.
- Switching tab keeps `from`; it resets the loaded pages.

### List

- **Layout:** content capped at ~78rem so the columns stay together on wide screens. The list is one bordered table with rule-divided rows and a light status label per row (the Overview uses the same labels); run times are plain text. One toolbar row holds go-to-instance, the Start-from control and, on the right, Group actions.
- **Time sections:** rows sit under headings computed from the loaded rows: one Running now and one Overdue section first (running rows usually have a past execution time, so in time order they sit among the overdue ones), then Next hour, Later today, Tomorrow and one per later day.
- **Columns:** instance id · status · next run · last run — the same on every tab. Every row has a status label; consecutive failures are a small count badge on its corner, as in the legacy list. Last run reads "failed 7 minutes ago" / "succeeded …", coloured, with no icon.
  - *Instance id:* full, monospace, wraps rather than being cut. Below it is a **one-line muted
    task-data preview**, only when task data is shown (`db-scheduler-ui.task-data`) and non-null.
    The server truncates it (≈100 chars of compact JSON); the full payload is in the expanded details.
    A preview that parses as a flat JSON object is shown as key/value chips (up to four);
    anything else, including a preview cut short, as one line of text.
  - *Status:* Failed / Running / Scheduled (per `../instance-panel/spec.md` §Status derivation).
  - *Next run / last run:* same rules and colours as the Overview columns: relative time,
    absolute time on hover, `running now`, overdue as `due 3m ago` in the warning colour,
    `never run`.
- **Order:** `execution_time` ascending, then `task_instance`, which is the database's keyset
  order. No sort controls.
- **Paging:** keyset, **50 per page**, a **Load 50 more** button beside `Showing X of Y`; when `next` is null the button goes and the line reads `All N shown`.
- **Start from:** a compact `From: earliest ▾` button opening forward presets `now`, `+1 hour`, `+6 hours`, `+1 day`, `+1 week` (most rows are in the future), backward ones `earliest`, `−1 day`, `−1 hour`, and the browser's own date-time field, to the second (its field order follows the browser's locale; a page cannot change it). The button and the empty state show the start time as `yyyy.mm.dd hh:mm:ss` (`earliest` clears
  `from`). It sets `from` and restarts the list at that execution time. It combines with every
  tab.
- **Go to instance:** an exact-id box, placeholder "Exact instance id" (db-scheduler can look
  an instance up but not search them). On submit it sets `?instance=<id>`; an id outside the
  loaded rows opens in a card above the list, and an unknown id says no scheduled instance has
  it and that ids must match exactly. No prefix or contains search.
- **Expanding:** clicking a row, or its **Details ⌄** button, expands the instance's details
  under it in the same card (animated open and closed); clicking again collapses it. One row is
  open at a time. The open row is scrolled into view. A click opens at once; the details are
  fetched when the pointer reaches the row, so they are usually loaded by then and the row
  opens at full height. Only the sole-instance auto-open waits briefly before opening.
  The details open with a small timeline: last success, last failure and next run as three
  points on a line: the two past ones in time order, one that never happened first (solid
  line), then a dashed line to the next run. The next run is marked overdue only after a
  5-second grace, matching the row's "due now".
  Each point has its label ("Last failure · 3 in a row"), the relative time and, lighter, the
  exact time; a missing one is a dashed dot reading "never". A running instance's third point
  is "Running on <host>".
  Escape collapses the open row, unless a dialog, menu or popover above it takes the key.
  With reduced motion requested, rows open and close without animating.
- **History** (`?instance=`): opening a row pushes a history entry, so Back collapses it;
  switching to another row replaces that entry; collapsing pops it rather than pushing a new
  one, so Back afterwards leaves the page. A row open on arrival (reload, shared link)
  collapses by replacing the entry.
- **Empty states:** an empty tab gets one muted line ("No failing instances"); with a start time set it says so and offers a way back ("No instances from 25 Nov, 21:19 on · show from the earliest"). If the task no
  longer has executions and is not registered, show "No scheduled instances for this task" with
  a link back to the Overview.

### History link

With `history=true`, a **`View history for this task →`** link opens the History page filtered
by task name, the same way the details' `View full history →` does. A task-level history
section is **not** part of this spec; decide that once the page is in use.

## Actions

### Group actions (task level)

A **`Group actions ▾`** menu at the right of the toolbar, hidden when `read-only=true`. Each item
names its scope (and its count where the summary has one), opens a confirmation, and acts on every matching instance of the task,
not only the loaded rows. An item with nothing to act on stays visible but disabled. More can
join later (e.g. delete all).

- **`Run all upcoming now…`**. Moves every instance that is due later and not running to now
  (`POST /tasks/runAll`). Instances already due are left as they are; the scheduler runs them
  anyway. No count: db-scheduler's task summary does not count instances due later. The toast
  says how many were moved. Disabled when every instance is running.
- **`Rerun all N failed…`**, below.

While an action runs, the menu is replaced by its name, a running clock and an indeterminate
progress bar; a large task can take minutes in one request. A 502/504 from a proxy that gave up
waiting is shown as "still running" (the server carries on) rather than as a failure.

### Instance actions

In the expanded details: **Rerun now**, **Change time…** (a popover with the browser's
date-time field to the second, prefilled with the current execution time) and **Delete**.

They use their own endpoints, `POST /tasks/instance/reschedule` (with `executionTime`, or now
when left out) and `POST /tasks/instance/delete`, so the Scheduled page's `/tasks/rerun` and
`/tasks/delete` stay as they were. Both take the execution time the details show as a required
`expectedExecutionTime`. The server refuses with **409** when the execution is running or its
execution time differs, i.e. it has run, failed or been rescheduled since the user looked at it
(compared to the millisecond, since a client may not send back the database's microseconds).
It answers 404 when the execution is gone; the details then say so and refresh instead of acting. The check and
the update are separate statements, since db-scheduler's `tryReschedule` and `cancel` only
condition on `picked`; making it atomic needs an expected-time condition in db-scheduler.

### Rerun all failed

- Menu item **`Rerun all N failed…`**, where N is `counts.failing`. The label names the scope.
  Disabled when N = 0.
- The confirm dialog says it targets **every failing instance of the task, not only the loaded
  rows**, and that a rerun **resets each instance's failure count and last-failure time**.
- **No eternal loop.** The client sends the moment the dialog was confirmed as `cutoff`. The
  server reruns only instances that are failing, not picked, **and whose `last_failure` is
  before the cutoff**. An instance that fails again after the rerun has a later
  `last_failure`, so this action never picks it up a second time. (Not `execution_time`: a
  failure handler usually moves a failed execution to a *later* retry, so filtering on
  execution time would skip most failing instances.)
- It applies to the whole task regardless of the active tab or `from`.
- The response returns how many instances were rescheduled (some may have been picked or
  finished meanwhile). Toast it, then refetch the summary and the list.

### Per instance

**Rerun now** in the details gets the same reset-warning copy as Rerun all failed.

## Backend

### `GET /db-scheduler-api/tasks/executions`

New controller method next to `/tasks/instance`, gated by the overview flag.

```
?taskName=<required>&status=all|failing|running|overdue|scheduled&after=<cursor>&from=<instant>&limit=50

ExecutionPage {
  items: ExecutionRow[]
  next:  string | null     // ExecutionTimeAndId.toEncodedString() of the last item; null = no more
}
ExecutionRow {
  taskInstance, status (FAILED|RUNNING|SCHEDULED), executionTime, picked, pickedBy,
  lastSuccess, lastFailure, consecutiveFailures,
  taskDataPreview: string | null      // truncated compact JSON; null when hidden or absent
}
```

- `getScheduledExecutionsForTask(taskName, Object.class, filter)` with the filter **always
  built explicitly** (the single-argument overload hides picked rows) and `limit(limit + 1)` to
  detect a further page.
- **Cursor:** `after` is db-scheduler's `ExecutionTimeAndId` encoded string, passed through
  as-is. `from` without a cursor becomes `after(new ExecutionTimeAndId(from, ""))`. A cursor wins
  over `from`.
- **Overdue ordering trap:** in db-scheduler `before(...)` used alone switches the query to
  descending order. Overdue therefore always sends a lower bound as well:
  `after(cursor ?? from ?? <epoch sentinel>)` together with `before(now, "")`, which runs as an
  ascending range.
- `limit` is clamped server-side (≤ 200).
- `status` derivation and the `showTaskData` rule reuse `InstanceService`'s logic. Share it,
  don't copy it.

### `POST /db-scheduler-api/tasks/runAll`

```
?taskName=<required>   →   { rescheduled: int }
```

Same walk as `rerunFailed` (both in `GroupRescheduler`), over `withPicked(false)`, but starting
at now rather than at the beginning: every execution due later and not running is moved to now
through `tryReschedule`. A moved execution lands behind the walk and is not read again. The
scheduler may run one and give it a next time ahead of the walk, so executions whose last
success or failure is at or after the call's start are skipped. Absent under `read-only=true`.

### `POST /db-scheduler-api/tasks/rerunFailed`

On `ExecutionAdminController`, which is absent under `read-only=true`.

```
?taskName=<required>&cutoff=<instant, required>   →   { rescheduled: int }
```

Pages `withPicked(false).withFailing(true)` in ascending batches (e.g. 500), keeping rows whose
`last_failure` is before the cutoff. Each goes through `tryReschedule(instance, rerunAt)`, with
`rerunAt` taken once per call. The client's cutoff is clamped to `rerunAt`, so a client clock
running ahead of the server cannot let one call rerun an execution that failed again meanwhile.
`tryReschedule` skips rows picked or gone meanwhile; it returns false rather than throwing. A rerun clears the failure state, so a rescheduled row no longer matches the
filter and the walk does not meet it again. The legacy `/tasks/rerunGroup` stays untouched for the Scheduled page.

### `/tasks/instance`

Unchanged contract. The task page always sends `id`; without it the endpoint still returns a
task's only execution (409 when there are several, 404 when there are none).

## Frontend pieces

- `TaskPage` (route component), `useTaskExecutions` (`useInfiniteQuery` keyed on taskName,
  status, from), and `useTaskPageParams` (the query-string round trip, styled like
  `useOverviewFilters`; the `instance` param goes through `usePanelParam` for the history
  behaviour above).
- `components/task/`: `ExecutionTable` (sections, rows, the open row), `StatusTabs`,
  `StartFromControl`, `GoToInstance`, `GroupActions`.
- `InstanceDetails` / `InstanceTimeline` (`components/overview/`) and `useInstanceDetail`,
  which looks an instance up by id.
- The shared Overview wording helpers mentioned under *Header*.
- **Auto-refresh**, when on, refetches the summary and the loaded pages on the Overview's
  interval. *(Builder's call how much of the infinite query to refetch; at minimum the first
  page and the counts.)*
  While a row is open the list is not refetched, so the open row and its actions don't move
  as rows above it come and go; its details and the counts keep refreshing.

## Degradation

- **`read-only=true`:** no Group actions menu, no instance actions.
- **`history=false`:** no history link; details behave as today.
- **Task data hidden:** no preview line.
- **No task definitions** (SchedulerClient-only): unaffected. The page needs only the
  executions and the summary.
- **Overview flag off:** route and endpoints absent (404), covered by a targeted test like the
  existing ones.

## Tests

- Endpoint: each status against an H2 fixture with mixed states; keyset continuity (no row
  skipped or duplicated across pages, including equal `execution_time`); `from`; the Overdue
  ascending range; `limit` clamp; preview truncation and hiding; picked rows present in All and
  Running.
- `rerunFailed`: only failing, unpicked, last failure before the cutoff, including failures
  waiting for a later retry; an instance rerun during the call is
  not rerun twice; the read-only context has no endpoint.
- `runAll`: only unpicked executions due later; overdue ones untouched; each read once; one that
  ran since the call started is skipped.
- Instance actions: unchanged → done; moved, running → 409; gone → 404; an expected time in
  milliseconds matches one stored in microseconds.
- Unreadable task data shows a placeholder instead of failing the page.
- Smoke tests in `example-app` for the endpoints; flag-off test.
- Example data: `example-app` needs a task with enough instances (hundreds, a handful failing,
  some overdue) to exercise paging and every tab.

## Out of scope

- Retiring `/scheduled/:taskName`, `/tasks/details` or `/tasks/rerunGroup`.
- A task-level history section, run sparkline or grouping failures by exception.
- Prefix/contains instance search, sort controls, multi-select and bulk delete.
- The paused/deactivated state (db-scheduler master, unreleased).
- A choice of whether Rerun all failed resets failure counts.

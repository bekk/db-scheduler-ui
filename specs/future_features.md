# Overview: open work

Things still to do for the Overview and task page: bugs, traps and cleanups we owe. Why the pages
are built as they are is in `overview/design-notes.md`; decisions belong there, not here.

## Before the Overview becomes the default

- **Too-old db-scheduler stops the host application from starting.** The published pom only
  suggests a db-scheduler version, and Maven lets an application's own version win. With an
  older db-scheduler and `overview=true`, Spring fails creating `OverviewService` with
  `NoClassDefFoundError: …/TaskSummary`, which names no version (`overview=false` starts fine).
  Add a check in both starters' `UiApiAutoConfiguration`: when the overview is on and the
  required API (`TaskSummary`, `ScheduledExecutionsFilter.withFailing`) is missing, fail with
  "requires db-scheduler ≥ 17.3.0", or log it and leave the Overview off.
- **Existing deployments need the new indexes by hand.** `stl_task_instance_idx` (log table) and
  `(task_name, execution_time, task_instance)` (scheduled tasks) are in the initial schemas and
  example migrations, but nothing adds them to an existing database. Release notes.
- **Retire the legacy endpoints** once nothing calls them. Their replacements must not inherit
  two flaws: `GET /logs/all` maps `asc=true` to `id desc` (`LogLogic`), and `/tasks/details`
  loads every execution and filters in Java.

## Features

- **Last error on failing rows.** A one-line exception message under each failing row in the
  task page's list, so the Failing tab shows whether failures share a cause without opening
  each row. Needs `history=true` (the message is in the log table): one extra query per page
  for the latest failed log row of each failing instance on it, on the
  `(task_name, task_instance)` index, and an `exceptionMessage` on `ExecutionRow`. Behind a
  config option so it can be turned off, e.g. where the extra query or showing exception text
  in the list is unwanted.

## Bugs

- **401 redirects ignore `CONTEXT_PATH`.** Every frontend service sends an expired session to
  `/db-scheduler`, a 404 behind a UI prefix. Fix all services together with one shared helper.
- **Task names with `/` or `%` in `/tasks/:taskName`.** A reload or shared link with `/` gets a
  400 (Tomcat and Spring Security reject `%2F`), and react-router 6.15 decodes the path twice, so
  `a%20b` opens as `a b`. The legacy `/scheduled/:taskName` has the same flaw. Upgrade
  react-router (≥ 6.22 decodes per segment) or move the name to the query string.
- **Narrow screens scroll sideways.** The header bar is wider than a phone screen on every page.

## Needs a db-scheduler change

- **Conditional reschedule.** `tryReschedule` and `cancel` condition only on `picked`. An
  expected execution time or version would make the instance actions' stale check atomic, and
  stop Rerun all failed from overwriting a reschedule or retry made between its batch read and
  the update.
- **Overdue and due-later counts** in the per-task summary, for the Overdue tab and "Run all
  upcoming".

## Performance

- **Legacy log filters cannot use their indexes.** `QueryUtils.logSearchCondition` filters with
  `LOWER(task_name) = LOWER(:term)`, which a plain index cannot seek, so the History page's
  task and instance filters scan the log table. When `/logs/all` is replaced, compare the
  columns directly (case-sensitive; autocomplete the name from `/tasks/overview` so users
  needn't type it exactly), or use functional indexes or a case-insensitive collation.
- **Auto-refresh refetches every loaded page.** Refetch only the first page and the counts.

## Cleanups

- **Share one `JdbcCustomization`** between `JdbcLogRepository` and `InstanceLogRepository`; each
  probes the dialect and logs the UTC warning on its own today.
- **Dead `lastHeartbeat` and `version` on `TaskModel`.** db-scheduler exposes neither; remove both.

## Licensing

- **Third-party notices for the bundled frontend.** The jar ships ~196 npm packages (MIT, BSD-3,
  ISC, 0BSD) without their notices. Generate a `THIRD-PARTY.txt` from `pnpm licenses list
  --json` in the existing `exec-maven-plugin` step.
- **Rewrite the Snowflake id generator** (`ui/log/jdbc/Snowflake.java`), adapted from an outside
  implementation. Keep the bit layout (43 epoch / 10 node / 10 sequence bits, 2020-01-01 epoch):
  stored ids are ordered and paged on.

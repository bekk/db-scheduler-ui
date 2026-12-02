/*
 * Copyright (C) Bekk
 *
 * <p>Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file
 * except in compliance with the License. You may obtain a copy of the License at
 *
 * <p>http://www.apache.org/licenses/LICENSE-2.0
 *
 * <p>Unless required by applicable law or agreed to in writing, software distributed under the
 * License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either
 * express or implied. See the License for the specific language governing permissions and
 * limitations under the License.
 */
package no.bekk.dbscheduler.ui.service;

import com.github.kagkarlsson.scheduler.ExecutionTimeAndId;
import com.github.kagkarlsson.scheduler.ScheduledExecution;
import com.github.kagkarlsson.scheduler.ScheduledExecutionsFilter;
import com.github.kagkarlsson.scheduler.SchedulerClient;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.function.Predicate;
import java.util.function.Supplier;

/**
 * Reschedules many of a task's executions to now, batch by batch, without loading them all.
 * Executions picked or removed in the meantime are skipped.
 *
 * <p>Rescheduling moves an execution to now. The walk covers executions after now first, then those
 * before it, so a moved execution is behind the first walk and outside the second and is not met
 * again.
 */
public class GroupRescheduler {

  public static final int DEFAULT_BATCH_SIZE = 500;

  private final SchedulerClient scheduler;
  private final Clock clock;
  private final int batchSize;

  public GroupRescheduler(SchedulerClient scheduler, Clock clock, int batchSize) {
    this.scheduler = scheduler;
    this.clock = clock;
    this.batchSize = batchSize;
  }

  /**
   * Reruns failing executions whose last failure is before the cutoff. An execution that fails
   * again gets a later last failure, so one call never reruns it twice.
   *
   * @return how many executions were rescheduled
   */
  public int rerunFailed(String taskName, Instant requestedCutoff) {
    Instant rerunAt = now();
    // The cutoff comes from the client's clock; never let it reach past this server's now, or a
    // fast client clock would let one call rerun an execution that failed again meanwhile.
    Instant cutoff = requestedCutoff.isAfter(rerunAt) ? rerunAt : requestedCutoff;
    return rescheduleAll(
        taskName,
        () -> ScheduledExecutionsFilter.all().withPicked(false).withFailing(true),
        rerunAt,
        execution ->
            execution.getLastFailure() != null && execution.getLastFailure().isBefore(cutoff));
  }

  /**
   * Runs every execution of the task that is not running now.
   *
   * @return how many executions were rescheduled
   */
  public int runAllNow(String taskName) {
    Instant runAt = now();
    // One that ran since this call moved it, e.g. a recurring execution's next occurrence, has
    // already run once for it.
    return rescheduleAll(
        taskName,
        () -> ScheduledExecutionsFilter.all().withPicked(false),
        runAt,
        execution -> !ranSince(execution, runAt));
  }

  // Milliseconds: the database may keep less precision than the clock, and moved executions are
  // recognised by an exact match with this time.
  private Instant now() {
    return clock.instant().truncatedTo(ChronoUnit.MILLIS);
  }

  private static boolean ranSince(ScheduledExecution<Object> execution, Instant since) {
    return notBefore(execution.getLastSuccess(), since)
        || notBefore(execution.getLastFailure(), since);
  }

  private static boolean notBefore(Instant time, Instant since) {
    return time != null && !time.isBefore(since);
  }

  private int rescheduleAll(
      String taskName,
      Supplier<ScheduledExecutionsFilter> filter,
      Instant runAt,
      Predicate<ScheduledExecution<Object>> eligible) {
    ExecutionTimeAndId at = new ExecutionTimeAndId(runAt, "");
    return walk(taskName, filter.get(), at, null, runAt, eligible)
        + walk(taskName, filter.get(), ExecutionPager.START, at, runAt, eligible);
  }

  /** Reschedules eligible executions after {@code from}, and before {@code until} if given. */
  private int walk(
      String taskName,
      ScheduledExecutionsFilter filter,
      ExecutionTimeAndId from,
      ExecutionTimeAndId until,
      Instant runAt,
      Predicate<ScheduledExecution<Object>> eligible) {
    if (until != null) {
      filter.before(until);
    }
    ExecutionTimeAndId after = from;
    int rescheduled = 0;

    while (true) {
      List<ScheduledExecution<Object>> batch =
          scheduler.getScheduledExecutionsForTask(
              taskName, Object.class, filter.after(after).limit(batchSize));
      for (ScheduledExecution<Object> execution : batch) {
        // Already at now, e.g. moved by this call; nothing to do.
        boolean alreadyMoved = execution.getExecutionTime().equals(runAt);
        if (!alreadyMoved
            && eligible.test(execution)
            && scheduler.tryReschedule(execution.getTaskInstance(), runAt)) {
          rescheduled++;
        }
      }
      if (batch.size() < batchSize) {
        return rescheduled;
      }
      after = ExecutionTimeAndId.from(batch.get(batch.size() - 1));
    }
  }
}

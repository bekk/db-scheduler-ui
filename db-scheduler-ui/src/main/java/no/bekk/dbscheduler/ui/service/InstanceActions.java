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

import com.github.kagkarlsson.scheduler.ScheduledExecution;
import com.github.kagkarlsson.scheduler.SchedulerClient;
import com.github.kagkarlsson.scheduler.exceptions.TaskInstanceCurrentlyExecutingException;
import com.github.kagkarlsson.scheduler.exceptions.TaskInstanceNotFoundException;
import com.github.kagkarlsson.scheduler.task.TaskInstanceId;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/**
 * The task page's actions on one execution. Each takes the execution time the page showed and is
 * refused with 409 Conflict when the execution has changed since: it ran, failed, was rescheduled
 * or is running now. 404 when it no longer exists.
 *
 * <p>The check and db-scheduler's update are separate statements, as {@code tryReschedule} and
 * {@code cancel} only condition on the execution not being picked.
 */
public class InstanceActions {

  private final SchedulerClient scheduler;
  private final Clock clock;

  public InstanceActions(SchedulerClient scheduler, Clock clock) {
    this.scheduler = scheduler;
    this.clock = clock;
  }

  /**
   * @param newExecutionTime when to run it; now when null
   */
  public void reschedule(
      String taskName, String id, Instant expectedExecutionTime, Instant newExecutionTime) {
    TaskInstanceId instance = TaskInstanceId.of(taskName, id);
    requireUnchanged(instance, expectedExecutionTime);
    Instant runAt = newExecutionTime != null ? newExecutionTime : clock.instant();
    if (!scheduler.tryReschedule(instance, runAt)) {
      // Picked or removed between the check and the update.
      throw changed();
    }
  }

  public void delete(String taskName, String id, Instant expectedExecutionTime) {
    TaskInstanceId instance = TaskInstanceId.of(taskName, id);
    requireUnchanged(instance, expectedExecutionTime);
    try {
      scheduler.cancel(instance);
    } catch (TaskInstanceCurrentlyExecutingException | TaskInstanceNotFoundException e) {
      throw changed();
    }
  }

  private void requireUnchanged(TaskInstanceId instance, Instant expectedExecutionTime) {
    ScheduledExecution<Object> execution =
        scheduler
            .getScheduledExecution(instance)
            .orElseThrow(
                () ->
                    new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "The execution no longer exists"));
    // Milliseconds: the database may keep microseconds, which a client may not send back.
    if (execution.isPicked()
        || !execution
            .getExecutionTime()
            .truncatedTo(ChronoUnit.MILLIS)
            .equals(expectedExecutionTime.truncatedTo(ChronoUnit.MILLIS))) {
      throw changed();
    }
  }

  private static ResponseStatusException changed() {
    return new ResponseStatusException(
        HttpStatus.CONFLICT, "The execution has changed since it was loaded");
  }
}

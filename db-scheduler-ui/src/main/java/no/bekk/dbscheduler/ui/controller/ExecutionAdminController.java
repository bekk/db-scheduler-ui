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
package no.bekk.dbscheduler.ui.controller;

import java.time.Instant;
import no.bekk.dbscheduler.ui.model.RescheduledResponse;
import no.bekk.dbscheduler.ui.service.GroupRescheduler;
import no.bekk.dbscheduler.ui.service.InstanceActions;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Task-page actions that change executions; absent in read-only mode. */
@RestController
@CrossOrigin
@RequestMapping("/db-scheduler-api/tasks")
public class ExecutionAdminController {

  private final GroupRescheduler groupRescheduler;
  private final InstanceActions instanceActions;

  public ExecutionAdminController(
      GroupRescheduler groupRescheduler, InstanceActions instanceActions) {
    this.groupRescheduler = groupRescheduler;
    this.instanceActions = instanceActions;
  }

  /**
   * @param cutoff only executions whose last failure is before this are rerun; the client sends the
   *     moment the user confirmed
   */
  @PostMapping("/rerunFailed")
  public RescheduledResponse rerunFailed(
      @RequestParam String taskName, @RequestParam Instant cutoff) {
    return new RescheduledResponse(groupRescheduler.rerunFailed(taskName, cutoff));
  }

  /** Runs every execution of the task that is not running now. */
  @PostMapping("/runAll")
  public RescheduledResponse runAll(@RequestParam String taskName) {
    return new RescheduledResponse(groupRescheduler.runAllNow(taskName));
  }

  /**
   * Moves one execution to {@code executionTime}, or to now when it is left out. 409 when it has
   * changed since the client showed {@code expectedExecutionTime}.
   */
  @PostMapping("/instance/reschedule")
  public void rescheduleInstance(
      @RequestParam String taskName,
      @RequestParam String id,
      @RequestParam Instant expectedExecutionTime,
      @RequestParam(required = false) Instant executionTime) {
    instanceActions.reschedule(taskName, id, expectedExecutionTime, executionTime);
  }

  /** Deletes one execution. 409 when it has changed since the client showed it. */
  @PostMapping("/instance/delete")
  public void deleteInstance(
      @RequestParam String taskName,
      @RequestParam String id,
      @RequestParam Instant expectedExecutionTime) {
    instanceActions.delete(taskName, id, expectedExecutionTime);
  }
}

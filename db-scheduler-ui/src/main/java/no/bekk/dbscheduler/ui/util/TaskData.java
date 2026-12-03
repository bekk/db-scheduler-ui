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
package no.bekk.dbscheduler.ui.util;

import com.github.kagkarlsson.scheduler.ScheduledExecution;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Reads an execution's task data for display. */
public final class TaskData {

  /** Shown in place of task data that cannot be deserialized, e.g. after its class changed. */
  public static final String UNREADABLE = "(task data could not be deserialized)";

  private static final Logger LOG = LoggerFactory.getLogger(TaskData.class);

  private TaskData() {}

  /**
   * The deserialized task data, or {@link #UNREADABLE}. db-scheduler deserializes on first access,
   * so one unreadable execution would otherwise fail every list it is in.
   */
  public static Object read(ScheduledExecution<?> execution) {
    try {
      return execution.getData();
    } catch (RuntimeException e) {
      LOG.debug("Could not deserialize task data of {}", execution.getTaskInstance(), e);
      return UNREADABLE;
    }
  }
}

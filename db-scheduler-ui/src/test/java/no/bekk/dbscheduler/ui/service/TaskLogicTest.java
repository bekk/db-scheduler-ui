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

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.github.kagkarlsson.scheduler.ScheduledExecution;
import com.github.kagkarlsson.scheduler.task.Execution;
import com.github.kagkarlsson.scheduler.task.TaskInstance;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class TaskLogicTest {

  private static final Instant SHOWN = Instant.parse("2026-12-01T10:00:00.123456Z");

  @Test
  void requireUnchanged_acceptsTheShownExecutionTime() {
    assertThatCode(() -> TaskLogic.requireUnchanged(execution(SHOWN, false), SHOWN))
        .doesNotThrowAnyException();
  }

  @Test
  void requireUnchanged_skipsTheCheckWithoutAnExpectedTime() {
    assertThatCode(() -> TaskLogic.requireUnchanged(execution(SHOWN, true), null))
        .doesNotThrowAnyException();
  }

  @Test
  void requireUnchanged_refusesAnotherExecutionTime() {
    assertConflict(
        () -> TaskLogic.requireUnchanged(execution(SHOWN.plusNanos(1000), false), SHOWN));
  }

  @Test
  void requireUnchanged_refusesARunningExecution() {
    assertConflict(() -> TaskLogic.requireUnchanged(execution(SHOWN, true), SHOWN));
  }

  private static void assertConflict(Runnable call) {
    assertThatThrownBy(call::run)
        .isInstanceOfSatisfying(
            ResponseStatusException.class,
            e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.CONFLICT));
  }

  private static ScheduledExecution<Object> execution(Instant executionTime, boolean picked) {
    Execution execution =
        new Execution(
            executionTime,
            new TaskInstance<>("task", "id"),
            picked,
            picked ? "host" : null,
            null,
            null,
            0,
            null,
            1);
    return new ScheduledExecution<>(Object.class, execution);
  }
}

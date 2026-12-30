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
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.github.kagkarlsson.scheduler.SchedulerClient;
import com.github.kagkarlsson.scheduler.task.TaskInstanceId;
import com.github.kagkarlsson.scheduler.task.helper.OneTimeTask;
import com.github.kagkarlsson.scheduler.task.helper.Tasks;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import javax.sql.DataSource;
import no.bekk.dbscheduler.ui.testsupport.ScheduledTasksTable;
import no.bekk.dbscheduler.ui.testsupport.TestDatabase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.web.server.ResponseStatusException;

class InstanceActionsTest {

  private static final Instant NOW = Instant.parse("2026-12-02T10:00:00Z");
  private static final Instant SHOWN = NOW.plus(Duration.ofHours(1));
  private static final String TASK = "invoice";

  private final OneTimeTask<Void> invoice = Tasks.oneTime(TASK).execute((instance, context) -> {});

  private DataSource dataSource;
  private SchedulerClient client;
  private InstanceActions actions;

  @BeforeEach
  void setUp() {
    dataSource = TestDatabase.newDataSourceWithTables();
    ScheduledTasksTable.createSchema(dataSource);
    client = SchedulerClient.Builder.create(dataSource, List.of(invoice)).build();
    actions = new InstanceActions(client, Clock.fixed(NOW, ZoneOffset.UTC));
    client.scheduleIfNotExists(invoice.instance("a"), SHOWN);
  }

  @Test
  void reschedule_unchanged_movesToTheGivenTimeOrNow() {
    actions.reschedule(TASK, "a", SHOWN, NOW.plus(Duration.ofDays(1)));
    assertThat(executionTime()).isEqualTo(NOW.plus(Duration.ofDays(1)));

    actions.reschedule(TASK, "a", NOW.plus(Duration.ofDays(1)), null);
    assertThat(executionTime()).isEqualTo(NOW);
  }

  @Test
  void reschedule_movedSinceShown_isRefusedAndLeavesIt() {
    client.reschedule(TaskInstanceId.of(TASK, "a"), SHOWN.plusSeconds(30));

    assertStatus(() -> actions.reschedule(TASK, "a", SHOWN, null), HttpStatus.CONFLICT);
    assertThat(executionTime()).isEqualTo(SHOWN.plusSeconds(30));
  }

  @Test
  void reschedule_running_isRefused() {
    ScheduledTasksTable.markPicked(dataSource, TASK, "a");

    assertStatus(() -> actions.reschedule(TASK, "a", SHOWN, null), HttpStatus.CONFLICT);
  }

  @Test
  void delete_unchanged_removesIt() {
    actions.delete(TASK, "a", SHOWN);

    assertThat(client.getScheduledExecution(TaskInstanceId.of(TASK, "a"))).isEmpty();
  }

  @Test
  void delete_movedSinceShown_isRefusedAndKeepsIt() {
    client.reschedule(TaskInstanceId.of(TASK, "a"), SHOWN.plusSeconds(30));

    assertStatus(() -> actions.delete(TASK, "a", SHOWN), HttpStatus.CONFLICT);
    assertThat(client.getScheduledExecution(TaskInstanceId.of(TASK, "a"))).isPresent();
  }

  @Test
  void expectedTimeInMilliseconds_matchesAStoredTimeInMicroseconds() {
    Instant stored = SHOWN.plusNanos(432_808_000);
    client.reschedule(TaskInstanceId.of(TASK, "a"), stored);

    assertStatus(
        () -> actions.delete(TASK, "a", stored.plusMillis(1).truncatedTo(ChronoUnit.MILLIS)),
        HttpStatus.CONFLICT);
    actions.delete(TASK, "a", stored.truncatedTo(ChronoUnit.MILLIS));
    assertThat(client.getScheduledExecution(TaskInstanceId.of(TASK, "a"))).isEmpty();
  }

  @Test
  void gone_isNotFound() {
    assertStatus(() -> actions.delete(TASK, "nope", SHOWN), HttpStatus.NOT_FOUND);
    assertStatus(() -> actions.reschedule(TASK, "nope", SHOWN, null), HttpStatus.NOT_FOUND);
  }

  private Instant executionTime() {
    return client
        .getScheduledExecution(TaskInstanceId.of(TASK, "a"))
        .orElseThrow()
        .getExecutionTime();
  }

  private static void assertStatus(Runnable call, HttpStatusCode status) {
    assertThatThrownBy(call::run)
        .isInstanceOfSatisfying(
            ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(status));
  }
}

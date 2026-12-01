package com.github.bekk.exampleapp;

import static com.github.bekk.exampleapp.tasks.OneTimeTaskExample.SEND_WELCOME_EMAIL;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import no.bekk.dbscheduler.ui.model.ExecutionPage;
import no.bekk.dbscheduler.ui.model.ExecutionRow;
import no.bekk.dbscheduler.ui.model.GetTasksResponse;
import no.bekk.dbscheduler.ui.model.OverviewTask;
import no.bekk.dbscheduler.ui.model.RescheduledResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.actuate.autoconfigure.security.servlet.ManagementWebSecurityAutoConfiguration;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.autoconfigure.security.servlet.SecurityAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

@SpringBootTest(
    classes = {ExampleApp.class},
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@EnableAutoConfiguration(
    exclude = {SecurityAutoConfiguration.class, ManagementWebSecurityAutoConfiguration.class})
class SmokeTest {

  @LocalServerPort private Integer serverPort;

  private String baseUrl;

  @Autowired private ApplicationContext context;

  @Autowired private TestRestTemplate restTemplate;

  @Test
  void testContextLoads() {
    assertThat(context.containsBean("taskAdminController")).isTrue();
    assertThat(context.containsBean("taskController")).isTrue();
    // The two starters keep separate copies of UiApiAutoConfiguration, so a bean added to one
    // and forgotten in the other compiles, passes every other test, and 404s only at runtime.
    assertThat(context.containsBean("instanceController")).isTrue();
    assertThat(context.containsBean("instanceService")).isTrue();
    assertThat(context.containsBean("executionPager")).isTrue();
    assertThat(context.containsBean("executionAdminController")).isTrue();
  }

  @Test
  void testGetTasksReturnsStatusOK() {
    ResponseEntity<GetTasksResponse> result =
        this.restTemplate.getForEntity(
            baseUrl
                + "/db-scheduler-api/tasks/all?filter=ALL&pageNumber=0&size=10&sorting=DEFAULT&asc=true&searchTerm="
                + SEND_WELCOME_EMAIL.getTaskName(),
            GetTasksResponse.class);
    assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(result.getBody()).isNotNull();
    assertThat(result.getBody().getItems()).isNotEmpty();
  }

  @Test
  void testGetTasksReturnsExampleOneTimeTask() {
    ResponseEntity<GetTasksResponse> result =
        this.restTemplate.getForEntity(
            baseUrl
                + "/db-scheduler-api/tasks/all?filter=ALL&pageNumber=0&size=10&sorting=DEFAULT&asc=true&searchTerm="
                + SEND_WELCOME_EMAIL.getTaskName(),
            GetTasksResponse.class);
    assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(result.getBody()).isNotNull();
    result.getBody().getItems().forEach(t -> System.out.println(t.getTaskName()));
    assertThat(result.getBody().getItems())
        .anyMatch(taskModel -> taskModel.getTaskName().equals(SEND_WELCOME_EMAIL.getTaskName()));
  }

  @Test
  void testGetOverviewReturnsExampleOneTimeTask() {
    ResponseEntity<OverviewTask[]> result =
        this.restTemplate.getForEntity(
            baseUrl + "/db-scheduler-api/tasks/overview", OverviewTask[].class);

    assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(result.getBody()).isNotNull();
    assertThat(result.getBody())
        .anyMatch(task -> task.taskName().equals(SEND_WELCOME_EMAIL.getTaskName()));
  }

  @Test
  void testGetExecutionsReturnsPage() {
    ResponseEntity<ExecutionPage> result =
        this.restTemplate.getForEntity(
            baseUrl
                // Most of the example invoice emails are scheduled days ahead, so some are
                // always there; the welcome emails can complete before the request.
                + "/db-scheduler-api/tasks/executions?taskName=send-invoice-email&status=all",
            ExecutionPage.class);

    assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(result.getBody()).isNotNull();
    assertThat(result.getBody().items()).isNotEmpty();
  }

  @Test
  void testGetExecutionsRejectsUnknownStatus() {
    ResponseEntity<String> result =
        this.restTemplate.getForEntity(
            baseUrl + "/db-scheduler-api/tasks/executions?taskName=x&status=nope", String.class);

    assertThat(result.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
  }

  @Test
  void testRunAllReturnsCount() {
    // A task without executions: this checks the wiring without running the example data.
    ResponseEntity<RescheduledResponse> result =
        restTemplate.postForEntity(
            baseUrl + "/db-scheduler-api/tasks/runAll?taskName=no-such-task",
            null,
            RescheduledResponse.class);

    assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(result.getBody()).isNotNull();
    assertThat(result.getBody().rescheduled()).isZero();
  }

  @Test
  void testRerunFailedReturnsCount() {
    ResponseEntity<RescheduledResponse> result =
        restTemplate.postForEntity(
            baseUrl
                + "/db-scheduler-api/tasks/rerunFailed?taskName=%s&cutoff=%s"
                    .formatted(SEND_WELCOME_EMAIL.getTaskName(), Instant.now()),
            null,
            RescheduledResponse.class);

    assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(result.getBody()).isNotNull();
  }

  @Test
  void deletingTaskReturnsStatusOK() {
    ResponseEntity<Void> result =
        restTemplate.postForEntity(
            baseUrl
                + "/db-scheduler-api/tasks/delete?id=%s&name=%s"
                    .formatted("delete-1", SEND_WELCOME_EMAIL.getTaskName()),
            null,
            Void.class);

    assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
  }

  @Test
  void deletingWithAStaleExecutionTimeIsRefused() {
    // Invoice emails are scheduled days ahead, so this one is still there and has not changed.
    ExecutionPage page =
        restTemplate.getForObject(
            baseUrl + "/db-scheduler-api/tasks/executions?taskName=send-invoice-email&status=all",
            ExecutionPage.class);
    ExecutionRow row = page.items().get(0);

    ResponseEntity<Void> stale =
        restTemplate.postForEntity(
            baseUrl
                + "/db-scheduler-api/tasks/delete?id=%s&name=%s&expectedExecutionTime=%s"
                    .formatted(
                        row.taskInstance(),
                        "send-invoice-email",
                        row.executionTime().minusSeconds(1)),
            null,
            Void.class);
    ResponseEntity<Void> rescheduleStale =
        restTemplate.postForEntity(
            baseUrl
                + "/db-scheduler-api/tasks/rerun?id=%s&name=%s&scheduleTime=%s&expectedExecutionTime=%s"
                    .formatted(
                        row.taskInstance(),
                        "send-invoice-email",
                        row.executionTime().plusSeconds(60),
                        row.executionTime().minusSeconds(1)),
            null,
            Void.class);

    assertThat(stale.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    assertThat(rescheduleStale.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
  }

  // Regression test for
  // issue #149: the ByteArrayResource fallback threw FileNotFoundException on lastModified(),
  // returning 500 instead of the SPA shell.
  @Test
  void unknownSpaRouteServesIndexHtml() {
    ResponseEntity<String> result =
        this.restTemplate.getForEntity(baseUrl + "/db-scheduler/some-spa-route", String.class);
    assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(result.getBody()).contains("/db-scheduler");
    assertThat(result.getHeaders().getContentType()).isNotNull();
    assertThat(result.getHeaders().getContentType().isCompatibleWith(MediaType.TEXT_HTML)).isTrue();
  }

  @BeforeEach
  void setUp() {
    baseUrl = "http://localhost:" + serverPort;
  }
}

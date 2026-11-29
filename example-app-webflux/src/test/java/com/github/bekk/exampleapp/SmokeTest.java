package com.github.bekk.exampleapp;

import static com.github.bekk.exampleapp.tasks.OneTimeTaskExample.SEND_WELCOME_EMAIL;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import no.bekk.dbscheduler.ui.controller.TaskAdminController;
import no.bekk.dbscheduler.ui.model.ExecutionPage;
import no.bekk.dbscheduler.ui.model.GetTasksResponse;
import no.bekk.dbscheduler.ui.model.RescheduledResponse;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.junit.jupiter.SpringExtension;

@ExtendWith(SpringExtension.class)
@SpringBootTest(
    classes = {ExampleAppWebFlux.class},
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
public class SmokeTest {

  @Autowired TaskAdminController controller;
  @LocalServerPort private Integer serverPort;
  private String baseUrl;
  @Autowired private TestRestTemplate restTemplate;

  @Test
  public void testContextLoads() throws Exception {
    assertThat(controller).isNotNull();
  }

  @Test
  public void testGetTasksReturnsStatusOK() throws Exception {
    ResponseEntity<GetTasksResponse> result =
        this.restTemplate.getForEntity(
            baseUrl
                + "/db-scheduler-api/tasks/all?filter=ALL&pageNumber=0&size=10&sorting=DEFAULT&asc=true&searchTerm="
                + SEND_WELCOME_EMAIL.getTaskName(),
            GetTasksResponse.class);
    Assertions.assertEquals(result.getStatusCode(), HttpStatus.OK);
    assertThat(result.getBody().getItems()).hasSizeGreaterThan(0);
  }

  @Test
  public void testGetTasksReturnsExampleOneTimeTask() throws Exception {
    ResponseEntity<GetTasksResponse> result =
        this.restTemplate.getForEntity(
            baseUrl
                + "/db-scheduler-api/tasks/all?filter=ALL&pageNumber=0&size=10&sorting=DEFAULT&asc=true&searchTerm="
                + SEND_WELCOME_EMAIL.getTaskName(),
            GetTasksResponse.class);
    Assertions.assertEquals(result.getStatusCode(), HttpStatus.OK);
    result.getBody().getItems().forEach(t -> System.out.println(t.getTaskName()));
    assertThat(result.getBody().getItems())
        .anyMatch(taskModel -> taskModel.getTaskName().equals(SEND_WELCOME_EMAIL.getTaskName()));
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

  @BeforeEach
  public void setUp() {
    baseUrl = "http://localhost:" + serverPort;
  }
}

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
package no.bekk.dbscheduler.uistarter.autoconfigure;

import static no.bekk.dbscheduler.uistarter.config.DbSchedulerUiUtil.normalizePath;
import static no.bekk.dbscheduler.uistarter.config.DbSchedulerUiUtil.normalizePaths;

import com.github.kagkarlsson.scheduler.Scheduler;
import com.github.kagkarlsson.scheduler.boot.config.DbSchedulerCustomizer;
import com.github.kagkarlsson.scheduler.boot.config.DbSchedulerOverrides;
import com.github.kagkarlsson.scheduler.serializer.Serializer;
import com.github.kagkarlsson.scheduler.task.Task;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import javax.sql.DataSource;
import no.bekk.dbscheduler.ui.controller.ConfigController;
import no.bekk.dbscheduler.ui.controller.ExecutionAdminController;
import no.bekk.dbscheduler.ui.controller.IndexHtmlController;
import no.bekk.dbscheduler.ui.controller.InstanceController;
import no.bekk.dbscheduler.ui.controller.LogController;
import no.bekk.dbscheduler.ui.controller.OverviewController;
import no.bekk.dbscheduler.ui.controller.SpaFallbackMvc;
import no.bekk.dbscheduler.ui.controller.TaskAdminController;
import no.bekk.dbscheduler.ui.controller.TaskController;
import no.bekk.dbscheduler.ui.service.ExecutionPager;
import no.bekk.dbscheduler.ui.service.GroupRescheduler;
import no.bekk.dbscheduler.ui.service.InstanceActions;
import no.bekk.dbscheduler.ui.service.InstanceLogRepository;
import no.bekk.dbscheduler.ui.service.InstanceService;
import no.bekk.dbscheduler.ui.service.LogLogic;
import no.bekk.dbscheduler.ui.service.OverviewService;
import no.bekk.dbscheduler.ui.service.TaskLogic;
import no.bekk.dbscheduler.ui.util.Caching;
import no.bekk.dbscheduler.uistarter.config.DbSchedulerUiProperties;
import no.bekk.dbscheduler.uistarter.config.DbSchedulerUiWebConfiguration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication.Type;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.web.reactive.function.server.RequestPredicates;
import org.springframework.web.reactive.function.server.RouterFunction;
import org.springframework.web.reactive.function.server.RouterFunctions;
import org.springframework.web.reactive.function.server.ServerResponse;

@AutoConfiguration
@ConditionalOnProperty(value = "db-scheduler-ui.enabled", matchIfMissing = true)
@EnableConfigurationProperties(DbSchedulerUiProperties.class)
public class UiApiAutoConfiguration {

  private static final Logger logger = LoggerFactory.getLogger(UiApiAutoConfiguration.class);
  private final String servletContextPath;
  private final String mvcServletPath;
  private final String dbSchedulerContextPath;

  UiApiAutoConfiguration(
      @Value("${server.servlet.context-path:}") String servletContextPath,
      @Value("${spring.mvc.servlet.path:}") String mvcServletPath,
      @Value("${db-scheduler-ui.context-path:}") String dbSchedulerContextPath) {
    logger.info("UiApiAutoConfiguration created");
    this.servletContextPath = normalizePaths(servletContextPath);
    this.dbSchedulerContextPath = normalizePaths(dbSchedulerContextPath);
    this.mvcServletPath = normalizePaths(mvcServletPath);
  }

  @Bean
  @ConditionalOnMissingBean
  Caching caching() {
    return new Caching();
  }

  @Bean
  @ConditionalOnMissingBean
  TaskLogic taskLogic(Scheduler scheduler, Caching caching, DbSchedulerUiProperties properties) {
    return new TaskLogic(scheduler, caching, properties.taskData());
  }

  @Bean
  @ConditionalOnMissingBean
  @ConditionalOnProperty(
      prefix = "db-scheduler-ui",
      name = "overview",
      havingValue = "true",
      matchIfMissing = false)
  OverviewService overviewLogic(Scheduler scheduler, ObjectProvider<Task<?>> taskDefinitions) {
    return new OverviewService(scheduler, taskDefinitions.stream().toList());
  }

  // Present only when there is a log table to read; InstanceService treats it as optional.
  @Bean
  @ConditionalOnMissingBean
  @ConditionalOnProperty(
      prefix = "db-scheduler-ui",
      name = "history",
      havingValue = "true",
      matchIfMissing = false)
  InstanceLogRepository instanceLogRepository(
      DataSource dataSource,
      ObjectProvider<DbSchedulerOverrides> overrides,
      ObjectProvider<DbSchedulerCustomizer> customizer,
      @Value("${db-scheduler-ui.log.table-name:scheduled_execution_logs}") String logTableName) {
    SchedulerSettings settings =
        SchedulerSettings.resolve(overrides.getIfAvailable(), customizer.getIfAvailable());
    return new InstanceLogRepository(settings.dataSource().orElse(dataSource), logTableName);
  }

  @Bean
  @ConditionalOnMissingBean
  @ConditionalOnProperty(
      prefix = "db-scheduler-ui",
      name = "overview",
      havingValue = "true",
      matchIfMissing = false)
  InstanceService instanceService(
      Scheduler scheduler,
      ObjectProvider<InstanceLogRepository> logRepository,
      DbSchedulerUiProperties properties) {
    return new InstanceService(scheduler, logRepository.getIfAvailable(), properties.taskData());
  }

  @Bean
  @ConditionalOnMissingBean
  @ConditionalOnProperty(
      prefix = "db-scheduler-ui",
      name = "overview",
      havingValue = "true",
      matchIfMissing = false)
  InstanceController instanceController(
      InstanceService instanceService, ExecutionPager executionPager) {
    return new InstanceController(instanceService, executionPager);
  }

  @Bean
  @ConditionalOnMissingBean
  @ConditionalOnProperty(
      prefix = "db-scheduler-ui",
      name = "overview",
      havingValue = "true",
      matchIfMissing = false)
  ExecutionPager executionPager(Scheduler scheduler, DbSchedulerUiProperties properties) {
    return new ExecutionPager(scheduler, properties.taskData(), Clock.systemUTC());
  }

  private static final String OVERVIEW_AND_WRITABLE =
      "${db-scheduler-ui.overview:false} and !${db-scheduler-ui.read-only:false}";

  @Bean
  @ConditionalOnMissingBean
  @ConditionalOnExpression(OVERVIEW_AND_WRITABLE)
  GroupRescheduler groupRescheduler(Scheduler scheduler) {
    return new GroupRescheduler(scheduler, Clock.systemUTC(), GroupRescheduler.DEFAULT_BATCH_SIZE);
  }

  @Bean
  @ConditionalOnMissingBean
  @ConditionalOnExpression(OVERVIEW_AND_WRITABLE)
  InstanceActions instanceActions(Scheduler scheduler) {
    return new InstanceActions(scheduler, Clock.systemUTC());
  }

  @Bean
  @ConditionalOnMissingBean
  @ConditionalOnExpression(OVERVIEW_AND_WRITABLE)
  ExecutionAdminController executionAdminController(
      GroupRescheduler groupRescheduler, InstanceActions instanceActions) {
    return new ExecutionAdminController(groupRescheduler, instanceActions);
  }

  @Bean
  @ConditionalOnMissingBean
  @ConditionalOnProperty(
      prefix = "db-scheduler-ui",
      name = "history",
      havingValue = "true",
      matchIfMissing = false)
  LogLogic logLogic(
      DataSource dataSource,
      Caching caching,
      ObjectProvider<DbSchedulerOverrides> overrides,
      ObjectProvider<DbSchedulerCustomizer> customizer,
      DbSchedulerUiProperties properties,
      @Value("${db-scheduler-ui.log.table-name:scheduled_execution_logs}") String logTableName,
      @Value("${db-scheduler-ui.log-limit:0}") int logLimit) {
    SchedulerSettings settings =
        SchedulerSettings.resolve(overrides.getIfAvailable(), customizer.getIfAvailable());
    return new LogLogic(
        settings.dataSource().orElse(dataSource),
        settings.serializer().orElse(Serializer.DEFAULT_JAVA_SERIALIZER),
        caching,
        properties.taskData(),
        logTableName,
        logLimit);
  }

  @Bean
  @ConditionalOnMissingBean
  @ConditionalOnProperty(
      prefix = "db-scheduler-ui",
      name = "read-only",
      havingValue = "false",
      matchIfMissing = true)
  TaskAdminController taskAdminController(TaskLogic taskLogic) {
    return new TaskAdminController(taskLogic);
  }

  @Bean
  @ConditionalOnMissingBean
  TaskController taskController(TaskLogic taskLogic) {
    return new TaskController(taskLogic);
  }

  @Bean
  @ConditionalOnMissingBean
  @ConditionalOnProperty(
      prefix = "db-scheduler-ui",
      name = "overview",
      havingValue = "true",
      matchIfMissing = false)
  OverviewController overviewController(OverviewService overviewService) {
    return new OverviewController(overviewService);
  }

  @Bean
  @ConditionalOnMissingBean
  @ConditionalOnProperty(
      prefix = "db-scheduler-ui",
      name = "history",
      havingValue = "true",
      matchIfMissing = false)
  LogController logController(LogLogic logLogic) {
    return new LogController(logLogic);
  }

  @Bean
  @ConditionalOnWebApplication(type = Type.SERVLET)
  @ConditionalOnMissingBean
  SpaFallbackMvc spaFallbackMvc(
      @Value("${db-scheduler-ui.context-path:}") String contextPath,
      @Qualifier("indexHtml") String indexHtml) {
    return new SpaFallbackMvc(normalizePath(contextPath), indexHtml);
  }

  @Bean
  @ConditionalOnWebApplication(type = Type.REACTIVE)
  @ConditionalOnMissingBean
  public RouterFunction<ServerResponse> dbSchedulerRouter(
      @Qualifier("indexHtml") String indexHtml) {
    return RouterFunctions.route(
        RequestPredicates.GET("/db-scheduler/**").and(request -> !request.path().contains(".")),
        request -> ServerResponse.ok().contentType(MediaType.TEXT_HTML).bodyValue(indexHtml));
  }

  @Bean
  @ConditionalOnMissingBean
  ConfigController configController(DbSchedulerUiProperties properties) {
    return new ConfigController(properties.history(), properties.overview(), properties::readOnly);
  }

  @Bean
  @ConditionalOnMissingBean
  IndexHtmlController indexHtmlController(
      @Qualifier("indexHtml") String indexHtml, @Qualifier("contextPath") String contextPath) {
    return new IndexHtmlController(indexHtml, contextPath);
  }

  @Bean
  @ConditionalOnProperty(prefix = "db-scheduler-ui", name = "context-path")
  DbSchedulerUiWebConfiguration dbSchedulerUiWebConfiguration(
      @Value("${db-scheduler-ui.context-path:}") String contextPath) {
    return new DbSchedulerUiWebConfiguration(normalizePath(contextPath));
  }

  @Bean(name = "contextPath")
  public String contextPath() {
    return normalizePaths(servletContextPath, mvcServletPath, dbSchedulerContextPath);
  }

  @Bean(name = "indexHtml")
  public String indexHtml(@Qualifier("contextPath") String contextPath) throws IOException {
    String indexHtml =
        new ClassPathResource(SpaFallbackMvc.DEFAULT_STARTING_PAGE)
            .getContentAsString(StandardCharsets.UTF_8);

    String contextPathScript = contextPath + "/db-scheduler/js/context-path.js";

    return indexHtml
        .replaceAll("/db-scheduler", contextPath + "/db-scheduler")
        .replaceAll(
            "<head>",
            """
      <head>
          <script src='%s'></script>"""
                .formatted(contextPathScript));
  }
}

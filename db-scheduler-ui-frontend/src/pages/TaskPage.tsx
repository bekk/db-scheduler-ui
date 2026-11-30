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
import {
  Box,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  Button,
  Flex,
  FormControl,
  FormLabel,
  Heading,
  HStack,
  Stack,
  Switch,
  Text,
} from '@chakra-ui/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Link as RouterLink,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { InstanceDetails } from 'src/components/overview/InstanceDetails';
import { GoToInstance } from 'src/components/task/GoToInstance';
import { GroupActions } from 'src/components/task/GroupActions';
import { TASK_EXECUTIONS_QUERY_KEY } from 'src/services/getTaskExecutions';
import {
  getInstanceDetail,
  INSTANCE_QUERY_KEY,
} from 'src/services/getInstanceDetail';
import { getShowHistory } from 'src/utils/config';
import { ExecutionTable } from 'src/components/task/ExecutionTable';
import { StartFromControl } from 'src/components/task/StartFromControl';
import { StatusTabs } from 'src/components/task/StatusTabs';
import { useAutoRefresh } from 'src/hooks/useAutoRefresh';
import { useTaskExecutions } from 'src/hooks/useTaskExecutions';
import { useTaskPageParams } from 'src/hooks/useTaskPageParams';
import { ExecutionStatusFilter } from 'src/models/ExecutionPage';
import { OverviewTask } from 'src/models/OverviewTask';
import {
  getOverviewTasks,
  OVERVIEW_TASKS_QUERY_KEY,
} from 'src/services/getOverviewTasks';
import colors from 'src/styles/colors';
import { useEffect, useRef, useState } from 'react';
import {
  absoluteTitle,
  dotColor,
  hasLastRun,
  lastRunText,
  nextRunText,
  taskKindText,
} from 'src/utils/overviewWording';

// Same interval as the Overview, so the two pages refresh alike.
const AUTO_REFRESH_MS = 2000;

const emptyText: Record<ExecutionStatusFilter, string> = {
  all: 'No instances',
  failing: 'No failing instances',
  running: 'No running instances',
  overdue: 'No overdue instances',
};

const SOLE_OPEN_DELAY_MS = 150;

// Task names are uppercase wherever they title something, as on the Overview.
const taskNameStyle = {
  color: colors.primary['600'],
  textTransform: 'uppercase' as const,
  letterSpacing: 'wide',
};

/** One task's executions, by status. See `specs/task-detail/spec.md`. */
export const TaskPage: React.FC = () => {
  const { taskName = '' } = useParams<{ taskName: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { enabled: autoRefresh, setEnabled: setAutoRefresh } = useAutoRefresh();
  const params = useTaskPageParams();
  const refetchInterval = autoRefresh ? AUTO_REFRESH_MS : false;

  const summary = useQuery([OVERVIEW_TASKS_QUERY_KEY], getOverviewTasks, {
    refetchInterval,
  });
  const task = summary.data?.find((t) => t.taskName === taskName);

  // The Overview lists all of a task's instances, so the task page opens on All too.
  const status: ExecutionStatusFilter = params.status ?? 'all';

  // While a row is open the list holds still, so the open row and its buttons don't move as
  // rows above it come and go. The open row's details keep refreshing.
  const executions = useTaskExecutions(taskName, status, params.from, {
    refetchInterval: params.instance ? false : refetchInterval,
  });
  const refreshing = executions.isFetching && !executions.isFetchingNextPage;
  const rows = executions.data?.pages.flatMap((page) => page.items) ?? [];
  // A task with a single instance opens with it expanded, until the reader collapses it.
  const [soleCollapsed, setSoleCollapsed] = useState(false);
  const sole =
    task?.instanceCount === 1 && rows.length === 1 && !executions.hasNextPage
      ? rows[0].taskInstance
      : null;
  // The sole row is shown closed for a moment and then opens, so the reader sees the list they
  // landed on become the instance's details. Its details are fetched meanwhile, so it opens full.
  const [soleOpened, setSoleOpened] = useState<string | null>(null);
  useEffect(() => {
    if (!sole || soleOpened === sole) {
      return;
    }
    let live = true;
    void Promise.all([
      queryClient.prefetchQuery([INSTANCE_QUERY_KEY, taskName, sole], () =>
        getInstanceDetail(taskName, sole),
      ),
      new Promise((resolve) => setTimeout(resolve, SOLE_OPEN_DELAY_MS)),
    ]).then(() => live && setSoleOpened(sole));
    return () => {
      live = false;
    };
  }, [sole, soleOpened, taskName, queryClient]);
  const expanded =
    params.instance ?? (soleCollapsed || soleOpened !== sole ? null : sole);
  const expandedLoaded = rows.some((row) => row.taskInstance === expanded);

  // Escape closes the open row, unless a dialog or menu above it takes the key first.
  const closeExpanded = useRef<() => void>();
  closeExpanded.current = params.instance
    ? params.closeInstance
    : () => setSoleCollapsed(true);
  useEffect(() => {
    if (!expanded) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      // A dialog, menu or popover open above the row closes first.
      const inOverlay =
        event.target instanceof Element &&
        event.target.closest(
          '[role="dialog"], [role="menu"], .chakra-popover__popper',
        );
      if (event.key === 'Escape' && !event.defaultPrevented && !inOverlay) {
        closeExpanded.current?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const prefetchDetails = (id: string) =>
    queryClient.prefetchQuery([INSTANCE_QUERY_KEY, taskName, id], () =>
      getInstanceDetail(taskName, id),
    );

  const toggle = (id: string) => {
    if (id === expanded) {
      if (params.instance) {
        params.closeInstance();
      } else {
        setSoleCollapsed(true);
      }
    } else if (params.instance) {
      params.stepInstance(id);
    } else {
      params.openInstance(id);
    }
  };

  const details = (id: string) => (
    <InstanceDetails
      taskName={taskName}
      instanceId={id}
      onChanged={refresh}
      onDeleted={params.closeInstance}
    />
  );

  const refresh = () => {
    void summary.refetch();
    void queryClient.invalidateQueries([TASK_EXECUTIONS_QUERY_KEY, taskName]);
  };

  const backTo: string =
    (location.state as { from?: string } | null)?.from ?? '/overview';

  return (
    // Capped so the row columns stay together on wide screens.
    <Box pt={6} pb={24} maxW="78rem" mx="auto">
      <Breadcrumb fontSize="sm" color={colors.primary['400']} mb={2}>
        <BreadcrumbItem>
          <BreadcrumbLink as={RouterLink} to={backTo}>
            Overview
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbItem isCurrentPage>
          <Text textTransform="uppercase" letterSpacing="wide">
            {taskName}
          </Text>
        </BreadcrumbItem>
      </Breadcrumb>

      {summary.isLoading && <Text color={colors.primary['400']}>Loading</Text>}
      {summary.isError && (
        <Text color={colors.failed['200']}>Could not load the task</Text>
      )}
      {summary.isSuccess && !task && (
        <Stack spacing={2} pt={4}>
          <Heading as="h1" size="lg" {...taskNameStyle}>
            {taskName}
          </Heading>
          <Text color={colors.primary['400']}>
            No scheduled instances for this task.
          </Text>
          <Button as={RouterLink} to={backTo} size="sm" alignSelf="start">
            Back to the Overview
          </Button>
        </Stack>
      )}

      {task && (
        <Stack spacing={5}>
          <HStack justify="space-between" align="start">
            <Header task={task} />
            <FormControl display="flex" alignItems="center" width="auto" pt={2}>
              <FormLabel
                htmlFor="auto-refresh"
                fontSize="sm"
                color={colors.primary['500']}
                mb={0}
                mr={2}
              >
                Auto-refresh
              </FormLabel>
              <Switch
                id="auto-refresh"
                size="sm"
                isChecked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
              />
            </FormControl>
          </HStack>

          {/* One instance: tabs, search and paging have nothing to work on. */}
          {!sole && (
            <StatusTabs
              task={task}
              status={status}
              onChange={params.setStatus}
            />
          )}

          <Flex wrap="wrap" gap={3} align="center" hidden={!!sole}>
            <GoToInstance onOpen={params.openInstance} />
            <StartFromControl from={params.from} onChange={params.setFrom} />
            <Box flex={1} />
            <GroupActions
              taskName={taskName}
              failing={task.counts.failing}
              runnable={task.instanceCount - task.counts.running}
              onDone={refresh}
            />
          </Flex>

          {executions.isError && (
            <Text color={colors.failed['200']}>Could not load instances</Text>
          )}
          {executions.isSuccess && rows.length === 0 && (
            <Text color={colors.primary['400']}>
              {emptyText[status]}
              {params.from && (
                <>
                  {' '}
                  from {format(new Date(params.from), 'yyyy.MM.dd HH:mm:ss')} on
                  ·{' '}
                  <Button
                    variant="link"
                    size="sm"
                    color={colors.running['300']}
                    onClick={() => params.setFrom(null)}
                  >
                    show from the earliest
                  </Button>
                </>
              )}
            </Text>
          )}
          {expanded && !expandedLoaded && executions.isSuccess && (
            <Box
              bgColor="white"
              border="1px solid"
              borderColor={colors.running['300']}
              borderRadius="8px"
              boxShadow="md"
              px={6}
              py={4}
            >
              <HStack justify="space-between" mb={2}>
                <Text fontFamily="mono" fontWeight="semibold">
                  {expanded}
                </Text>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={params.closeInstance}
                >
                  Close
                </Button>
              </HStack>
              <InstanceDetails
                taskName={taskName}
                instanceId={expanded}
                onChanged={refresh}
                onDeleted={params.closeInstance}
                goneText={`No scheduled instance has the id "${expanded}". Ids must match exactly; the instance may also have completed or been deleted.`}
              />
            </Box>
          )}
          {rows.length > 0 && (
            <ExecutionTable
              rows={rows}
              selected={expanded}
              onSelect={toggle}
              onPreview={(id) => void prefetchDetails(id)}
              renderDetails={details}
            />
          )}
          {rows.length > 0 && !sole && (
            <Flex justify="center" align="center" gap={3}>
              {executions.hasNextPage && (
                <Button
                  size="sm"
                  variant="outline"
                  bgColor="white"
                  // Loading more during a refresh would cancel it and append to the stale pages.
                  isDisabled={refreshing}
                  onClick={() => {
                    if (!refreshing) {
                      void executions.fetchNextPage();
                    }
                  }}
                  isLoading={executions.isFetchingNextPage}
                >
                  Load 50 more
                </Button>
              )}
              <Text fontSize="sm" color={colors.primary['400']}>
                {shownText(
                  rows.length,
                  tabCount(task, status),
                  !!executions.hasNextPage,
                )}
              </Text>
            </Flex>
          )}
          {getShowHistory() && (
            <Button
              variant="link"
              size="sm"
              alignSelf="start"
              color={colors.running['300']}
              onClick={() => navigate('/history/all', { state: { taskName } })}
            >
              View history for this task →
            </Button>
          )}
        </Stack>
      )}
    </Box>
  );
};

const Header: React.FC<{ task: OverviewTask }> = ({ task }) => (
  <Box>
    <HStack spacing={2} align="center">
      <Box
        aria-hidden="true"
        bgColor={dotColor(task.worstStatus)}
        borderRadius="50%"
        boxSize="0.75rem"
        flexShrink={0}
      />
      <Heading as="h1" size="lg" {...taskNameStyle}>
        {task.taskName}
      </Heading>
    </HStack>
    {/* Counts live on the status cards below; this line is about timing. */}
    <HStack spacing={2} fontSize="sm" color={colors.primary['400']} mt={1}>
      {task.recurring !== null && (
        <>
          <Text>{taskKindText(task)}</Text>
          <Text>·</Text>
        </>
      )}
      {task.counts.running > 0 ? (
        <Text fontWeight="semibold" color={colors.running['300']}>
          running now
        </Text>
      ) : (
        <Text title={absoluteTitle(task.nextExecutionTime)}>
          next run{' '}
          <Text as="span" fontWeight="semibold" color={colors.primary['600']}>
            {nextRunText(task)}
          </Text>
        </Text>
      )}
      {hasLastRun(task) && (
        <>
          <Text>·</Text>
          {lastRunText(task)}
        </>
      )}
    </HStack>
  </Box>
);

function tabCount(
  task: OverviewTask,
  status: ExecutionStatusFilter,
): number | null {
  switch (status) {
    case 'all':
      return task.instanceCount;
    case 'failing':
      return task.counts.failing;
    case 'running':
      return task.counts.running;
    default:
      return null;
  }
}

function shownText(shown: number, total: number | null, more: boolean): string {
  if (!more) {
    return shown === 1
      ? 'The only instance'
      : `All ${shown.toLocaleString()} shown`;
  }
  return total === null
    ? `Showing ${shown.toLocaleString()}`
    : `Showing ${shown.toLocaleString()} of ${total.toLocaleString()}`;
}

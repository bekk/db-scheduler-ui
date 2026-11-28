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
  Button,
  FormControl,
  FormLabel,
  Heading,
  HStack,
  Stack,
  Switch,
  Table,
  TableContainer,
  Tbody,
  Td,
  Text,
  Tr,
} from '@chakra-ui/react';
import { ArrowForwardIcon } from '@chakra-ui/icons';
import { useQuery } from '@tanstack/react-query';
import { RepeatIcon } from 'src/assets/icons';
import {
  StatusLabel,
  StatusLabelKind,
} from 'src/components/common/StatusLabel';
import { SummaryStrip } from 'src/components/overview/SummaryStrip';
import { OverviewTask } from 'src/models/OverviewTask';
import {
  getOverviewTasks,
  OVERVIEW_TASKS_QUERY_KEY,
} from 'src/services/getOverviewTasks';
import colors from 'src/styles/colors';
import { useAutoRefresh } from 'src/hooks/useAutoRefresh';
import { useOverviewFilters } from 'src/hooks/useOverviewFilters';
import { overdueColor } from 'src/utils/overdue';
import { applyOverviewFilters } from 'src/utils/overviewFilters';
import { summarizeOverview } from 'src/utils/overviewSummary';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  absoluteTitle,
  lastRunText,
  nextRunText,
  overdue,
  subLine,
} from 'src/utils/overviewWording';

// Matches the app-wide default in App.tsx; named here because this query overrides it.
const AUTO_REFRESH_MS = 2000;

export const OverviewPage: React.FC = () => {
  const { enabled: autoRefresh, setEnabled: setAutoRefresh } = useAutoRefresh();
  const {
    data = [],
    isLoading,
    isError,
  } = useQuery([OVERVIEW_TASKS_QUERY_KEY], getOverviewTasks, {
    refetchInterval: autoRefresh ? AUTO_REFRESH_MS : false,
  });
  const { activeFilters, toggleFilter, clearFilters } = useOverviewFilters();

  const tasks = sortedByName(data);
  const visibleTasks = applyOverviewFilters(tasks, activeFilters);
  const loaded = !isLoading && !isError;

  return (
    <Box>
      <Stack spacing={4} pt={10} pb={2}>
        <HStack justify="space-between" align="center">
          <Heading as="h1" size="lg" color={colors.primary['600']}>
            All tasks
          </Heading>
          <FormControl display="flex" alignItems="center" width="auto">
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
        {loaded && (
          <SummaryStrip
            summary={summarizeOverview(tasks)}
            activeFilters={activeFilters}
            shownCount={visibleTasks.length}
            onToggleFilter={toggleFilter}
            onClearFilters={clearFilters}
          />
        )}
      </Stack>
      {/* One bordered table, rows divided by rules, rather than floating cards. */}
      <TableContainer
        overflowX="auto"
        bgColor="white"
        border="1px solid"
        borderColor={colors.primary['300']}
        borderRadius="8px"
        mt={2}
      >
        <Table variant="simple" size="md">
          <Tbody>
            {isLoading && <MessageRow message="Loading tasks" />}
            {isError && <MessageRow message="Could not load tasks" />}
            {loaded && (
              <>
                {visibleTasks.length > 0 && <ColumnLabels />}
                {visibleTasks.map((task) => (
                  <OverviewRow key={task.taskName} task={task} />
                ))}
                {tasks.length > 0 && visibleTasks.length === 0 && (
                  <MessageRow message="No tasks match the active filters" />
                )}
              </>
            )}
          </Tbody>
        </Table>
      </TableContainer>
    </Box>
  );
};

const columnLabelSx = {
  textTransform: 'uppercase' as const,
  letterSpacing: 'wider',
  fontSize: 'xs',
  fontWeight: 'bold',
  color: colors.primary['400'],
  border: 'none',
  borderBottom: '1px solid',
  borderBottomColor: colors.primary['300'],
  bgColor: '#fafafa',
  py: 3,
};

const ColumnLabels: React.FC = () => (
  <Tr>
    <Td sx={columnLabelSx} width="1%">
      Status
    </Td>
    <Td sx={columnLabelSx}>Task</Td>
    <Td sx={columnLabelSx} width="18%">
      Next run
    </Td>
    <Td sx={columnLabelSx} width="18%">
      Last run
    </Td>
    <Td sx={columnLabelSx} width="1%" />
  </Tr>
);

const labelKind: Record<OverviewTask['worstStatus'], StatusLabelKind> = {
  FAILING: 'Failed',
  RUNNING: 'Running',
  SCHEDULED: 'Scheduled',
  DORMANT: 'Idle',
};

const OverviewRow: React.FC<{ task: OverviewTask }> = ({ task }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const drillDownTarget = `/tasks/${encodeURIComponent(task.taskName)}`;
  const open = () => {
    if (task.instanceCount > 0) {
      // Hands the task page the Overview's URL, filters included, for its breadcrumb.
      navigate(drillDownTarget, {
        state: { from: location.pathname + location.search },
      });
    }
  };

  const hint = task.instanceCount > 0 ? 'Opens the task page' : undefined;

  return (
    <Tr
      sx={rowSx(task.instanceCount > 0)}
      onClick={open}
      cursor={task.instanceCount > 0 ? 'pointer' : 'default'}
      title={hint}
    >
      <Td>
        <StatusLabel kind={labelKind[task.worstStatus]} />
      </Td>
      <Td>
        <HStack align="center" spacing={2}>
          <TaskTypeIcon task={task} />
          <Box minW={0}>
            <Text
              fontWeight="bold"
              fontSize="md"
              textTransform="uppercase"
              letterSpacing="wide"
              color={colors.primary['600']}
            >
              {task.taskName}
            </Text>
            <Box color={colors.primary['400']} fontSize="sm">
              {subLine(task)}
            </Box>
          </Box>
        </HStack>
      </Td>
      <Td>
        <HStack spacing={2}>
          <Text
            title={absoluteTitle(task.nextExecutionTime)}
            color={overdue(task) ? overdueColor : colors.primary['500']}
            fontWeight={
              overdue(task) || task.counts.running > 0 ? 'semibold' : 'normal'
            }
          >
            {nextRunText(task)}
          </Text>
        </HStack>
      </Td>
      <Td>{lastRunText(task)}</Td>
      <Td textAlign="right" width="1%" whiteSpace="nowrap">
        {task.instanceCount > 0 && (
          <Button
            size="xs"
            variant="outline"
            bgColor="white"
            color={colors.primary['600']}
            rightIcon={<ArrowForwardIcon />}
            aria-label={`Open the task page for ${task.taskName}`}
            onClick={(event) => {
              event.stopPropagation();
              open();
            }}
          >
            {task.instanceCount === 1
              ? '1 instance'
              : `${task.instanceCount.toLocaleString()} instances`}
          </Button>
        )}
      </Td>
    </Tr>
  );
};

// Recurring tasks are marked with a repeat icon; everything else gets an empty slot of the
// same width so task names stay aligned. Tasks whose type the server could not determine
// (recurring === null) are left unmarked rather than implicitly labelled one-time.
const TaskTypeIcon: React.FC<{ task: OverviewTask }> = ({ task }) =>
  task.recurring === true ? (
    <Box
      as="span"
      role="img"
      aria-label="Recurring task"
      title="Recurring task"
      display="flex"
      alignItems="center"
      flexShrink={0}
      color={colors.primary['400']}
    >
      <RepeatIcon boxSize={5} />
    </Box>
  ) : (
    <Box aria-hidden="true" flexShrink={0} boxSize="1.25rem" />
  );

const MessageRow: React.FC<{ message: string }> = ({ message }) => (
  <Tr>
    <Td colSpan={5}>
      <Text color={colors.primary['400']}>{message}</Text>
    </Td>
  </Tr>
);

// Stable alphabetical order, independent of run times, so rows don't move between refreshes.
function sortedByName(tasks: OverviewTask[]): OverviewTask[] {
  return [...tasks].sort((a, b) => a.taskName.localeCompare(b.taskName));
}

function rowSx(clickable = false) {
  return {
    '& > td': {
      borderBottom: '1px solid',
      borderBottomColor: colors.primary['200'],
      py: 3,
      transition: 'background-color 0.12s ease',
    },
    '&:last-of-type > td': { borderBottom: 'none' },
    ...(clickable && { '&:hover > td': { bgColor: '#f7f8fc' } }),
  };
}

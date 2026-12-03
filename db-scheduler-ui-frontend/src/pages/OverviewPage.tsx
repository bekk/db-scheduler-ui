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
  FormControl,
  FormLabel,
  Heading,
  HStack,
  Link,
  Stack,
  Switch,
  Table,
  TableContainer,
  Tbody,
  Td,
  Text,
  Tooltip,
  Tr,
} from '@chakra-ui/react';
import { ChevronRightIcon } from '@chakra-ui/icons';
import { formatDistanceToNowStrict } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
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
import { applyOverviewFilters } from 'src/utils/overviewFilters';
import { summarizeOverview } from 'src/utils/overviewSummary';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import {
  absoluteTitle,
  nextRunText,
  parseDate,
  taskKindText,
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
    <Box pb={24}>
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

// Narrower windows give the cell padding to the task names.
const cellPx = { base: 3, lg: 6 };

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
  px: cellPx,
};

const ColumnLabels: React.FC = () => (
  <Tr>
    <Td sx={columnLabelSx}>Task</Td>
    <Td sx={columnLabelSx} width="1%">
      Status
    </Td>
    <Td sx={columnLabelSx} width="16%">
      Next run
    </Td>
    <Td sx={columnLabelSx} width="16%">
      Instances
    </Td>
    <Td sx={columnLabelSx} width="1%" />
  </Tr>
);

const labelKind: Record<OverviewTask['worstStatus'], StatusLabelKind> = {
  FAILING: 'Failing',
  RUNNING: 'Running',
  SCHEDULED: 'Scheduled',
  DORMANT: 'Idle',
};

const OverviewRow: React.FC<{ task: OverviewTask }> = ({ task }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const drillDownTarget = `/tasks/${encodeURIComponent(task.taskName)}`;
  // Hands the task page the Overview's URL, filters included, for its breadcrumb.
  const linkState = { from: location.pathname + location.search };
  const open = () => {
    if (task.instanceCount > 0) {
      navigate(drillDownTarget, { state: linkState });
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
      {/* TableContainer turns wrapping off; long names may wrap rather than widen the table. */}
      <Td whiteSpace="normal" overflowWrap="break-word">
        {/* No type icon in front: the sub-line says "recurring", and names stay in line with
            the column label. */}
        <Box minW="10rem">
          <Text
            fontWeight="bold"
            fontSize="md"
            textTransform="uppercase"
            letterSpacing="wide"
            color={colors.primary['600']}
          >
            {task.instanceCount > 0 ? (
              // The row is clickable too; the link is what keyboard and middle-click reach.
              <Link
                as={RouterLink}
                to={drillDownTarget}
                state={linkState}
                onClick={(e) => e.stopPropagation()}
                _hover={{ textDecoration: 'none' }}
              >
                {task.taskName}
              </Link>
            ) : (
              task.taskName
            )}
          </Text>
          {task.recurring !== null && (
            <Text color={colors.primary['400']} fontSize="sm">
              {taskKindText(task)}
            </Text>
          )}
        </Box>
      </Td>
      <Td>
        {/* The last run lives here now: it explains the status it sits on. */}
        <Tooltip
          label={lastRunHint(task)}
          isDisabled={!lastRunHint(task)}
          placement="top"
          hasArrow
          openDelay={200}
        >
          <Box display="inline-block">
            <StatusLabel kind={labelKind[task.worstStatus]} />
          </Box>
        </Tooltip>
      </Td>
      <Td>
        <HStack spacing={2}>
          <Text
            title={absoluteTitle(task.nextExecutionTime)}
            color={colors.primary['500']}
          >
            {nextRunText(task)}
          </Text>
        </HStack>
      </Td>
      <Td whiteSpace="nowrap">
        <InstancesCell task={task} />
      </Td>
      <Td textAlign="right" width="1%">
        {task.instanceCount > 0 && (
          <ChevronRightIcon
            boxSize={5}
            color={colors.primary['400']}
            aria-label={`Open the task page for ${task.taskName}`}
          />
        )}
      </Td>
    </Tr>
  );
};

// A recurring task usually has one instance, so the count shows only when there are more
// (a persistent schedule can have several).
const InstancesCell: React.FC<{ task: OverviewTask }> = ({ task }) => {
  if (
    task.instanceCount === 0 ||
    (task.recurring && task.instanceCount === 1)
  ) {
    return <Text color={colors.primary['300']}>—</Text>;
  }
  return (
    <Text color={colors.primary['500']}>
      {task.instanceCount.toLocaleString()}
      {task.counts.failing > 0 && (
        <Text as="span" color={colors.failed['200']}>
          {' · '}
          {task.counts.failing.toLocaleString()} failing
        </Text>
      )}
    </Text>
  );
};

function lastRunHint(task: OverviewTask): string | null {
  const success = parseDate(task.lastSuccess);
  const failure = parseDate(task.lastFailure);
  const failedLast = failure && (!success || failure > success);
  const latest = failedLast ? failure : success;
  if (!latest) {
    return null;
  }
  return `Last ${
    failedLast ? 'failure' : 'success'
  } ${formatDistanceToNowStrict(latest, { addSuffix: true })}`;
}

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
      px: cellPx,
      transition: 'background-color 0.12s ease',
    },
    '&:last-of-type > td': { borderBottom: 'none' },
    ...(clickable && { '&:hover > td': { bgColor: '#f7f8fc' } }),
  };
}

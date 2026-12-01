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
import { ChevronDownIcon, ChevronUpIcon } from '@chakra-ui/icons';
import {
  Box,
  Button,
  Collapse,
  Grid,
  HStack,
  Text,
  usePrefersReducedMotion,
} from '@chakra-ui/react';
import { formatDistanceToNowStrict } from 'date-fns';
import { useEffect } from 'react';
import {
  StatusLabel,
  StatusLabelKind,
} from 'src/components/common/StatusLabel';
import { ExecutionRow } from 'src/models/ExecutionPage';
import { InstanceStatus } from 'src/models/InstanceDetail';
import colors from 'src/styles/colors';
import { dateFormatText } from 'src/utils/dateFormatText';
import { dueText } from 'src/utils/overviewWording';
import { overdueColor } from 'src/utils/overdue';
import { timeSections } from 'src/utils/timeSections';

const statusLabel: Record<InstanceStatus, StatusLabelKind> = {
  FAILED: 'Failed',
  RUNNING: 'Running',
  SCHEDULED: 'Scheduled',
};

interface ExecutionTableProps {
  rows: ExecutionRow[];
  selected: string | null;
  onSelect: (id: string) => void;
  /** The pointer is on a row: load its details ahead of a click, so it opens at full height. */
  onPreview: (id: string) => void;
  /** The expanded row's details. */
  renderDetails: (id: string) => React.ReactNode;
}

/** DOM id of a row, for scrolling an expanded row into view. */
const rowDomId = (id: string) => `execution-${id}`;

export const ExecutionTable: React.FC<ExecutionTableProps> = ({
  rows,
  selected,
  onSelect,
  onPreview,
  renderDetails,
}) => {
  // Time columns keep room for one line ("succeeded 59 minutes ago"); the id takes the rest.
  const columns =
    'minmax(9rem, 2.4fr) 7rem minmax(8rem, 1.2fr) minmax(10.5rem, 1.3fr) 6rem';
  const sections = timeSections(rows, new Date());
  // MotionConfig's reduced motion leaves height animations running, so turn them off here.
  const reducedMotion = usePrefersReducedMotion();

  // Bring a newly expanded row into view; its details push the rows below it down.
  useEffect(() => {
    if (selected) {
      document.getElementById(rowDomId(selected))?.scrollIntoView({
        block: 'nearest',
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    }
  }, [selected, reducedMotion]);

  return (
    // One bordered table, rows divided by rules; time sections are bands inside it.
    <Box
      bgColor="white"
      border="1px solid"
      borderColor={colors.primary['300']}
      borderRadius="8px"
      overflow="hidden"
    >
      <Grid
        templateColumns={columns}
        gap={3}
        px={4}
        py={3}
        bgColor="#fafafa"
        borderBottom="1px solid"
        borderBottomColor={colors.primary['300']}
        fontSize="xs"
        fontWeight="bold"
        textTransform="uppercase"
        letterSpacing="wider"
        color={colors.primary['400']}
      >
        <Text>Instance</Text>
        <Text>Status</Text>
        <Text>Next run</Text>
        <Text>Last run</Text>
        <span />
      </Grid>
      {sections.map((section) => (
        <Box key={section.key}>
          <Text
            px={4}
            py={1.5}
            bgColor="#fafafa"
            borderBottom="1px solid"
            borderBottomColor={colors.primary['200']}
            fontSize="xs"
            fontWeight="bold"
            textTransform="uppercase"
            letterSpacing="wider"
            color={
              section.key === 'overdue' ? overdueColor : colors.primary['500']
            }
          >
            {section.label}
            <Text as="span" fontWeight="normal" color={colors.primary['400']}>
              {' '}
              · {section.rows.length}
            </Text>
          </Text>
          {section.rows.map((row) => {
            const isSelected = row.taskInstance === selected;
            return (
              <Box
                key={row.taskInstance}
                id={rowDomId(row.taskInstance)}
                borderBottom="1px solid"
                borderBottomColor={colors.primary['200']}
                // An open row is marked by an accent bar along its left edge.
                boxShadow={
                  isSelected
                    ? `inset 3px 0 0 ${colors.running['300']}`
                    : undefined
                }
              >
                <Grid
                  templateColumns={columns}
                  gap={3}
                  alignItems="center"
                  px={4}
                  py={2.5}
                  bgColor={isSelected ? '#f3f5fd' : undefined}
                  cursor="pointer"
                  transition="background-color 0.12s ease"
                  _hover={{ bgColor: isSelected ? '#f3f5fd' : '#f7f8fc' }}
                  onClick={() => onSelect(row.taskInstance)}
                  onMouseEnter={() => onPreview(row.taskInstance)}
                  title={isSelected ? 'Hide details' : 'Show details'}
                >
                  <Box minW={0}>
                    <Text
                      fontFamily="mono"
                      fontSize="sm"
                      fontWeight="semibold"
                      wordBreak="break-all"
                    >
                      {row.taskInstance}
                    </Text>
                    {row.taskDataPreview && (
                      <DataPreview preview={row.taskDataPreview} />
                    )}
                  </Box>
                  <Box>
                    <StatusLabel
                      kind={statusLabel[row.status]}
                      count={row.consecutiveFailures}
                      countTitle={`${row.consecutiveFailures} consecutive ${
                        row.consecutiveFailures === 1 ? 'failure' : 'failures'
                      }`}
                    />
                  </Box>
                  <NextRun row={row} />
                  <LastRun row={row} />
                  <Box textAlign="right">
                    <Button
                      size="xs"
                      variant="ghost"
                      color={colors.running['300']}
                      rightIcon={
                        isSelected ? <ChevronUpIcon /> : <ChevronDownIcon />
                      }
                      aria-expanded={isSelected}
                      aria-label={`${
                        isSelected ? 'Hide' : 'Show'
                      } details for ${row.taskInstance}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect(row.taskInstance);
                      }}
                    >
                      Details
                    </Button>
                  </Box>
                </Grid>
                {/* Unmounted when closed, so only the open row fetches its details. */}
                <Collapse
                  in={isSelected}
                  unmountOnExit
                  animateOpacity
                  transition={{
                    enter: {
                      duration: reducedMotion ? 0 : 0.5,
                      ease: [0.25, 0.1, 0.25, 1],
                    },
                    exit: { duration: reducedMotion ? 0 : 0.25 },
                  }}
                >
                  <Box
                    px={6}
                    pb={5}
                    borderTop="1px solid"
                    borderTopColor={colors.primary['200']}
                  >
                    {renderDetails(row.taskInstance)}
                  </Box>
                </Collapse>
              </Box>
            );
          })}
        </Box>
      ))}
    </Box>
  );
};

// A flat JSON object reads better as key/value chips; anything else (including a preview the
// server cut short, which no longer parses) is shown as text.
const DataPreview: React.FC<{ preview: string }> = ({ preview }) => {
  const entries = flatEntries(preview);
  if (!entries) {
    return (
      <Text
        fontFamily="mono"
        fontSize="xs"
        color={colors.primary['400']}
        noOfLines={1}
        title={preview}
      >
        {preview}
      </Text>
    );
  }
  return (
    <HStack spacing={1} mt={1} flexWrap="wrap" title={preview}>
      {entries.slice(0, 4).map(([key, value]) => (
        <Text
          key={key}
          as="span"
          fontSize="xs"
          bgColor={colors.primary['200']}
          borderRadius="4px"
          px={1.5}
          color={colors.primary['500']}
        >
          <Text as="span" fontWeight="semibold" color={colors.primary['400']}>
            {key}
          </Text>{' '}
          {value}
        </Text>
      ))}
    </HStack>
  );
};

function flatEntries(preview: string): [string, string][] | null {
  try {
    const parsed: unknown = JSON.parse(preview);
    if (
      parsed === null ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed)
    ) {
      return null;
    }
    const entries = Object.entries(parsed as Record<string, unknown>);
    if (entries.some(([, v]) => v !== null && typeof v === 'object')) {
      return null;
    }
    return entries.map(([k, v]) => [k, String(v)]);
  } catch {
    return null;
  }
}

const NextRun: React.FC<{ row: ExecutionRow }> = ({ row }) => {
  if (row.picked) {
    return (
      <Text color={colors.running['300']} fontWeight="semibold" fontSize="sm">
        running now
      </Text>
    );
  }
  const date = new Date(row.executionTime);
  // Plain text: the Overdue section heading already marks rows that are late.
  return (
    <Text
      fontSize="sm"
      title={dateFormatText(date)}
      color={colors.primary['500']}
    >
      {dueText(date)}
    </Text>
  );
};

const LastRun: React.FC<{ row: ExecutionRow }> = ({ row }) => {
  const success = row.lastSuccess ? new Date(row.lastSuccess) : null;
  const failure = row.lastFailure ? new Date(row.lastFailure) : null;
  const latest =
    failure && (!success || failure > success)
      ? { date: failure, failed: true }
      : success
      ? { date: success, failed: false }
      : null;

  if (!latest) {
    return (
      <Text fontSize="sm" color={colors.primary['400']}>
        never run
      </Text>
    );
  }
  return (
    <Text
      fontSize="sm"
      title={dateFormatText(latest.date)}
      color={latest.failed ? colors.failed['200'] : colors.success['200']}
    >
      {latest.failed ? 'failed' : 'succeeded'}{' '}
      {formatDistanceToNowStrict(latest.date, { addSuffix: true })}
    </Text>
  );
};

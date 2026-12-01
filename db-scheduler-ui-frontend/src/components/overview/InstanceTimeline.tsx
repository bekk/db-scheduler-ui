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
import { Box, Grid, Text } from '@chakra-ui/react';
import { format, formatDistanceToNowStrict, isSameDay } from 'date-fns';
import { InstanceDetail } from 'src/models/InstanceDetail';
import colors from 'src/styles/colors';
import { dateFormatText } from 'src/utils/dateFormatText';
import { isOverdue, overdueColor } from 'src/utils/overdue';
import { dueText } from 'src/utils/overviewWording';

const DOT = 12;
// The row says "due now" this close to the execution time, so it isn't overdue yet either.
const OVERDUE_GRACE_MS = 5000;
const lineColor = colors.primary['300'];

interface Point {
  label: string;
  value: string | null;
  color: string;
  dot: 'filled' | 'hollow' | 'empty';
}

/**
 * Last success, last failure and next run as three points on a line: the two past ones in
 * time order (one that never happened first), then a dashed line to the next run.
 */
export const InstanceTimeline: React.FC<{ instance: InstanceDetail }> = ({
  instance,
}) => {
  const overdue =
    isOverdue(instance.executionTime, instance.picked) &&
    Date.now() - new Date(instance.executionTime ?? 0).getTime() >
      OVERDUE_GRACE_MS;
  const past: Point[] = [
    {
      label: 'Last success',
      value: instance.lastSuccess,
      color: colors.success['200'],
      dot: instance.lastSuccess ? 'filled' : 'empty',
    },
    {
      label:
        instance.consecutiveFailures > 1
          ? `Last failure · ${instance.consecutiveFailures} in a row`
          : 'Last failure',
      value: instance.lastFailure,
      color: colors.failed['200'],
      dot: instance.lastFailure ? 'filled' : 'empty',
    },
  ];
  past.sort((a, b) => time(a.value) - time(b.value));
  const points: Point[] = [
    ...past,
    instance.picked
      ? {
          label: instance.pickedBy
            ? `Running on ${instance.pickedBy}`
            : 'Running',
          value: null,
          color: colors.running['300'],
          dot: 'filled',
        }
      : instance.executionTime
      ? {
          label: overdue ? 'Next run · overdue' : 'Next run',
          value: instance.executionTime,
          color: overdue ? overdueColor : colors.running['300'],
          dot: 'hollow',
        }
      : {
          label: 'No next run',
          value: null,
          color: colors.primary['400'],
          dot: 'empty',
        },
  ];

  return (
    <Grid templateColumns="repeat(3, minmax(0, 1fr))" maxW="44rem" pt={4}>
      {points.map((point, i) => (
        <Box key={i} position="relative" pr={4}>
          {/* The line from this dot to the next one; dashed where it leads to the next run. */}
          {i < points.length - 1 && (
            <Box
              position="absolute"
              top={`${DOT / 2 - 1}px`}
              left={`${DOT}px`}
              right={0}
              borderTop="2px"
              borderTopStyle={i === points.length - 2 ? 'dashed' : 'solid'}
              borderTopColor={lineColor}
            />
          )}
          <Box
            boxSize={`${DOT}px`}
            borderRadius="50%"
            bgColor={point.dot === 'filled' ? point.color : 'white'}
            border="2px"
            borderStyle={point.dot === 'empty' ? 'dashed' : 'solid'}
            borderColor={point.dot === 'empty' ? lineColor : point.color}
          />
          <Text
            fontSize="sm"
            mt={2}
            color={point.dot === 'empty' ? colors.primary['400'] : point.color}
            noOfLines={1}
            title={point.label}
          >
            {point.label}
          </Text>
          <When
            value={point.value}
            next={i === points.length - 1}
            picked={instance.picked}
          />
        </Box>
      ))}
    </Grid>
  );
};

// A point that never happened sorts first.
const time = (value: string | null) =>
  value ? new Date(value).getTime() : -Infinity;

// The relative time, then the exact one in lighter text; "never" when there is none.
const When: React.FC<{
  value: string | null;
  /** The next-run point: worded like the row ("due now", "due 2 minutes ago"). */
  next: boolean;
  picked: boolean;
}> = ({ value, next, picked }) => {
  if (next && picked) {
    return (
      <Text fontSize="sm" color={colors.primary['600']}>
        now
      </Text>
    );
  }
  if (!value) {
    return next ? null : (
      <Text fontSize="sm" color={colors.primary['400']}>
        never
      </Text>
    );
  }
  const date = new Date(value);
  return (
    <>
      <Text fontSize="sm" color={colors.primary['600']}>
        {next
          ? dueText(date)
          : formatDistanceToNowStrict(date, { addSuffix: true })}
      </Text>
      <Text
        fontSize="xs"
        color={colors.primary['400']}
        title={dateFormatText(date)}
      >
        {isSameDay(date, new Date())
          ? format(date, 'HH:mm:ss')
          : format(date, 'd MMM yyyy, HH:mm')}
      </Text>
    </>
  );
};

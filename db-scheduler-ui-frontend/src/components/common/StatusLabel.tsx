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
import { Box } from '@chakra-ui/react';
import colors from 'src/styles/colors';

// Failed describes an instance, Failing a task with failed instances; they look the same.
export type StatusLabelKind =
  | 'Failed'
  | 'Failing'
  | 'Running'
  | 'Scheduled'
  | 'Idle';

// The legacy Scheduled page's status colours, so the two views read alike.
const looks: Record<
  StatusLabelKind,
  { border: string; bg: string; color: string; dashed?: boolean }
> = {
  Failed: {
    border: colors.failed['200'],
    bg: colors.failed['100'],
    color: colors.failed['200'],
  },
  Failing: {
    border: colors.failed['200'],
    bg: colors.failed['100'],
    color: colors.failed['200'],
  },
  Running: {
    border: colors.running['100'],
    bg: colors.running['100'],
    color: colors.primary['900'],
  },
  Scheduled: {
    border: colors.primary['300'],
    bg: colors.primary['200'],
    color: colors.primary['900'],
  },
  Idle: {
    border: colors.primary['300'],
    bg: colors.primary['100'],
    color: colors.primary['400'],
    dashed: true,
  },
};

/** A compact status pill for table rows. */
export const StatusLabel: React.FC<{ kind: StatusLabelKind }> = ({ kind }) => {
  const look = looks[kind];
  return (
    <Box
      display="inline-block"
      minW="5.75rem"
      textAlign="center"
      fontSize="sm"
      fontWeight="semibold"
      borderRadius="4px"
      border="1px"
      borderStyle={look.dashed ? 'dashed' : 'solid'}
      borderColor={look.border}
      bgColor={look.bg}
      color={look.color}
      px={2}
      py={0.5}
    >
      {kind}
    </Box>
  );
};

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

// Soft tints rather than the legacy page's bordered boxes, so the label informs without
// dominating the row.
const looks: Record<
  StatusLabelKind,
  { bg: string; color: string; dashed?: boolean }
> = {
  Failed: { bg: '#fbeaea', color: colors.failed['200'] },
  Failing: { bg: '#fbeaea', color: colors.failed['200'] },
  Running: { bg: '#eaeefc', color: colors.running['400'] },
  Scheduled: { bg: colors.primary['200'], color: colors.primary['500'] },
  // Outlined, not filled: nothing is there, but it should still read as a label.
  Idle: { bg: 'transparent', color: colors.primary['400'], dashed: true },
};

/**
 * A compact status pill for table rows. `count` puts a small badge on its corner, as the
 * legacy list did for consecutive failures.
 */
export const StatusLabel: React.FC<{
  kind: StatusLabelKind;
  count?: number;
  countTitle?: string;
}> = ({ kind, count, countTitle }) => {
  const look = looks[kind];
  return (
    <Box
      position="relative"
      display="inline-block"
      minW="4.75rem"
      textAlign="center"
      fontSize="xs"
      fontWeight="medium"
      borderRadius="999px"
      bgColor={look.bg}
      border="1px dashed"
      borderColor={look.dashed ? colors.primary['300'] : 'transparent'}
      color={look.color}
      px={2.5}
      py={0.5}
    >
      {kind}
      {count !== undefined && count > 0 && (
        <Box
          as="span"
          position="absolute"
          top="-0.4rem"
          right="-0.4rem"
          minW="1rem"
          h="1rem"
          px={1}
          borderRadius="999px"
          bgColor="white"
          border="1px solid"
          borderColor="#efc2c2"
          color={colors.failed['200']}
          fontSize="10px"
          fontWeight="medium"
          lineHeight="calc(1rem - 2px)"
          textAlign="center"
          title={countTitle}
        >
          {count}
        </Box>
      )}
    </Box>
  );
};

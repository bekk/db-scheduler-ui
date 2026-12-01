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
import { useInfiniteQuery } from '@tanstack/react-query';
import { ExecutionStatusFilter } from 'src/models/ExecutionPage';
import {
  getTaskExecutions,
  TASK_EXECUTIONS_QUERY_KEY,
} from 'src/services/getTaskExecutions';

interface Options {
  refetchInterval: number | false;
  refetchOnWindowFocus?: boolean;
}

/** A task's executions for one tab, loaded page by page through the server's cursor. */
export const useTaskExecutions = (
  taskName: string,
  status: ExecutionStatusFilter,
  from: string | null,
  { refetchInterval, refetchOnWindowFocus = true }: Options,
) =>
  useInfiniteQuery(
    [TASK_EXECUTIONS_QUERY_KEY, taskName, status, from],
    ({ pageParam }) =>
      getTaskExecutions(
        taskName,
        status,
        pageParam as string | undefined,
        from ?? undefined,
      ),
    {
      refetchInterval,
      refetchOnWindowFocus,
      getNextPageParam: (page) => page.next ?? undefined,
    },
  );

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
import { StaleExecutionError } from 'src/services/StaleExecutionError';

const API_BASE_URL: string =
  (import.meta.env.VITE_API_BASE_URL as string) ??
  window.location.origin + (window.CONTEXT_PATH || '') + '/db-scheduler-api';

// The task page's actions on one execution. Each sends the execution time as the server sent
// it (not re-parsed, which would drop sub-millisecond digits); the server answers 409 when the
// execution has changed since.

/** Moves the execution to `executionTime`, or to now when it is left out. */
export const rescheduleInstance = (
  taskName: string,
  id: string,
  expectedExecutionTime: string,
  executionTime?: Date,
) =>
  post('reschedule', {
    taskName,
    id,
    expectedExecutionTime,
    ...(executionTime && { executionTime: executionTime.toISOString() }),
  });

export const deleteInstance = (
  taskName: string,
  id: string,
  expectedExecutionTime: string,
) => post('delete', { taskName, id, expectedExecutionTime });

const post = async (action: string, params: Record<string, string>) => {
  const response = await fetch(
    `${API_BASE_URL}/tasks/instance/${action}?${new URLSearchParams(params)}`,
    { method: 'POST' },
  );
  if (response.status == 401) {
    document.location.href = '/db-scheduler';
  } else if (response.status == 409 || response.status == 404) {
    // Changed or gone: either way the page shows something that is no longer true.
    throw new StaleExecutionError();
  } else if (!response.ok) {
    throw new Error(`Error executing task. Status: ${response.statusText}`);
  }
};

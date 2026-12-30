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
  isProxyTimeout,
  StillRunningError,
} from 'src/services/StillRunningError';

const API_BASE_URL: string =
  (import.meta.env.VITE_API_BASE_URL as string) ??
  window.location.origin + (window.CONTEXT_PATH || '') + '/db-scheduler-api';

/**
 * Reruns the task's failing executions whose last failure is before `cutoff`. Passing the moment
 * the user confirmed keeps an execution that fails again after the rerun from being rerun twice.
 */
export const rerunFailed = async (
  taskName: string,
  cutoff: Date,
): Promise<{ rescheduled: number }> => {
  const queryParams = new URLSearchParams({
    taskName,
    cutoff: cutoff.toISOString(),
  });

  const response = await fetch(
    `${API_BASE_URL}/tasks/rerunFailed?${queryParams}`,
    { method: 'POST' },
  );

  if (response.status === 401) {
    document.location.href = '/db-scheduler';
    throw new Error('Unauthorized');
  } else if (isProxyTimeout(response)) {
    throw new StillRunningError();
  } else if (!response.ok) {
    throw new Error(
      `Error rerunning failed executions. Status: ${response.statusText}`,
    );
  }

  return await response.json();
};

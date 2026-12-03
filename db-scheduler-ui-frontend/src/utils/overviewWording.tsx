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
import { formatDistanceToNowStrict, isBefore } from 'date-fns';
import { OverviewTask } from 'src/models/OverviewTask';
import { dateFormatText } from 'src/utils/dateFormatText';

// How a task is described on the Overview row and the task page header.

export function nextRunText(task: OverviewTask): string {
  if (task.worstStatus === 'DORMANT' || !task.nextExecutionTime) {
    return '-';
  }

  if (task.counts.running > 0) {
    return 'running now';
  }

  return dueText(new Date(task.nextExecutionTime));
}

// Within this of now, "in 0 seconds" and "due 1 second ago" are noise.
const DUE_NOW_MS = 5000;

/** "in 5 minutes", "due 2 minutes ago", or "due now" close to the present. */
export function dueText(date: Date): string {
  const now = new Date();
  if (Math.abs(date.getTime() - now.getTime()) < DUE_NOW_MS) {
    return 'due now';
  }
  const distance = formatDistanceToNowStrict(date);
  return isBefore(date, now) ? `due ${distance} ago` : `in ${distance}`;
}

export function parseDate(value: string | null): Date | null {
  return value ? new Date(value) : null;
}

export function absoluteTitle(value: string | null): string | undefined {
  return value ? dateFormatText(new Date(value)) : undefined;
}

/** "Recurring · every 5m", "Recurring" or "One-time"; only meaningful when `recurring` is known. */
export function taskKindText(task: OverviewTask): string {
  if (!task.recurring) {
    return 'One-time';
  }
  return task.schedule ? `Recurring · ${task.schedule}` : 'Recurring';
}

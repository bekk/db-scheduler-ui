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

/**
 * A proxy in front of the server gave up waiting (502/504). The server keeps going with the
 * request, so the action is most likely still running.
 */
export class StillRunningError extends Error {
  constructor() {
    super(
      'Still running on the server; the page will show the result as it progresses.',
    );
    this.name = 'StillRunningError';
  }
}

export const isProxyTimeout = (response: Response) =>
  response.status === 502 || response.status === 504;

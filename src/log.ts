import { ApiError } from './jira/client';

/**
 * Logs a failure without end-user data: error type, HTTP status and API path only.
 * Error messages and response bodies can contain issue content, so they are never logged
 * (see https://developer.atlassian.com/platform/forge/logging-guidelines/).
 */
export function logError(label: string, e: unknown): void {
  if (e instanceof ApiError) {
    console.error(`${label}: ApiError ${e.status} on ${e.path.split('?')[0]}`);
  } else {
    console.error(`${label}: ${e instanceof Error ? e.name : typeof e}`);
  }
}

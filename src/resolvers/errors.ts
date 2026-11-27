import { z } from 'zod';
import { ApiError } from '../jira/client';

export class UserFacingError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Converts any error into a short, human-readable message for the UI. */
export function toError(e: unknown): { code: string; message: string } {
  if (e instanceof UserFacingError) return { code: e.code, message: e.message };
  if (e instanceof z.ZodError) {
    return { code: 'invalid-input', message: `Invalid request: ${e.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}` };
  }
  if (e instanceof ApiError) {
    if (e.status === 401 || e.status === 403) {
      return { code: 'forbidden', message: `Jira refused the request (${e.status}). Check that you have permission for this project. ${ApiError.summarize(e.body)}` };
    }
    if (e.status === 429) return { code: 'rate-limited', message: 'Jira is rate limiting requests. Wait a minute and try again; finished items are kept.' };
    return { code: `http-${e.status}`, message: ApiError.summarize(e.body) || e.message };
  }
  return { code: 'error', message: e instanceof Error ? e.message : String(e) };
}

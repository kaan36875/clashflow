// Single entry point for Jira and Confluence REST calls: typed errors,
// exponential backoff on 429/5xx (honouring Retry-After) and a time budget so
// resolvers finish well inside Forge's 25 s limit.
import api, { type APIResponse, type RequestInit, type Route } from '@forge/api';

export type Fetcher = (path: Route, init?: RequestInit) => Promise<APIResponse>;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly path: string,
    public readonly body: string,
  ) {
    super(`${status} on ${path}: ${ApiError.summarize(body)}`);
    this.name = 'ApiError';
  }

  static summarize(body: string): string {
    try {
      const j = JSON.parse(body) as { errorMessages?: string[]; errors?: Record<string, string>; message?: string };
      const parts = [...(j.errorMessages ?? []), ...Object.entries(j.errors ?? {}).map(([k, v]) => `${k}: ${v}`)];
      if (j.message) parts.push(j.message);
      if (parts.length > 0) return parts.join('; ').slice(0, 500);
    } catch {
      /* not JSON */
    }
    return body.slice(0, 300);
  }
}

export interface ClientOptions {
  maxRetries?: number;
  /** Milliseconds from client creation after which no more retries are attempted. */
  budgetMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const defaultSleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export class RestClient {
  private readonly started: number;
  private readonly maxRetries: number;
  private readonly budgetMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;

  constructor(
    private readonly fetcher: Fetcher,
    opts: ClientOptions = {},
  ) {
    this.now = opts.now ?? Date.now;
    this.started = this.now();
    this.maxRetries = opts.maxRetries ?? 4;
    this.budgetMs = opts.budgetMs ?? 18_000;
    this.sleep = opts.sleep ?? defaultSleep;
  }

  /** Milliseconds left in this invocation's budget. */
  remainingMs(): number {
    return this.budgetMs - (this.now() - this.started);
  }

  async raw(path: Route, init: RequestInit = {}): Promise<APIResponse> {
    let attempt = 0;
    for (;;) {
      const res = await this.fetcher(path, init);
      const retryable = res.status === 429 || (res.status >= 500 && res.status !== 501);
      if (!retryable || attempt >= this.maxRetries) return res;
      const retryAfter = Number(res.headers.get('Retry-After'));
      const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2 ** attempt * 400 + Math.random() * 200;
      if (wait > Math.min(5_000, this.remainingMs() - 2_000)) return res;
      await this.sleep(wait);
      attempt++;
    }
  }

  async request<T>(path: Route, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json', ...(init.headers ?? {}) };
    if (typeof init.body === 'string' && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    const res = await this.raw(path, { ...init, headers });
    if (!res.ok) throw new ApiError(res.status, path.value, await res.text());
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  /** Like request, but returns undefined on 404. */
  async maybe<T>(path: Route, init: RequestInit = {}): Promise<T | undefined> {
    try {
      return await this.request<T>(path, init);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return undefined;
      throw e;
    }
  }

  get<T>(path: Route): Promise<T> {
    return this.request<T>(path);
  }
  post<T>(path: Route, body: unknown): Promise<T> {
    return this.request<T>(path, { method: 'POST', body: JSON.stringify(body) });
  }
  put<T>(path: Route, body: unknown): Promise<T> {
    return this.request<T>(path, { method: 'PUT', body: JSON.stringify(body) });
  }
}

export const jiraAsUser = (opts?: ClientOptions): RestClient => new RestClient((p, i) => api.asUser().requestJira(p, i), opts);
export const jiraAsApp = (opts?: ClientOptions): RestClient => new RestClient((p, i) => api.asApp().requestJira(p, i), opts);
export const confluenceAsUser = (opts?: ClientOptions): RestClient =>
  new RestClient((p, i) => api.asUser().requestConfluence(p, i), opts);

/** Runs tasks with bounded concurrency, preserving result order. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!, i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

// Typed wrappers around the Jira Cloud REST v3 endpoints the app uses.
import { route } from '@forge/api';
import type { AdfDoc } from '../../shared/domain/adf';
import type { RestClient } from './client';

export interface JiraUserRef {
  accountId: string;
  displayName?: string;
  emailAddress?: string;
  accountType?: string;
  active?: boolean;
}

export interface JiraStatus {
  name: string;
  statusCategory: { key: 'new' | 'indeterminate' | 'done' | 'undefined' | string };
}

export interface JiraAttachment {
  id: string;
  filename: string;
  mimeType?: string;
  size?: number;
}

export interface JiraIssueFields {
  summary?: string;
  description?: unknown;
  status?: JiraStatus;
  priority?: { id: string; name: string } | null;
  assignee?: JiraUserRef | null;
  reporter?: JiraUserRef | null;
  duedate?: string | null;
  labels?: string[];
  created?: string;
  updated?: string;
  resolutiondate?: string | null;
  issuetype?: { id: string; name: string };
  attachment?: JiraAttachment[];
  project?: { id: string; key: string };
}

export interface JiraIssue {
  id: string;
  key: string;
  fields: JiraIssueFields;
  properties?: Record<string, unknown>;
}

export interface SearchPage {
  issues: JiraIssue[];
  nextPageToken?: string;
  isLast?: boolean;
}

export async function searchJql(
  c: RestClient,
  jql: string,
  opts: { fields?: string[]; properties?: string[]; maxResults?: number; nextPageToken?: string } = {},
): Promise<SearchPage> {
  const body: Record<string, unknown> = {
    jql,
    fields: opts.fields ?? ['summary'],
    maxResults: opts.maxResults ?? 100,
  };
  if (opts.properties) body.properties = opts.properties;
  if (opts.nextPageToken) body.nextPageToken = opts.nextPageToken;
  const page = await c.post<SearchPage>(route`/rest/api/3/search/jql`, body);
  return { issues: page.issues ?? [], ...(page.nextPageToken ? { nextPageToken: page.nextPageToken } : {}), isLast: page.isLast ?? !page.nextPageToken };
}

/** Pages through a JQL search up to `cap` issues or until the time budget runs low. */
export async function searchAll(
  c: RestClient,
  jql: string,
  opts: { fields?: string[]; properties?: string[]; cap?: number } = {},
): Promise<{ issues: JiraIssue[]; truncated: boolean }> {
  const cap = opts.cap ?? 1000;
  const issues: JiraIssue[] = [];
  let token: string | undefined;
  for (;;) {
    const page = await searchJql(c, jql, { ...opts, maxResults: 100, ...(token ? { nextPageToken: token } : {}) });
    issues.push(...page.issues);
    token = page.nextPageToken;
    if (!token || page.isLast) return { issues, truncated: false };
    if (issues.length >= cap || c.remainingMs() < 5_000) return { issues, truncated: true };
  }
}

export async function approximateCount(c: RestClient, jql: string): Promise<number> {
  const r = await c.post<{ count: number }>(route`/rest/api/3/search/approximate-count`, { jql });
  return r.count;
}

export interface BulkCreateResult {
  issues: Array<{ id: string; key: string }>;
  errors: Array<{ failedElementNumber: number; elementErrors?: { errorMessages?: string[]; errors?: Record<string, string> }; status?: number }>;
}

export async function bulkCreate(c: RestClient, fieldsList: Array<Record<string, unknown>>): Promise<BulkCreateResult> {
  // The bulk endpoint returns 201 even when some elements fail; a 400 means all failed.
  const res = await c.raw(route`/rest/api/3/issue/bulk`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ issueUpdates: fieldsList.map((fields) => ({ fields })) }),
  });
  const text = await res.text();
  const parsed = (text ? JSON.parse(text) : {}) as Partial<BulkCreateResult>;
  return { issues: parsed.issues ?? [], errors: parsed.errors ?? [] };
}

export async function createIssue(c: RestClient, fields: Record<string, unknown>): Promise<{ id: string; key: string }> {
  return c.post(route`/rest/api/3/issue`, { fields });
}

export async function getIssue(c: RestClient, idOrKey: string, fields: string[], properties: string[] = []): Promise<JiraIssue | undefined> {
  const q = new URLSearchParams({ fields: fields.join(',') });
  if (properties.length > 0) q.set('properties', properties.join(','));
  return c.maybe<JiraIssue>(route`/rest/api/3/issue/${idOrKey}?${q}`);
}

export async function editIssue(c: RestClient, idOrKey: string, fields: Record<string, unknown>, update?: Record<string, unknown>): Promise<void> {
  const body: Record<string, unknown> = { fields };
  if (update) body.update = update;
  await c.put(route`/rest/api/3/issue/${idOrKey}`, body);
}

export interface Transition {
  id: string;
  name: string;
  to: JiraStatus;
}

export async function getTransitions(c: RestClient, idOrKey: string): Promise<Transition[]> {
  const r = await c.get<{ transitions: Transition[] }>(route`/rest/api/3/issue/${idOrKey}/transitions`);
  return r.transitions ?? [];
}

export async function transition(c: RestClient, idOrKey: string, transitionId: string): Promise<void> {
  await c.post(route`/rest/api/3/issue/${idOrKey}/transitions`, { transition: { id: transitionId } });
}

/**
 * Moves an issue to a status in the given category. Returns the new status
 * name, or undefined when no matching transition exists (we never guess).
 */
export async function transitionToCategory(c: RestClient, idOrKey: string, category: string, preferredName?: string): Promise<string | undefined> {
  const ts = await getTransitions(c, idOrKey);
  const candidates = ts.filter((t) => t.to.statusCategory.key === category);
  const pick = candidates.find((t) => preferredName && t.to.name.toLowerCase() === preferredName.toLowerCase()) ?? candidates[0];
  if (!pick) return undefined;
  await transition(c, idOrKey, pick.id);
  return pick.to.name;
}

export async function setIssueProperty(c: RestClient, idOrKey: string, key: string, value: unknown): Promise<void> {
  await c.put(route`/rest/api/3/issue/${idOrKey}/properties/${key}`, value);
}

export async function getIssueProperty<T>(c: RestClient, idOrKey: string, key: string): Promise<T | undefined> {
  const r = await c.maybe<{ key: string; value: T }>(route`/rest/api/3/issue/${idOrKey}/properties/${key}`);
  return r?.value;
}

export async function setProjectProperty(c: RestClient, projectIdOrKey: string, key: string, value: unknown): Promise<void> {
  await c.put(route`/rest/api/3/project/${projectIdOrKey}/properties/${key}`, value);
}

/** Whether the calling user holds every given project permission (asUser client). */
export async function hasProjectPermissions(c: RestClient, projectId: string, permissions: string[]): Promise<boolean> {
  const q = new URLSearchParams({ projectId, permissions: permissions.join(',') });
  const r = await c.get<{ permissions?: Record<string, { havePermission?: boolean }> }>(route`/rest/api/3/mypermissions?${q}`);
  return permissions.every((k) => r.permissions?.[k]?.havePermission === true);
}

export async function getProjectProperty<T>(c: RestClient, projectIdOrKey: string, key: string): Promise<T | undefined> {
  const r = await c.maybe<{ key: string; value: T }>(route`/rest/api/3/project/${projectIdOrKey}/properties/${key}`);
  return r?.value;
}

export interface JiraComment {
  id: string;
  author?: JiraUserRef;
  body?: unknown;
  created: string;
  updated?: string;
}

export async function addComment(c: RestClient, idOrKey: string, body: AdfDoc): Promise<JiraComment> {
  return c.post(route`/rest/api/3/issue/${idOrKey}/comment`, { body });
}

export async function getComments(c: RestClient, idOrKey: string, max = 200): Promise<JiraComment[]> {
  const out: JiraComment[] = [];
  let startAt = 0;
  for (;;) {
    const q = new URLSearchParams({ startAt: String(startAt), maxResults: '100', orderBy: 'created' });
    const page = await c.get<{ comments: JiraComment[]; total: number }>(route`/rest/api/3/issue/${idOrKey}/comment?${q}`);
    out.push(...(page.comments ?? []));
    startAt += page.comments?.length ?? 0;
    if (!page.comments?.length || startAt >= page.total || out.length >= max) return out;
  }
}

/** multipart/form-data body built by hand: Forge's fetch does not accept FormData. */
export function multipartBody(fileName: string, mimeType: string, bytes: Uint8Array): { body: ArrayBuffer; contentType: string } {
  const boundary = `----clashflow${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
  const safeName = fileName.replace(/["\r\n]/g, '_');
  const head = new TextEncoder().encode(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${safeName}"\r\nContent-Type: ${mimeType}\r\n\r\n`,
  );
  const tail = new TextEncoder().encode(`\r\n--${boundary}--\r\n`);
  const out = new Uint8Array(head.length + bytes.length + tail.length);
  out.set(head, 0);
  out.set(bytes, head.length);
  out.set(tail, head.length + bytes.length);
  return { body: out.buffer, contentType: `multipart/form-data; boundary=${boundary}` };
}

export async function uploadAttachment(c: RestClient, idOrKey: string, fileName: string, mimeType: string, bytes: Uint8Array): Promise<JiraAttachment> {
  const { body, contentType } = multipartBody(fileName, mimeType, bytes);
  const r = await c.request<JiraAttachment[]>(route`/rest/api/3/issue/${idOrKey}/attachments`, {
    method: 'POST',
    headers: { 'X-Atlassian-Token': 'no-check', 'Content-Type': contentType },
    body,
  });
  const first = r[0];
  if (!first) throw new Error('Attachment upload returned no attachment');
  return first;
}

export interface JiraProject {
  id: string;
  key: string;
  name: string;
}

export async function getProject(c: RestClient, idOrKey: string): Promise<JiraProject | undefined> {
  return c.maybe<JiraProject>(route`/rest/api/3/project/${idOrKey}`);
}

export interface IssueTypeRef {
  id: string;
  name: string;
  subtask?: boolean;
}

export async function getCreatableIssueTypes(c: RestClient, projectIdOrKey: string): Promise<IssueTypeRef[]> {
  const r = await c.get<{ issueTypes?: IssueTypeRef[]; values?: IssueTypeRef[] }>(
    route`/rest/api/3/issue/createmeta/${projectIdOrKey}/issuetypes?maxResults=100`,
  );
  return (r.issueTypes ?? r.values ?? []).filter((t) => !t.subtask);
}

export async function getPriorities(c: RestClient): Promise<Array<{ id: string; name: string }>> {
  try {
    const r = await c.get<{ values: Array<{ id: string; name: string }> }>(route`/rest/api/3/priority/search?maxResults=100`);
    return r.values ?? [];
  } catch {
    return c.get<Array<{ id: string; name: string }>>(route`/rest/api/3/priority`);
  }
}

export async function getProjectStatuses(c: RestClient, projectIdOrKey: string): Promise<Array<{ name: string; category: string }>> {
  const r = await c.get<Array<{ statuses: Array<{ name: string; statusCategory: { key: string } }> }>>(
    route`/rest/api/3/project/${projectIdOrKey}/statuses`,
  );
  const seen = new Map<string, string>();
  for (const t of r) for (const s of t.statuses) seen.set(s.name, s.statusCategory.key);
  return [...seen].map(([name, category]) => ({ name, category }));
}

export async function searchUsers(c: RestClient, query: string): Promise<JiraUserRef[]> {
  const q = new URLSearchParams({ query, maxResults: '5' });
  return c.get<JiraUserRef[]>(route`/rest/api/3/user/search?${q}`);
}

export async function getAttachmentContent(c: RestClient, id: string): Promise<Uint8Array> {
  const res = await c.raw(route`/rest/api/3/attachment/content/${id}`);
  if (!res.ok) throw new Error(`Attachment ${id}: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

/** Quotes a value for JQL string literals. */
export function jqlString(v: string): string {
  return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

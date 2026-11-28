// Import orchestration: plan (diff) → apply in small chunks → finish.
// The browser parses the BCF file and drives the chunks; every backend call
// stays well below the 25 s resolver limit.
import { diffTopic, type JiraIssueState, type PlanEntry } from '../../shared/domain/diff';
import type { ApplyItem, PlanTopic, Settings, TopicPayload } from '../../shared/domain/guards';
import {
  BCF_LABEL,
  COMMENTS_PROPERTY_KEY,
  MAX_PROPERTY_BYTES,
  PROPERTY_KEY,
  ROUNDS_PROPERTY_KEY,
  jsonBytes,
  datePart,
  jiraLabelsFor,
  jiraPriorityFor,
  statusCategoryFor,
  truncateSummary,
  type BcfIssueProperty,
  type CommentMapProperty,
  type HistoryEntry,
  type StatusCategory,
} from '../../shared/domain/model';
import { mapLimit } from '../jira/client';
import {
  addComment,
  bulkCreate,
  createIssue,
  editIssue,
  getIssue,
  getProjectProperty,
  jqlString,
  searchAll,
  searchJql,
  setIssueProperty,
  setProjectProperty,
  hasProjectPermissions,
  transitionToCategory,
  type JiraIssue,
} from '../jira/issues';
import { keys } from '../storage/kvs';
import { logError } from '../log';
import { loadSettings, priorityNameSet, resolveIssueTypeId, UserResolver, type AppCtx } from './context';
import type { ApplyResult, ImportListItem, ImportRecord, IssueRef } from '../../shared/domain/contract';
import { buildProperty, commentAdf, createFields, descriptionAdf, descriptionText, historyEntry, type CreateContext } from './mapping';

export type { ImportRecord, ApplyResult, IssueRef } from '../../shared/domain/contract';

const LIST_CAP = 200;
const pushCapped = <T>(list: T[], item: T): void => {
  if (list.length < LIST_CAP) list.push(item);
};

export const ISSUE_FIELDS = ['summary', 'description', 'status', 'priority', 'assignee', 'duedate', 'labels', 'updated'];

export function toJiraState(issue: JiraIssue): JiraIssueState {
  const f = issue.fields;
  const cat = f.status?.statusCategory.key;
  const s: JiraIssueState = {
    id: issue.id,
    key: issue.key,
    summary: f.summary ?? '',
    descriptionText: descriptionText(f.description),
    statusName: f.status?.name ?? 'Unknown',
    statusCategory: cat === 'done' || cat === 'indeterminate' ? cat : 'new',
    labels: f.labels ?? [],
  };
  if (f.priority?.name) s.priorityName = f.priority.name;
  if (f.assignee?.accountId) s.assigneeAccountId = f.assignee.accountId;
  if (f.assignee?.displayName) s.assigneeName = f.assignee.displayName;
  if (f.duedate) s.dueDate = f.duedate;
  if (f.updated) s.updated = f.updated;
  return s;
}

export function propertyOf(issue: JiraIssue): BcfIssueProperty | undefined {
  const p = issue.properties?.[PROPERTY_KEY];
  return p && typeof p === 'object' && 'topicGuid' in p ? (p as BcfIssueProperty) : undefined;
}

export function commentMapOf(issue: JiraIssue): CommentMapProperty {
  const p = issue.properties?.[COMMENTS_PROPERTY_KEY];
  return p && typeof p === 'object' && Array.isArray((p as CommentMapProperty).map) ? (p as CommentMapProperty) : { schema: 1, map: [] };
}

/** Finds existing issues for topic GUIDs: KVS mapping first (no index lag), JQL alias as fallback. */
export async function lookupIssues(ctx: AppCtx, guids: string[]): Promise<Map<string, IssueRef>> {
  const out = new Map<string, IssueRef>();
  const stored = await ctx.store.getMany<IssueRef>(guids.map((g) => keys.map(ctx.project.id, g)));
  for (const g of guids) {
    const ref = stored.get(keys.map(ctx.project.id, g));
    if (ref) out.set(g.toLowerCase(), ref);
  }
  const missing = guids.filter((g) => !out.has(g.toLowerCase()));
  for (let i = 0; i < missing.length; i += 50) {
    const slice = missing.slice(i, i + 50);
    try {
      const page = await searchJql(ctx.jira, `project = ${ctx.project.id} AND bcfTopicGuid in (${slice.map(jqlString).join(',')})`, {
        fields: ['summary'],
        properties: [PROPERTY_KEY],
        maxResults: 100,
      });
      for (const issue of page.issues) {
        const g = propertyOf(issue)?.topicGuid;
        if (g) out.set(g.toLowerCase(), { issueId: issue.id, issueKey: issue.key });
      }
    } catch {
      // The alias may not be indexed yet on a fresh install; KVS remains the source of truth.
    }
  }
  return out;
}

async function fetchByIds(ctx: AppCtx, ids: string[], fields: string[], properties: string[]): Promise<Map<string, JiraIssue>> {
  const out = new Map<string, JiraIssue>();
  for (let i = 0; i < ids.length; i += 100) {
    const slice = ids.slice(i, i + 100);
    const page = await searchJql(ctx.jira, `id in (${slice.join(',')})`, { fields, properties, maxResults: 100 });
    for (const issue of page.issues) out.set(issue.id, issue);
  }
  return out;
}

export async function planImport(ctx: AppCtx, topics: PlanTopic[]): Promise<{ entries: PlanEntry[]; unmappedUsers: string[] }> {
  const settings = await loadSettings(ctx);
  const refs = await lookupIssues(ctx, topics.map((t) => t.guid));
  const issues = await fetchByIds(ctx, [...new Set([...refs.values()].map((r) => r.issueId))], ISSUE_FIELDS, [PROPERTY_KEY, COMMENTS_PROPERTY_KEY]);
  const users = new UserResolver(ctx, settings);
  const entries = await mapLimit(topics, 4, async (t) => {
    const ref = refs.get(t.guid.toLowerCase());
    const issue = ref ? issues.get(ref.issueId) : undefined;
    if (ref && !issue) await ctx.store.delete(keys.map(ctx.project.id, t.guid)); // issue was deleted in Jira
    const prop = issue ? propertyOf(issue) : undefined;
    const needsAssignee = !!t.assignedTo && (!prop?.sync || prop.sync.assignedTo?.toLowerCase() !== t.assignedTo.toLowerCase());
    const incomingAssigneeId = needsAssignee ? await users.resolve(t.assignedTo) : undefined;
    return diffTopic({
      incoming: t,
      ...(prop ? { property: prop } : {}),
      ...(issue && prop ? { jira: toJiraState(issue) } : {}),
      existingCommentGuids: new Set(issue ? commentMapOf(issue).map.map(([g]) => g) : []),
      settings,
      ...(incomingAssigneeId ? { incomingAssigneeId } : {}),
    });
  });
  return { entries, unmappedUsers: [...users.unresolved] };
}

/** Open BCF issues of the project whose topic is not in the uploaded file. */
export async function planMissing(ctx: AppCtx, guids: string[]): Promise<Array<{ key: string; id: string; title: string; status: string; guid: string }>> {
  const present = new Set(guids.map((g) => g.toLowerCase()));
  const { issues } = await searchAll(ctx.jira, `project = ${ctx.project.id} AND labels = ${BCF_LABEL} AND statusCategory != Done ORDER BY key ASC`, {
    fields: ['summary', 'status'],
    properties: [PROPERTY_KEY],
    cap: 2000,
  });
  return issues
    .map((i) => ({ issue: i, prop: propertyOf(i) }))
    .filter(({ prop }) => prop && prop.origin !== 'jira' && !present.has(prop.topicGuid.toLowerCase()))
    .map(({ issue, prop }) => ({
      key: issue.key,
      id: issue.id,
      title: issue.fields.summary ?? '',
      status: issue.fields.status?.name ?? '',
      guid: prop!.topicGuid,
    }));
}

export function newImportId(now = Date.now()): string {
  return `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function startImport(
  ctx: AppCtx,
  input: { fileName: string; bcfVersion: string; totalTopics: number; warnings: number },
): Promise<ImportRecord> {
  const record: ImportRecord = {
    importId: newImportId(),
    at: new Date().toISOString(),
    ...(ctx.accountId ? { by: ctx.accountId } : {}),
    fileName: input.fileName,
    bcfVersion: input.bcfVersion,
    totalTopics: input.totalTopics,
    warnings: input.warnings,
    status: 'running',
    counts: { new: 0, updated: 0, resolved: 0, unchanged: 0, closed: 0, failed: 0 },
    created: [],
    updated: [],
    resolved: [],
    closed: [],
    failures: [],
    unmappedUsers: [],
  };
  await ctx.store.set(keys.importRecord(ctx.project.id, record.importId), record);
  const list = (await ctx.store.get<string[]>(keys.imports(ctx.project.id))) ?? [];
  await ctx.store.set(keys.imports(ctx.project.id), [record.importId, ...list].slice(0, 50));
  await ctx.store.set(keys.lastProject(), ctx.project);
  return record;
}

export async function getImportRecord(ctx: AppCtx, importId: string): Promise<ImportRecord | undefined> {
  return (
    (await ctx.store.get<ImportRecord>(keys.importRecord(ctx.project.id, importId))) ??
    (await listImports(ctx)).find((r) => r.importId === importId)
  );
}

async function listImportsLocal(ctx: AppCtx): Promise<ImportRecord[]> {
  const ids = (await ctx.store.get<string[]>(keys.imports(ctx.project.id))) ?? [];
  const recs = await ctx.store.getMany<ImportRecord>(ids.map((id) => keys.importRecord(ctx.project.id, id)));
  return ids.map((id) => recs.get(keys.importRecord(ctx.project.id, id))).filter((r): r is ImportRecord => !!r);
}

/**
 * Import rounds, newest first. Forge storage is per installation, so when the
 * Rovo agent runs in the Confluence installation the Jira-side KVS is empty:
 * fall back to the rounds mirrored on the Jira project property.
 */
export async function listImports(ctx: AppCtx): Promise<ImportRecord[]> {
  const local = await listImportsLocal(ctx);
  if (local.length > 0) return local;
  try {
    const mirrored = await getProjectProperty<{ schema: 1; rounds: ImportRecord[] }>(ctx.jira, ctx.project.id, ROUNDS_PROPERTY_KEY);
    return mirrored?.rounds ?? [];
  } catch {
    return [];
  }
}

const capList = (l: ImportListItem[], n: number): ImportListItem[] =>
  l.slice(0, n).map((i) => ({ ...i, title: i.title.slice(0, 100), ...(i.detail ? { detail: i.detail.slice(0, 80) } : {}) }));

export function compactRecord(r: ImportRecord, cap: number): ImportRecord {
  return {
    ...r,
    created: capList(r.created, cap),
    updated: capList(r.updated, cap),
    resolved: capList(r.resolved, cap),
    closed: capList(r.closed, cap),
    failures: r.failures.slice(0, 3).map((f) => ({ ...f, error: f.error.slice(0, 120) })),
    unmappedUsers: r.unmappedUsers.slice(0, 10),
  };
}

/** Mirrors the latest rounds onto a Jira project property (≤ 30 KB). Failures are logged, never fatal. */
export async function publishRounds(ctx: AppCtx): Promise<void> {
  const local = await listImportsLocal(ctx);
  for (const [count, cap] of [[5, 40], [4, 25], [3, 15], [2, 10], [1, 10]] as const) {
    const value = { schema: 1 as const, rounds: local.slice(0, count).map((r) => compactRecord(r, cap)) };
    if (jsonBytes(value) > MAX_PROPERTY_BYTES) continue;
    try {
      // The write runs asApp (project properties need project admin), so first make sure the
      // user who ran the import may edit issues in this project.
      if (ctx.appJira && !(await hasProjectPermissions(ctx.jira, ctx.project.id, ['BROWSE_PROJECTS', 'EDIT_ISSUES']))) return;
      await setProjectProperty(ctx.appJira ?? ctx.jira, ctx.project.id, ROUNDS_PROPERTY_KEY, value);
    } catch (e) {
      logError('Could not mirror import rounds to the project property', e);
    }
    return;
  }
}

/** Lookups shared by the batches of one import (saved between resolver calls). */
interface ImportCache {
  issueTypeId?: string;
  priorities?: string[];
  users: Record<string, string>;
}

interface ApplyEnv {
  cache: ImportCache;
  ctx: AppCtx;
  settings: Settings;
  importId: string;
  sourceFile: string;
  users: UserResolver;
  record: ImportRecord;
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message.slice(0, 500) : String(e).slice(0, 500);
}

async function addComments(env: ApplyEnv, issueKey: string, t: TopicPayload, cmap: CommentMapProperty): Promise<number> {
  const known = new Set(cmap.map.map(([g]) => g.toLowerCase()));
  const fresh = t.comments.filter((c) => !known.has(c.guid.toLowerCase())).sort((a, b) => a.date.localeCompare(b.date));
  for (const c of fresh) {
    const created = await addComment(env.ctx.jira, issueKey, commentAdf(c));
    cmap.map.push([c.guid, created.id]);
  }
  if (fresh.length > 0) await setIssueProperty(env.ctx.jira, issueKey, COMMENTS_PROPERTY_KEY, cmap);
  return fresh.length;
}

async function moveStatus(env: ApplyEnv, issueKey: string, t: TopicPayload, current: StatusCategory): Promise<string | undefined> {
  const desired = statusCategoryFor(t.topicStatus, env.settings);
  if (desired === current) return undefined;
  return transitionToCategory(env.ctx.jira, issueKey, desired);
}

async function finishCreated(env: ApplyEnv, item: ApplyItem, ref: IssueRef, assigneeId: string | undefined): Promise<ApplyResult> {
  const t = item.topic;
  const history: HistoryEntry[] = [historyEntry(env.importId, 'created', env.sourceFile)];
  const commentCount = await addComments(env, ref.issueKey, t, { schema: 1, map: [] });
  if (commentCount > 0) history.push(historyEntry(env.importId, 'comments', `${commentCount} comment(s)`));
  let movedTo: string | undefined;
  try {
    movedTo = await moveStatus(env, ref.issueKey, t, 'new');
    if (movedTo) history.push(historyEntry(env.importId, 'status', movedTo));
  } catch (e) {
    history.push(historyEntry(env.importId, 'status', `Could not set status: ${errorMessage(e)}`));
  }
  const prop = buildProperty(t, { importId: env.importId, sourceFile: env.sourceFile, history, ...(assigneeId ? { assigneeId } : {}) });
  await setIssueProperty(env.ctx.jira, ref.issueKey, PROPERTY_KEY, prop);
  await env.ctx.store.set(keys.map(env.ctx.project.id, t.guid), ref);
  pushCapped(env.record.created, { key: ref.issueKey, title: truncateSummary(t.title) });
  env.record.counts.new++;
  if (movedTo && statusCategoryFor(t.topicStatus, env.settings) === 'done') env.record.counts.resolved++;
  return { guid: t.guid, status: 'created', ...ref, uploadViewpoints: t.viewpoints.map((v) => v.guid), ...(movedTo ? { movedTo } : {}) };
}

async function createAll(env: ApplyEnv, items: ApplyItem[]): Promise<ApplyResult[]> {
  if (items.length === 0) return [];
  const issueTypeId = (env.cache.issueTypeId ??= await resolveIssueTypeId(env.ctx, env.settings));
  const priorityNames = new Set((env.cache.priorities ??= [...(await priorityNameSet(env.ctx))]));
  const assignees = await Promise.all(items.map((i) => env.users.resolve(i.topic.assignedTo)));
  const cctx = (i: number): CreateContext => ({
    projectId: env.ctx.project.id,
    issueTypeId,
    settings: env.settings,
    sourceFile: env.sourceFile,
    priorityNames,
    ...(assignees[i] ? { assigneeId: assignees[i] } : {}),
  });
  const bulk = await bulkCreate(env.ctx.jira, items.map((it, i) => createFields(it.topic, cctx(i))));
  const failedIdx = new Set(bulk.errors.map((e) => e.failedElementNumber));
  const refs: Array<IssueRef | undefined> = [];
  let ok = 0;
  for (let i = 0; i < items.length; i++) {
    if (failedIdx.has(i)) refs.push(undefined);
    else {
      const created = bulk.issues[ok++];
      refs.push(created ? { issueId: created.id, issueKey: created.key } : undefined);
    }
  }
  return mapLimit(items, 4, async (item, i) => {
    let ref = refs[i];
    let assigneeId = assignees[i];
    if (!ref) {
      // Retry alone with only the fields every create screen has (priority/assignee/due may be hidden).
      try {
        const c = await createIssue(env.ctx.jira, createFields(item.topic, cctx(i), true));
        ref = { issueId: c.id, issueKey: c.key };
        assigneeId = undefined;
      } catch (e) {
        env.record.counts.failed++;
        pushCapped(env.record.failures, { guid: item.topic.guid, title: item.topic.title, error: errorMessage(e) });
        return { guid: item.topic.guid, status: 'failed' as const, error: errorMessage(e), uploadViewpoints: [] };
      }
    }
    try {
      return await finishCreated(env, item, ref, assigneeId);
    } catch (e) {
      // The issue exists: keep the mapping so a retry updates instead of duplicating.
      await env.ctx.store.set(keys.map(env.ctx.project.id, item.topic.guid), ref);
      env.record.counts.failed++;
      pushCapped(env.record.failures, { guid: item.topic.guid, title: item.topic.title, error: errorMessage(e) });
      return { guid: item.topic.guid, status: 'failed' as const, ...ref, error: errorMessage(e), uploadViewpoints: item.topic.viewpoints.map((v) => v.guid) };
    }
  });
}

async function applyChange(env: ApplyEnv, item: ApplyItem, refreshOnly: boolean): Promise<ApplyResult> {
  const t = item.topic;
  const refs = await lookupIssues(env.ctx, [t.guid]);
  const ref = refs.get(t.guid.toLowerCase()) ?? (item.issueKey ? { issueId: item.issueKey, issueKey: item.issueKey } : undefined);
  const issue = ref ? await getIssue(env.ctx.jira, ref.issueId, ['summary', 'status', 'labels'], [PROPERTY_KEY, COMMENTS_PROPERTY_KEY]) : undefined;
  if (!issue) return { guid: t.guid, status: 'failed', error: 'The Jira issue for this topic no longer exists.', uploadViewpoints: [] };
  const prev = propertyOf(issue);
  const history: HistoryEntry[] = [];
  let assigneeId = prev?.sync?.assigneeAccountId;
  let movedTo: string | undefined;
  const applied: string[] = [];

  if (!refreshOnly) {
    const fields: Record<string, unknown> = {};
    for (const f of item.applyFields) {
      if (f === 'title') fields.summary = truncateSummary(t.title);
      else if (f === 'description') fields.description = descriptionAdf(t, env.sourceFile);
      else if (f === 'priority') {
        const p = jiraPriorityFor(t.priority, env.settings);
        if (p) fields.priority = { name: p };
      } else if (f === 'assignee') {
        const id = await env.users.resolve(t.assignedTo);
        if (id) {
          fields.assignee = { accountId: id };
          assigneeId = id;
        }
      } else if (f === 'dueDate') fields.duedate = datePart(t.dueDate) ?? null;
      else if (f === 'labels') {
        const desired = jiraLabelsFor(t, env.settings.labelPrefix);
        const current = issue.fields.labels ?? [];
        const keep = current.filter((l) => !l.startsWith('bcf-type-') || desired.includes(l));
        fields.labels = [...new Set([...keep, ...desired])];
      }
    }
    if (Object.keys(fields).length > 0) {
      await editIssue(env.ctx.jira, issue.key, fields);
      applied.push(...Object.keys(fields).map((k) => (k === 'summary' ? 'title' : k)));
    }
    if (item.applyFields.includes('status')) {
      const cat = issue.fields.status?.statusCategory.key;
      movedTo = await moveStatus(env, issue.key, t, cat === 'done' || cat === 'indeterminate' ? cat : 'new');
      if (movedTo) {
        history.push(historyEntry(env.importId, statusCategoryFor(t.topicStatus, env.settings) === 'done' ? 'closed' : 'status', movedTo));
      }
    }
    if (applied.length > 0) history.push(historyEntry(env.importId, 'updated', applied.join(', ')));
    const added = await addComments(env, issue.key, t, commentMapOf(issue));
    if (added > 0) history.push(historyEntry(env.importId, 'comments', `${added} new comment(s)`));
    const newVps = t.viewpoints.filter((v) => !prev?.viewpoints.some((p) => p.guid.toLowerCase() === v.guid.toLowerCase())).length;
    if (prev && newVps > 0) history.push(historyEntry(env.importId, 'viewpoints', `${newVps} new viewpoint(s)`));
  }

  const prop = buildProperty(t, {
    importId: refreshOnly && prev ? prev.lastImportId : env.importId,
    sourceFile: env.sourceFile,
    ...(prev ? { previous: prev } : {}),
    ...(assigneeId ? { assigneeId } : {}),
    history,
  });
  await setIssueProperty(env.ctx.jira, issue.key, PROPERTY_KEY, prop);
  await env.ctx.store.set(keys.map(env.ctx.project.id, t.guid), { issueId: issue.id, issueKey: issue.key });

  if (!refreshOnly && history.length > 0) {
    env.record.counts.updated++;
    const detail = history.map((h) => (h.change === 'closed' ? `resolved → ${h.detail ?? ''}` : h.detail ?? h.change)).join('; ');
    pushCapped(env.record.updated, { key: issue.key, title: truncateSummary(t.title), detail });
    if (movedTo && statusCategoryFor(t.topicStatus, env.settings) === 'done') {
      env.record.counts.resolved++;
      pushCapped(env.record.resolved, { key: issue.key, title: truncateSummary(t.title), detail: movedTo });
    }
  }
  const missingUploads = prop.viewpoints.filter((v) => !v.bcfvAttachmentId || (v.hasSnapshot && !v.snapshotAttachmentId)).map((v) => v.guid);
  return {
    guid: t.guid,
    status: refreshOnly ? 'refreshed' : 'updated',
    issueKey: issue.key,
    issueId: issue.id,
    uploadViewpoints: missingUploads,
    ...(movedTo ? { movedTo } : {}),
  };
}

export async function applyTopics(ctx: AppCtx, input: { importId: string; sourceFile: string; items: ApplyItem[] }): Promise<ApplyResult[]> {
  const record = await getImportRecord(ctx, input.importId);
  if (!record) throw new Error(`Unknown import ${input.importId}. Start the import again.`);
  const settings = await loadSettings(ctx);
  const cacheKey = keys.importCache(ctx.project.id, input.importId);
  const cache = (await ctx.store.get<ImportCache>(cacheKey)) ?? { users: {} };
  const users = new UserResolver(ctx, settings, cache.users);
  const env: ApplyEnv = { ctx, settings, importId: input.importId, sourceFile: input.sourceFile, users, record, cache };
  const created = await createAll(env, input.items.filter((i) => i.kind === 'new'));
  const others = await mapLimit(
    input.items.filter((i) => i.kind !== 'new'),
    3,
    async (item) => {
      try {
        return await applyChange(env, item, item.kind === 'refresh');
      } catch (e) {
        record.counts.failed++;
        pushCapped(record.failures, { guid: item.topic.guid, title: item.topic.title, error: errorMessage(e) });
        return { guid: item.topic.guid, status: 'failed' as const, error: errorMessage(e), uploadViewpoints: [] };
      }
    },
  );
  for (const u of env.users.unresolved) if (!record.unmappedUsers.includes(u) && record.unmappedUsers.length < 100) record.unmappedUsers.push(u);
  await ctx.store.set(keys.importRecord(ctx.project.id, input.importId), record);
  await ctx.store.set(cacheKey, { ...cache, users: users.snapshot() });
  return [...created, ...others];
}

export async function finishImport(
  ctx: AppCtx,
  input: { importId: string; closeIssueKeys: string[]; unchanged: number },
): Promise<ImportRecord> {
  const record = await getImportRecord(ctx, input.importId);
  if (!record) throw new Error(`Unknown import ${input.importId}.`);
  const closed = await mapLimit(input.closeIssueKeys, 4, async (key) => {
    try {
      const issue = await getIssue(ctx.jira, key, ['summary'], [PROPERTY_KEY]);
      if (!issue) return undefined;
      const to = await transitionToCategory(ctx.jira, key, 'done');
      if (!to) return undefined;
      const prev = propertyOf(issue);
      if (prev) {
        prev.history = [...prev.history, historyEntry(input.importId, 'closed', 'Not in the latest BCF file')].slice(-20);
        await setIssueProperty(ctx.jira, key, PROPERTY_KEY, prev);
      }
      return { key, title: issue.fields.summary ?? '', detail: to };
    } catch (e) {
      pushCapped(record.failures, { guid: '', title: key, error: `Could not close: ${errorMessage(e)}` });
      return undefined;
    }
  });
  for (const c of closed) if (c) pushCapped(record.closed, c);
  record.counts.closed = record.closed.length;
  record.counts.unchanged = input.unchanged;
  record.status = 'done';
  record.finishedAt = new Date().toISOString();
  await ctx.store.set(keys.importRecord(ctx.project.id, input.importId), record);
  await ctx.store.delete(keys.importCache(ctx.project.id, input.importId));
  await publishRounds(ctx);
  return record;
}

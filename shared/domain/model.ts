// Shared domain model: issue property schema, default settings, BCF ⇄ Jira
// value mappings and topic → payload conversion.
import type { BcfTopic } from '../bcf-core/types';
import { contentHash } from '../bcf-core/guid';
import { normalizeText } from './adf';
import { DEFAULT_DISCIPLINE_RULES, DEFAULT_STOREY_RULES, enrichTopic, type ElementIndex } from './enrich';
import type { CameraSummary, PlanTopic, Settings, TopicPayload } from './guards';

export const PROPERTY_KEY = 'bcf';
export const COMMENTS_PROPERTY_KEY = 'bcf-comments';
export const BCF_LABEL = 'bcf';
/** Project property mirroring recent import rounds, readable from every installation (Jira and Confluence storage are separate). */
export const ROUNDS_PROPERTY_KEY = 'clashflow-rounds';
export const MAX_PROPERTY_BYTES = 30 * 1024;

export type StatusCategory = 'new' | 'indeterminate' | 'done';
export type HistoryChange = 'created' | 'updated' | 'status' | 'comments' | 'viewpoints' | 'closed' | 'exported';

/** What BCF said about the topic at the last sync. Used for 3-way conflict detection. */
export interface SyncSnapshot {
  title: string;
  descriptionHash: string;
  topicStatus?: string;
  priority?: string;
  assignedTo?: string;
  /** Jira accountId we resolved `assignedTo` to, if any. */
  assigneeAccountId?: string;
  dueDate?: string;
  labels: string[];
  topicType?: string;
}

export interface ViewpointRecord {
  guid: string;
  snapshotAttachmentId?: string;
  bcfvAttachmentId?: string;
  hasSnapshot?: boolean;
  camera?: CameraSummary;
  componentCount?: number;
  componentsSample: string[];
}

export interface HistoryEntry {
  importId: string;
  at: string;
  change: HistoryChange;
  detail?: string;
}

/** Stored as the `bcf` issue property (≤ 32 KB, indexed for JQL). */
export interface BcfIssueProperty {
  schema: 1;
  topicGuid: string;
  topicType?: string;
  bcfStatus?: string;
  storey?: string;
  discipline?: string;
  sourceFile?: string;
  lastImportId: string;
  componentCount: number;
  modified?: string;
  author?: string;
  created?: string;
  ifcTypes?: string[];
  typeCounts?: Record<string, number>;
  elementNames?: string[];
  fingerprint?: string;
  lastSyncedAt?: string;
  sync?: SyncSnapshot;
  viewpoints: ViewpointRecord[];
  history: HistoryEntry[];
  origin: 'bcf' | 'jira';
}

/** Stored as the `bcf-comments` issue property: BCF comment GUID ⇄ Jira comment id. */
export interface CommentMapProperty {
  schema: 1;
  /** [bcfCommentGuid, jiraCommentId] */
  map: Array<[string, string]>;
}

export const DEFAULT_STATUS_MAP: Record<string, StatusCategory> = {
  open: 'new',
  new: 'new',
  reopened: 'new',
  'to do': 'new',
  active: 'indeterminate',
  'in progress': 'indeterminate',
  inprogress: 'indeterminate',
  assigned: 'indeterminate',
  pending: 'indeterminate',
  resolved: 'done',
  closed: 'done',
  done: 'done',
  approved: 'done',
};

/** Jira status category → BCF status used when Jira changed the status. */
export const DEFAULT_REVERSE_STATUS: Record<StatusCategory, string> = {
  new: 'Open',
  indeterminate: 'In Progress',
  done: 'Closed',
};

export const DEFAULT_PRIORITY_MAP: Record<string, string> = {
  critical: 'Highest',
  highest: 'Highest',
  high: 'High',
  major: 'High',
  normal: 'Medium',
  medium: 'Medium',
  minor: 'Low',
  low: 'Low',
  'on hold': 'Lowest',
  lowest: 'Lowest',
};

export function defaultSettings(): Settings {
  return {
    statusMap: { ...DEFAULT_STATUS_MAP },
    priorityMap: { ...DEFAULT_PRIORITY_MAP },
    userMap: {},
    labelPrefix: 'bcf-',
    storeyRules: [...DEFAULT_STOREY_RULES],
    disciplineRules: [...DEFAULT_DISCIPLINE_RULES],
  };
}

export function statusCategoryFor(bcfStatus: string | undefined, settings: Pick<Settings, 'statusMap'>): StatusCategory {
  if (!bcfStatus) return 'new';
  const key = bcfStatus.trim().toLowerCase();
  return settings.statusMap[key] ?? DEFAULT_STATUS_MAP[key] ?? 'new';
}

export function jiraPriorityFor(bcfPriority: string | undefined, settings: Pick<Settings, 'priorityMap'>): string | undefined {
  if (!bcfPriority) return undefined;
  const key = bcfPriority.trim().toLowerCase();
  return settings.priorityMap[key] ?? DEFAULT_PRIORITY_MAP[key];
}

/** Jira labels cannot contain spaces; keep them short and lower-case. */
export function normalizeLabel(label: string, prefix = ''): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}_.\-]/gu, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 200);
  return slug ? `${prefix}${slug}` : '';
}

export function typeLabel(topicType: string | undefined): string | undefined {
  if (!topicType) return undefined;
  const l = normalizeLabel(topicType);
  return l ? `bcf-type-${l}` : undefined;
}

/** Labels written to Jira for a topic: the marker label, the type label and the BCF labels. */
export function jiraLabelsFor(topic: { labels: string[]; topicType?: string }, prefix: string): string[] {
  const out = new Set<string>([BCF_LABEL]);
  const tl = typeLabel(topic.topicType);
  if (tl) out.add(tl);
  for (const l of topic.labels) {
    const n = normalizeLabel(l, prefix);
    if (n) out.add(n);
  }
  return [...out];
}

export function truncateSummary(title: string): string {
  const oneLine = title.replace(/\s+/g, ' ').trim();
  return oneLine.length <= 255 ? oneLine : `${oneLine.slice(0, 252)}...`;
}

/** Date part (YYYY-MM-DD) of an ISO date, as Jira's duedate expects. */
export function datePart(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  if (m) return m[1];
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? undefined : new Date(ms).toISOString().slice(0, 10);
}

export function descriptionHash(description: string | undefined): string {
  return contentHash(normalizeText(description));
}

/** Fingerprint of everything that matters for sync; equal fingerprints mean "unchanged". */
export function topicFingerprint(t: Omit<TopicPayload, 'fingerprint'> | Omit<PlanTopic, 'fingerprint'>): string {
  const commentPart =
    'comments' in t
      ? t.comments.map((c) => `${c.guid}:${contentHash(normalizeText(c.comment))}`).sort()
      : [];
  const vpPart = 'viewpoints' in t ? t.viewpoints.map((v) => v.guid).sort() : [];
  return contentHash(
    JSON.stringify([
      normalizeText(t.title),
      descriptionHash(t.description),
      t.topicType ?? '',
      (t.topicStatus ?? '').toLowerCase(),
      (t.priority ?? '').toLowerCase(),
      (t.assignedTo ?? '').toLowerCase(),
      datePart(t.dueDate) ?? '',
      [...t.labels].sort(),
      t.storey ?? '',
      t.discipline ?? '',
      commentPart,
      vpPart,
    ]),
  );
}

const MAX_COMPONENT_SAMPLE = 50;

/** Converts a parsed BCF topic into the backend payload, including enrichment. */
export function toTopicPayload(
  topic: BcfTopic,
  index: ElementIndex | undefined,
  settings: Pick<Settings, 'storeyRules' | 'disciplineRules'>,
): TopicPayload {
  const e = enrichTopic(topic, index, settings);
  const base: Omit<TopicPayload, 'fingerprint'> = {
    guid: topic.guid,
    title: topic.title.slice(0, 2000),
    labels: topic.labels.slice(0, 100),
    ifcTypes: e.ifcTypes,
    typeCounts: e.typeCounts,
    elementNames: e.elementNames,
    componentCount: e.componentCount,
    comments: topic.comments.slice(0, 500).map((c) => ({
      guid: c.guid,
      date: c.date,
      author: c.author.slice(0, 1000),
      comment: c.comment.slice(0, 30_000),
      ...(c.viewpointGuid ? { viewpointGuid: c.viewpointGuid } : {}),
    })),
    viewpoints: topic.viewpoints.slice(0, 50).map((vp) => {
      const comps = vp.visinfo?.components;
      const ids = [
        ...(comps?.selection ?? []),
        ...(comps?.coloring.flatMap((c) => c.components) ?? []),
      ]
        .map((c) => c.ifcGuid)
        .filter((g): g is string => !!g);
      const unique = [...new Set(ids)];
      const cam = vp.visinfo?.camera;
      return {
        guid: vp.guid,
        componentCount: unique.length,
        componentsSample: unique.slice(0, MAX_COMPONENT_SAMPLE),
        hasSnapshot: !!vp.snapshot && vp.snapshot.byteLength > 0,
        ...(cam
          ? {
              camera: {
                type: cam.type,
                viewPoint: cam.viewPoint,
                direction: cam.direction,
                up: cam.up,
                ...(cam.fov !== undefined ? { fov: cam.fov } : {}),
                ...(cam.viewToWorldScale !== undefined ? { viewToWorldScale: cam.viewToWorldScale } : {}),
              },
            }
          : {}),
      };
    }),
  };
  const optional: Array<[keyof TopicPayload, string | undefined]> = [
    ['description', topic.description?.slice(0, 30_000)],
    ['topicType', topic.topicType],
    ['topicStatus', topic.topicStatus],
    ['priority', topic.priority],
    ['assignedTo', topic.assignedTo],
    ['dueDate', topic.dueDate],
    ['creationDate', topic.creationDate],
    ['creationAuthor', topic.creationAuthor],
    ['modifiedDate', topic.modifiedDate],
    ['modifiedAuthor', topic.modifiedAuthor],
    ['stage', topic.stage],
    ['storey', e.storey],
    ['discipline', e.discipline],
  ];
  const rec = base as Record<string, unknown>;
  for (const [k, v] of optional) if (v !== undefined && v !== '') rec[k] = v;
  return { ...base, fingerprint: topicFingerprint(base) };
}

export function toPlanTopic(p: TopicPayload): PlanTopic {
  const { comments, viewpoints, ...rest } = p;
  return {
    ...rest,
    elementNames: [],
    typeCounts: {},
    commentGuids: comments.map((c) => c.guid),
    viewpointGuids: viewpoints.map((v) => v.guid),
  };
}

/** Byte length of a JSON value (UTF-8). */
export function jsonBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

/** Shrinks a property until it fits the Jira entity property limit (with margin). */
export function fitProperty(p: BcfIssueProperty, maxBytes = MAX_PROPERTY_BYTES): BcfIssueProperty {
  const out: BcfIssueProperty = { ...p, viewpoints: p.viewpoints.map((v) => ({ ...v })), history: [...p.history] };
  out.history = out.history.slice(-20);
  let sample = MAX_COMPONENT_SAMPLE;
  while (jsonBytes(out) > maxBytes && sample > 0) {
    sample = Math.floor(sample / 2);
    out.viewpoints = out.viewpoints.map((v) => ({ ...v, componentsSample: v.componentsSample.slice(0, sample) }));
  }
  while (jsonBytes(out) > maxBytes && out.history.length > 1) out.history = out.history.slice(Math.ceil(out.history.length / 2));
  if (jsonBytes(out) > maxBytes) {
    delete out.elementNames;
    delete out.typeCounts;
  }
  while (jsonBytes(out) > maxBytes && out.viewpoints.length > 1) out.viewpoints = out.viewpoints.slice(0, Math.ceil(out.viewpoints.length / 2));
  return out;
}

export function syncSnapshotOf(t: PlanTopic | TopicPayload, assigneeAccountId?: string): SyncSnapshot {
  const s: SyncSnapshot = {
    title: t.title,
    descriptionHash: descriptionHash(t.description),
    labels: [...t.labels],
  };
  if (t.topicStatus) s.topicStatus = t.topicStatus;
  if (t.priority) s.priority = t.priority;
  if (t.assignedTo) s.assignedTo = t.assignedTo;
  if (assigneeAccountId) s.assigneeAccountId = assigneeAccountId;
  const due = datePart(t.dueDate);
  if (due) s.dueDate = due;
  if (t.topicType) s.topicType = t.topicType;
  return s;
}

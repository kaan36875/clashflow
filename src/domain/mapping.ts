// BCF topic → Jira fields, ADF bodies and issue properties (IMPLEMENTATION_PLAN.md §4.1–4.2).
import { adfToText, textToAdf, type AdfDoc } from '../../shared/domain/adf';
import type { CommentPayload, Settings, TopicPayload } from '../../shared/domain/guards';
import {
  datePart,
  fitProperty,
  jiraLabelsFor,
  jiraPriorityFor,
  syncSnapshotOf,
  truncateSummary,
  type BcfIssueProperty,
  type HistoryEntry,
} from '../../shared/domain/model';

export const FOOTER_PREFIX = 'Imported from BCF';
export const COMMENT_SUFFIX = '(BCF)';

export function descriptionFooter(sourceFile: string | undefined, topicGuid: string): string {
  return `${FOOTER_PREFIX}${sourceFile ? ` · ${sourceFile}` : ''} · topic ${topicGuid}`;
}

export function descriptionAdf(t: TopicPayload, sourceFile: string | undefined): AdfDoc {
  return textToAdf(t.description ?? '', { footer: descriptionFooter(sourceFile, t.guid) });
}

/** Plain-text description of a Jira issue without the app's footer. */
export function descriptionText(description: unknown): string {
  return adfToText(description)
    .replace(new RegExp(`(?:^|\\n+)${FOOTER_PREFIX}[^\\n]*$`), '')
    .trim();
}

function formatDate(iso: string): string {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? iso : new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

export function commentHeader(c: Pick<CommentPayload, 'author' | 'date'>): string {
  return `💬 ${c.author || 'unknown'}, ${c.date ? formatDate(c.date) : 'no date'} ${COMMENT_SUFFIX}`;
}

export function commentAdf(c: CommentPayload): AdfDoc {
  return textToAdf(c.comment || '(empty comment)', { heading: commentHeader(c) });
}

const HEADER_RE = /^💬 (.*), (\d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC|no date) \(BCF\)\s*/u;

/** Splits an imported comment back into author/date/text. */
export function parseImportedComment(text: string): { author?: string; date?: string; comment: string } {
  const m = HEADER_RE.exec(text);
  if (!m) return { comment: text };
  const out: { author?: string; date?: string; comment: string } = { comment: text.slice(m[0].length).trim() };
  if (m[1] && m[1] !== 'unknown') out.author = m[1];
  if (m[2] && m[2] !== 'no date') out.date = new Date(m[2].replace(' UTC', 'Z').replace(' ', 'T')).toISOString();
  return out;
}

export interface CreateContext {
  projectId: string;
  issueTypeId: string;
  settings: Settings;
  sourceFile: string;
  assigneeId?: string;
  /** Names of priorities that exist on the site (lower-cased). */
  priorityNames: ReadonlySet<string>;
}

export function createFields(t: TopicPayload, ctx: CreateContext, minimal = false): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    project: { id: ctx.projectId },
    issuetype: { id: ctx.issueTypeId },
    summary: truncateSummary(t.title),
    description: descriptionAdf(t, ctx.sourceFile),
    labels: jiraLabelsFor(t, ctx.settings.labelPrefix),
  };
  if (minimal) return fields;
  const priority = jiraPriorityFor(t.priority, ctx.settings);
  if (priority && ctx.priorityNames.has(priority.toLowerCase())) fields.priority = { name: priority };
  const due = datePart(t.dueDate);
  if (due) fields.duedate = due;
  if (ctx.assigneeId) fields.assignee = { accountId: ctx.assigneeId };
  return fields;
}

export function historyEntry(importId: string, change: HistoryEntry['change'], detail?: string): HistoryEntry {
  return { importId, at: new Date().toISOString(), change, ...(detail ? { detail } : {}) };
}

/** Builds the issue property for a topic, merging viewpoint attachment ids and history from the previous value. */
export function buildProperty(
  t: TopicPayload,
  opts: { importId: string; sourceFile: string; previous?: BcfIssueProperty; assigneeId?: string; history: HistoryEntry[] },
): BcfIssueProperty {
  const prevVps = new Map((opts.previous?.viewpoints ?? []).map((v) => [v.guid.toLowerCase(), v]));
  const p: BcfIssueProperty = {
    schema: 1,
    topicGuid: t.guid,
    lastImportId: opts.importId,
    componentCount: t.componentCount,
    sourceFile: opts.sourceFile,
    fingerprint: t.fingerprint,
    lastSyncedAt: new Date().toISOString(),
    sync: syncSnapshotOf(t, opts.assigneeId ?? opts.previous?.sync?.assigneeAccountId),
    viewpoints: t.viewpoints.map((v) => {
      const prev = prevVps.get(v.guid.toLowerCase());
      return {
        guid: v.guid,
        componentCount: v.componentCount,
        componentsSample: v.componentsSample,
        hasSnapshot: v.hasSnapshot,
        ...(v.camera ? { camera: v.camera } : {}),
        ...(prev?.snapshotAttachmentId ? { snapshotAttachmentId: prev.snapshotAttachmentId } : {}),
        ...(prev?.bcfvAttachmentId ? { bcfvAttachmentId: prev.bcfvAttachmentId } : {}),
      };
    }),
    history: [...(opts.previous?.history ?? []), ...opts.history],
    origin: opts.previous?.origin ?? 'bcf',
  };
  const optional: Array<[keyof BcfIssueProperty, unknown]> = [
    ['topicType', t.topicType],
    ['bcfStatus', t.topicStatus],
    ['storey', t.storey],
    ['discipline', t.discipline],
    ['modified', t.modifiedDate ?? t.creationDate],
    ['author', t.creationAuthor],
    ['created', t.creationDate],
    ['ifcTypes', t.ifcTypes.length > 0 ? t.ifcTypes : undefined],
    ['typeCounts', t.typeCounts && Object.keys(t.typeCounts).length > 0 ? t.typeCounts : undefined],
    ['elementNames', t.elementNames && t.elementNames.length > 0 ? t.elementNames : undefined],
  ];
  const rec = p as unknown as Record<string, unknown>;
  for (const [k, v] of optional) if (v !== undefined && v !== '') rec[k] = v;
  // JQL date indexing expects an ISO date; drop unparseable values.
  if (p.modified && Number.isNaN(Date.parse(p.modified))) delete p.modified;
  return fitProperty(p);
}

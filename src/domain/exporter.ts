// Jira → BCF export data. The browser fetches attachments and writes the
// .bcfzip; this module maps Jira state back to BCF values, preserving the
// original GUIDs and BCF wording wherever Jira did not change the meaning.
import { stableGuid } from '../../shared/bcf-core/guid';
import { adfToText } from '../../shared/domain/adf';
import type { ExportComment, ExportPage, ExportTopic, ExportViewpoint } from '../../shared/domain/contract';
import type { Settings } from '../../shared/domain/guards';
import {
  BCF_LABEL,
  COMMENTS_PROPERTY_KEY,
  DEFAULT_REVERSE_STATUS,
  PROPERTY_KEY,
  fitProperty,
  jiraPriorityFor,
  normalizeLabel,
  statusCategoryFor,
  truncateSummary,
  type BcfIssueProperty,
  type CommentMapProperty,
  type StatusCategory,
} from '../../shared/domain/model';
import { mapLimit } from '../jira/client';
import { getComments, searchJql, setIssueProperty, type JiraIssue } from '../jira/issues';
import { keys } from '../storage/kvs';
import { loadSettings, type AppCtx } from './context';
import { commentMapOf, propertyOf } from './importer';
import { descriptionText, historyEntry, parseImportedComment } from './mapping';

const EXPORT_FIELDS = ['summary', 'description', 'status', 'priority', 'assignee', 'reporter', 'duedate', 'labels', 'created', 'updated', 'issuetype', 'attachment'];

export function reverseStatus(prop: BcfIssueProperty | undefined, category: StatusCategory, settings: Settings): string {
  if (prop?.bcfStatus && statusCategoryFor(prop.bcfStatus, settings) === category) return prop.bcfStatus;
  return DEFAULT_REVERSE_STATUS[category];
}

export function reversePriority(prop: BcfIssueProperty | undefined, jiraPriority: string | undefined, settings: Settings): string | undefined {
  if (!jiraPriority) return prop?.sync?.priority;
  const original = prop?.sync?.priority;
  if (original && jiraPriorityFor(original, settings)?.toLowerCase() === jiraPriority.toLowerCase()) return original;
  const entry = Object.entries(settings.priorityMap).find(([, v]) => v.toLowerCase() === jiraPriority.toLowerCase());
  return entry ? entry[0].replace(/\b\w/g, (c) => c.toUpperCase()) : jiraPriority;
}

/** BCF labels from Jira labels: drops marker/type labels and the prefix; keeps original spelling when unchanged. */
export function reverseLabels(prop: BcfIssueProperty | undefined, jiraLabels: string[], prefix: string): string[] {
  const own = jiraLabels.filter((l) => l !== BCF_LABEL && !l.startsWith('bcf-type-'));
  const original = prop?.sync?.labels ?? [];
  const originalNormalized = new Map(original.map((l) => [normalizeLabel(l, prefix), l]));
  return own.map((l) => originalNormalized.get(l) ?? (prefix && l.startsWith(prefix) ? l.slice(prefix.length) : l));
}

function statusCategoryOf(issue: JiraIssue): StatusCategory {
  const c = issue.fields.status?.statusCategory.key;
  return c === 'done' || c === 'indeterminate' ? c : 'new';
}

export async function getExportData(ctx: AppCtx, input: { jql: string; nextPageToken?: string }): Promise<ExportPage> {
  const settings = await loadSettings(ctx);
  const page = await searchJql(ctx.jira, input.jql, {
    fields: EXPORT_FIELDS,
    properties: [PROPERTY_KEY, COMMENTS_PROPERTY_KEY],
    maxResults: 25,
    ...(input.nextPageToken ? { nextPageToken: input.nextPageToken } : {}),
  });
  const warnings: string[] = [];
  const topics = await mapLimit(page.issues, 4, async (issue): Promise<ExportTopic> => {
    let prop = propertyOf(issue);
    const cmap = commentMapOf(issue);
    const f = issue.fields;

    // Issues created in Jira become new topics; persist the GUID so a re-import maps back.
    if (!prop) {
      prop = {
        schema: 1,
        topicGuid: stableGuid(`jira-issue:${issue.id}`),
        // No TopicType: a value here would add a bcf-type-* label on re-import (not idempotent).
        lastImportId: 'export',
        componentCount: 0,
        viewpoints: [],
        history: [historyEntry('export', 'exported', 'Created as a new BCF topic')],
        origin: 'jira',
      };
      try {
        await setIssueProperty(ctx.jira, issue.key, PROPERTY_KEY, fitProperty(prop));
        await ctx.store.set(keys.map(ctx.project.id, prop.topicGuid), { issueId: issue.id, issueKey: issue.key });
      } catch {
        warnings.push(`${issue.key}: could not store the new topic GUID (missing edit permission?). A re-import may create a duplicate.`);
      }
    }

    // Comments: BCF-origin comments keep their GUID; Jira comments get a stable one and are recorded.
    const byJiraId = new Map(cmap.map.map(([g, id]) => [id, g]));
    const jiraComments = await getComments(ctx.jira, issue.key);
    let cmapChanged = false;
    const comments: ExportComment[] = jiraComments.map((c) => {
      const text = adfToText(c.body);
      const known = byJiraId.get(c.id);
      if (known) {
        const parsed = parseImportedComment(text);
        return {
          guid: known,
          date: parsed.date ?? c.created,
          author: parsed.author ?? c.author?.emailAddress ?? c.author?.displayName ?? 'unknown',
          comment: parsed.comment,
        };
      }
      const guid = stableGuid(`jira-comment:${c.id}`);
      cmap.map.push([guid, c.id]);
      cmapChanged = true;
      const out: ExportComment = { guid, date: c.created, author: c.author?.emailAddress ?? c.author?.displayName ?? 'unknown', comment: text };
      if (c.updated && c.updated !== c.created) out.modifiedDate = c.updated;
      return out;
    });
    if (cmapChanged) {
      try {
        await setIssueProperty(ctx.jira, issue.key, COMMENTS_PROPERTY_KEY, cmap satisfies CommentMapProperty);
      } catch {
        warnings.push(`${issue.key}: could not record exported comment GUIDs.`);
      }
    }

    const category = statusCategoryOf(issue);
    const sync = prop.sync;
    const assignee = f.assignee;
    const assignedTo =
      assignee && sync?.assigneeAccountId === assignee.accountId && sync.assignedTo
        ? sync.assignedTo
        : assignee?.emailAddress ?? assignee?.displayName;
    const summary = f.summary ?? '';
    const viewpoints: ExportViewpoint[] = prop.viewpoints.map((v) => {
      const out: ExportViewpoint = { guid: v.guid, componentsSample: v.componentsSample };
      const exists = (id: string | undefined): id is string => !!id && !!f.attachment?.some((a) => a.id === id);
      if (exists(v.snapshotAttachmentId)) out.snapshotAttachmentId = v.snapshotAttachmentId;
      if (exists(v.bcfvAttachmentId)) out.bcfvAttachmentId = v.bcfvAttachmentId;
      if (v.camera) out.camera = v.camera;
      return out;
    });
    const t: ExportTopic = {
      issueKey: issue.key,
      guid: prop.topicGuid,
      title: sync && truncateSummary(sync.title) === summary ? sync.title : summary,
      topicStatus: reverseStatus(prop, category, settings),
      labels: reverseLabels(prop, f.labels ?? [], settings.labelPrefix),
      creationDate: prop.created ?? f.created ?? new Date().toISOString(),
      creationAuthor: prop.author ?? f.reporter?.emailAddress ?? f.reporter?.displayName ?? 'unknown',
      referenceLinks: [],
      comments,
      viewpoints,
      origin: prop.origin,
    };
    const description = descriptionText(f.description);
    if (description) t.description = description;
    if (prop.topicType) t.topicType = prop.topicType;
    const priority = reversePriority(prop, f.priority?.name, settings);
    if (priority) t.priority = priority;
    if (assignedTo) t.assignedTo = assignedTo;
    if (f.duedate) t.dueDate = f.duedate;
    if (f.updated) t.modifiedDate = f.updated;
    return t;
  });
  return { topics, warnings, ...(page.nextPageToken && !page.isLast ? { nextPageToken: page.nextPageToken } : {}) };
}

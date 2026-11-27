// Revision diff: compares an incoming BCF topic with the last synced BCF state
// (stored on the issue) and the current Jira state. A field is a conflict when
// both BCF and Jira changed it since the last sync.
import { normalizeText } from './adf';
import type { FieldKey, PlanTopic, Settings } from './guards';
import {
  datePart,
  descriptionHash,
  jiraLabelsFor,
  jiraPriorityFor,
  statusCategoryFor,
  truncateSummary,
  type BcfIssueProperty,
  type StatusCategory,
} from './model';

export interface JiraIssueState {
  id: string;
  key: string;
  summary: string;
  /** Description as plain text, without the "Imported from BCF" footer. */
  descriptionText: string;
  statusName: string;
  statusCategory: StatusCategory;
  priorityName?: string;
  assigneeAccountId?: string;
  assigneeName?: string;
  dueDate?: string;
  labels: string[];
  updated?: string;
}

export interface FieldChange {
  field: FieldKey;
  /** Current Jira value (display form). */
  from?: string;
  /** Incoming BCF value (display form). */
  to?: string;
  /** True when Jira was edited since the last sync and BCF also changed. */
  conflict: boolean;
}

export type PlanKind = 'new' | 'changed' | 'unchanged';

export interface PlanEntry {
  guid: string;
  title: string;
  kind: PlanKind;
  issueKey?: string;
  issueId?: string;
  changes: FieldChange[];
  newComments: number;
  newViewpoints: number;
  /** Unchanged in effect, but the stored fingerprint/property should be refreshed. */
  refresh: boolean;
  storey?: string;
  discipline?: string;
  topicStatus?: string;
}

const lower = (s: string | undefined): string => (s ?? '').trim().toLowerCase();

export interface DiffInput {
  incoming: PlanTopic;
  property?: BcfIssueProperty;
  jira?: JiraIssueState;
  existingCommentGuids: ReadonlySet<string>;
  settings: Pick<Settings, 'statusMap' | 'priorityMap' | 'labelPrefix'>;
  /** Jira accountId the incoming `assignedTo` resolves to, if any. */
  incomingAssigneeId?: string;
}

export function diffTopic(input: DiffInput): PlanEntry {
  const { incoming: t, property: prop, jira, settings } = input;
  const base: PlanEntry = {
    guid: t.guid,
    title: t.title,
    kind: 'new',
    changes: [],
    newComments: t.commentGuids.length,
    newViewpoints: t.viewpointGuids.length,
    refresh: false,
  };
  if (t.storey) base.storey = t.storey;
  if (t.discipline) base.discipline = t.discipline;
  if (t.topicStatus) base.topicStatus = t.topicStatus;
  if (!prop || !jira) return base;

  base.issueKey = jira.key;
  base.issueId = jira.id;
  base.newComments = t.commentGuids.filter((g) => !input.existingCommentGuids.has(g)).length;
  const knownVps = new Set(prop.viewpoints.map((v) => v.guid));
  base.newViewpoints = t.viewpointGuids.filter((g) => !knownVps.has(g)).length;

  if (prop.fingerprint && prop.fingerprint === t.fingerprint) {
    return { ...base, kind: 'unchanged', newComments: 0, newViewpoints: 0 };
  }

  const sync = prop.sync;
  const changes: FieldChange[] = [];
  const push = (field: FieldKey, from: string | undefined, to: string | undefined, conflict: boolean): void => {
    const c: FieldChange = { field, conflict };
    if (from !== undefined) c.from = from;
    if (to !== undefined) c.to = to;
    changes.push(c);
  };

  // Title
  const desiredSummary = truncateSummary(t.title);
  if ((!sync || normalizeText(sync.title) !== normalizeText(t.title)) && desiredSummary !== jira.summary) {
    push('title', jira.summary, desiredSummary, !!sync && jira.summary !== truncateSummary(sync.title));
  }

  // Description
  const incomingDesc = descriptionHash(t.description);
  const jiraDesc = descriptionHash(jira.descriptionText);
  if ((!sync || sync.descriptionHash !== incomingDesc) && incomingDesc !== jiraDesc) {
    push('description', jira.descriptionText.slice(0, 120), (t.description ?? '').slice(0, 120), !!sync && jiraDesc !== sync.descriptionHash);
  }

  // Status (compared by Jira status category)
  if (!sync || lower(sync.topicStatus) !== lower(t.topicStatus)) {
    const desired = statusCategoryFor(t.topicStatus, settings);
    if (desired !== jira.statusCategory) {
      const expected = sync ? statusCategoryFor(sync.topicStatus, settings) : jira.statusCategory;
      push('status', jira.statusName, t.topicStatus ?? 'Open', jira.statusCategory !== expected);
    }
  }

  // Priority
  if (!sync || lower(sync.priority) !== lower(t.priority)) {
    const desired = jiraPriorityFor(t.priority, settings);
    if (desired && desired !== jira.priorityName) {
      const expected = sync ? jiraPriorityFor(sync.priority, settings) : undefined;
      push('priority', jira.priorityName, desired, expected !== undefined && jira.priorityName !== expected);
    }
  }

  // Assignee
  if (!sync || lower(sync.assignedTo) !== lower(t.assignedTo)) {
    const desired = input.incomingAssigneeId;
    if (desired && desired !== jira.assigneeAccountId) {
      const edited = !!sync && (jira.assigneeAccountId ?? '') !== (sync.assigneeAccountId ?? '');
      push('assignee', jira.assigneeName ?? jira.assigneeAccountId ?? 'Unassigned', t.assignedTo, edited);
    }
  }

  // Due date
  const due = datePart(t.dueDate);
  if ((!sync || (sync.dueDate ?? '') !== (due ?? '')) && due && due !== jira.dueDate) {
    push('dueDate', jira.dueDate, due, !!sync && (jira.dueDate ?? '') !== (sync.dueDate ?? ''));
  }

  // Labels: additive only, never a conflict
  const desiredLabels = jiraLabelsFor(t, settings.labelPrefix);
  const added = desiredLabels.filter((l) => !jira.labels.includes(l));
  if (added.length > 0) push('labels', jira.labels.join(', '), added.join(', '), false);

  const kind: PlanKind = changes.length > 0 || base.newComments > 0 || base.newViewpoints > 0 ? 'changed' : 'unchanged';
  return { ...base, kind, changes, refresh: kind === 'unchanged' };
}

/** Fields applied by default: every change that is not a conflict. */
export function defaultApplyFields(entry: PlanEntry): FieldKey[] {
  return entry.changes.filter((c) => !c.conflict).map((c) => c.field);
}

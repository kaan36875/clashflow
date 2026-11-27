// Response types shared by the Forge backend and the Custom UI.
import type { BcfIssueProperty } from './model';
import type { PlanEntry } from './diff';
import type { Settings } from './guards';

export type { PlanEntry, FieldChange } from './diff';

export interface IssueRef {
  issueId: string;
  issueKey: string;
}

export interface ImportListItem {
  key: string;
  title: string;
  detail?: string;
}

export interface ImportRecord {
  importId: string;
  at: string;
  finishedAt?: string;
  by?: string;
  fileName: string;
  bcfVersion: string;
  totalTopics: number;
  warnings: number;
  status: 'running' | 'done';
  counts: { new: number; updated: number; resolved: number; unchanged: number; closed: number; failed: number };
  created: ImportListItem[];
  updated: ImportListItem[];
  resolved: ImportListItem[];
  closed: ImportListItem[];
  failures: Array<{ guid: string; title: string; error: string }>;
  unmappedUsers: string[];
}

export interface ApplyResult {
  guid: string;
  status: 'created' | 'updated' | 'refreshed' | 'failed';
  issueKey?: string;
  issueId?: string;
  error?: string;
  /** Viewpoints whose snapshot / .bcfv still need to be uploaded as attachments. */
  uploadViewpoints: string[];
  movedTo?: string;
}

export interface PlanResponse {
  entries: PlanEntry[];
  unmappedUsers: string[];
}

export interface MissingTopic {
  key: string;
  id: string;
  title: string;
  status: string;
  guid: string;
}

export interface OverviewIssue {
  key: string;
  summary: string;
  status: string;
  statusCategory: 'new' | 'indeterminate' | 'done';
  storey?: string;
  discipline?: string;
  topicType?: string;
  priority?: string;
  assignee?: string;
  assigneeEmail?: string;
  dueDate?: string;
  overdue: boolean;
  created?: string;
  updated?: string;
  lastImportId?: string;
  createdInImport?: string;
  componentCount?: number;
}

export interface MatrixCell {
  open: number;
  total: number;
}

export interface Overview {
  projectKey: string;
  total: number;
  open: number;
  inProgress: number;
  done: number;
  overdue: number;
  newThisRound: number;
  resolvedThisRound: number;
  storeys: string[];
  disciplines: string[];
  matrix: Record<string, Record<string, MatrixCell>>;
  latestImport?: ImportRecord;
  truncated: boolean;
}

export interface IssueBcfResponse {
  issueKey: string;
  issueId: string;
  summary: string;
  property?: BcfIssueProperty;
  attachments: Array<{ id: string; filename: string; mimeType?: string; size?: number }>;
  thumbs: Record<string, string>;
  comments: number;
}

export interface ExportViewpoint {
  guid: string;
  snapshotAttachmentId?: string;
  bcfvAttachmentId?: string;
  camera?: NonNullable<BcfIssueProperty['viewpoints'][number]['camera']>;
  componentsSample: string[];
}

export interface ExportComment {
  guid: string;
  date: string;
  author: string;
  comment: string;
  modifiedDate?: string;
}

export interface ExportTopic {
  issueKey: string;
  guid: string;
  title: string;
  description?: string;
  topicType?: string;
  topicStatus: string;
  priority?: string;
  labels: string[];
  assignedTo?: string;
  dueDate?: string;
  creationDate: string;
  creationAuthor: string;
  modifiedDate?: string;
  stage?: string;
  referenceLinks: string[];
  comments: ExportComment[];
  viewpoints: ExportViewpoint[];
  origin: 'bcf' | 'jira';
}

export interface ExportPage {
  topics: ExportTopic[];
  nextPageToken?: string;
  warnings: string[];
}

export interface ProjectMeta {
  issueTypes: Array<{ id: string; name: string }>;
  priorities: string[];
  statuses: Array<{ name: string; category: string }>;
}

export interface SettingsResponse {
  settings: Settings;
  meta: ProjectMeta;
}

export interface ReportResult {
  url: string;
  title: string;
  pageId: string;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

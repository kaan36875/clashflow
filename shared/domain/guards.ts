// zod schemas for every payload that crosses the browser → backend boundary.
// The backend validates with these before touching Jira; the frontend builds
// payloads with the inferred types.
import { z } from 'zod';

const guid = z.string().min(1).max(64);
const shortText = z.string().max(1000);
const vec3 = z.tuple([z.number(), z.number(), z.number()]);

export const CameraSchema = z.object({
  type: z.enum(['perspective', 'orthogonal']),
  viewPoint: vec3,
  direction: vec3,
  up: vec3,
  fov: z.number().optional(),
  viewToWorldScale: z.number().optional(),
});
export type CameraSummary = z.infer<typeof CameraSchema>;

export const CommentPayloadSchema = z.object({
  guid,
  date: z.string().max(64),
  author: shortText,
  comment: z.string().max(30_000),
  viewpointGuid: guid.optional(),
});
export type CommentPayload = z.infer<typeof CommentPayloadSchema>;

export const ViewpointPayloadSchema = z.object({
  guid,
  camera: CameraSchema.optional(),
  componentCount: z.number().int().nonnegative(),
  componentsSample: z.array(z.string().max(64)).max(50),
  hasSnapshot: z.boolean(),
});
export type ViewpointPayload = z.infer<typeof ViewpointPayloadSchema>;

/** Everything the backend needs to create or update one issue from a BCF topic. */
export const TopicPayloadSchema = z.object({
  guid,
  title: z.string().min(1).max(2000),
  description: z.string().max(30_000).optional(),
  topicType: shortText.optional(),
  topicStatus: shortText.optional(),
  priority: shortText.optional(),
  labels: z.array(shortText).max(100),
  assignedTo: shortText.optional(),
  dueDate: z.string().max(64).optional(),
  creationDate: z.string().max(64).optional(),
  creationAuthor: shortText.optional(),
  modifiedDate: z.string().max(64).optional(),
  modifiedAuthor: shortText.optional(),
  stage: shortText.optional(),
  storey: shortText.optional(),
  discipline: shortText.optional(),
  ifcTypes: z.array(z.string().max(100)).max(100),
  typeCounts: z.record(z.string(), z.number()).optional(),
  elementNames: z.array(shortText).max(20).optional(),
  componentCount: z.number().int().nonnegative(),
  fingerprint: z.string().max(64),
  comments: z.array(CommentPayloadSchema).max(500),
  viewpoints: z.array(ViewpointPayloadSchema).max(50),
});
export type TopicPayload = z.infer<typeof TopicPayloadSchema>;

/** Compact version of a topic used to plan an import (diff against Jira). */
export const PlanTopicSchema = TopicPayloadSchema.omit({ comments: true, viewpoints: true }).extend({
  commentGuids: z.array(guid).max(500),
  viewpointGuids: z.array(guid).max(50),
});
export type PlanTopic = z.infer<typeof PlanTopicSchema>;

export const PlanImportSchema = z.object({
  topics: z.array(PlanTopicSchema).min(1).max(50),
});

export const PlanMissingSchema = z.object({
  guids: z.array(guid).max(5000),
});

export const StartImportSchema = z.object({
  fileName: z.string().min(1).max(255),
  bcfVersion: z.string().max(10),
  totalTopics: z.number().int().nonnegative(),
  warnings: z.number().int().nonnegative().default(0),
});

export const FieldKeySchema = z.enum(['title', 'description', 'status', 'priority', 'assignee', 'dueDate', 'labels', 'type']);
export type FieldKey = z.infer<typeof FieldKeySchema>;

export const ApplyItemSchema = z.object({
  topic: TopicPayloadSchema,
  kind: z.enum(['new', 'changed', 'refresh']),
  issueKey: z.string().max(50).optional(),
  /** For "changed": which fields the user agreed to overwrite with BCF values. */
  applyFields: z.array(FieldKeySchema).default([]),
});
export type ApplyItem = z.infer<typeof ApplyItemSchema>;

export const ApplyTopicsSchema = z.object({
  importId: z.string().min(1).max(64),
  sourceFile: z.string().max(255),
  items: z.array(ApplyItemSchema).min(1).max(10),
});

export const LinkAttachmentsSchema = z.object({
  issueKey: z.string().min(1).max(50),
  viewpoints: z
    .array(
      z.object({
        guid,
        snapshotAttachmentId: z.string().max(32).optional(),
        bcfvAttachmentId: z.string().max(32).optional(),
      }),
    )
    .max(50),
});

export const SaveThumbSchema = z.object({
  issueId: z.string().min(1).max(32),
  viewpointGuid: guid,
  /** data: URL of a small JPEG (≤ 40 KB of base64). */
  dataUrl: z.string().startsWith('data:image/').max(40_000),
});

export const UploadAttachmentSchema = z.object({
  issueKey: z.string().min(1).max(50),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().max(100),
  /** Base64 file content (fallback path; ≤ ~350 KB of binary). */
  base64: z.string().max(480_000),
});

export const FinishImportSchema = z.object({
  importId: z.string().min(1).max(64),
  closeIssueKeys: z.array(z.string().max(50)).max(500).default([]),
});

export const ExportDataSchema = z.object({
  jql: z.string().min(1).max(4000),
  nextPageToken: z.string().max(2000).optional(),
});

export const EnrichRuleSchema = z.object({ pattern: z.string().min(1).max(500), value: z.string().min(1).max(100) });

export const SettingsSchema = z.object({
  issueTypeId: z.string().max(32).optional(),
  statusMap: z.record(z.string(), z.enum(['new', 'indeterminate', 'done'])),
  priorityMap: z.record(z.string(), z.string().max(100)),
  userMap: z.record(z.string(), z.string().max(128)),
  labelPrefix: z.string().max(20),
  storeyRules: z.array(EnrichRuleSchema).max(50),
  disciplineRules: z.array(EnrichRuleSchema).max(50),
});
export type Settings = z.infer<typeof SettingsSchema>;

export const ReportSchema = z.object({
  spaceKey: z.string().min(1).max(255),
  title: z.string().max(255).optional(),
});

export const IssueKeySchema = z.object({ issueKey: z.string().min(1).max(50) });
export const ImportIdSchema = z.object({ importId: z.string().min(1).max(64) });

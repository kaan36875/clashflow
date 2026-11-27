// Issue panel data, attachment linking and thumbnails.
import type { IssueBcfResponse, ProjectMeta } from '../../shared/domain/contract';
import { COMMENTS_PROPERTY_KEY, PROPERTY_KEY, fitProperty } from '../../shared/domain/model';
import { getCreatableIssueTypes, getIssue, getPriorities, getProjectStatuses, setIssueProperty, uploadAttachment } from '../jira/issues';
import { keys } from '../storage/kvs';
import type { AppCtx } from './context';
import { commentMapOf, propertyOf } from './importer';

export async function getIssueBcf(ctx: AppCtx, issueKey: string): Promise<IssueBcfResponse> {
  const issue = await getIssue(ctx.jira, issueKey, ['summary', 'attachment'], [PROPERTY_KEY, COMMENTS_PROPERTY_KEY]);
  if (!issue) throw new Error(`Issue ${issueKey} was not found or you cannot see it.`);
  const property = propertyOf(issue);
  const thumbs: Record<string, string> = {};
  if (property && property.viewpoints.length > 0) {
    const found = await ctx.store.getMany<string>(property.viewpoints.map((v) => keys.thumb(issue.id, v.guid)));
    for (const v of property.viewpoints) {
      const t = found.get(keys.thumb(issue.id, v.guid));
      if (t) thumbs[v.guid] = t;
    }
  }
  const out: IssueBcfResponse = {
    issueKey: issue.key,
    issueId: issue.id,
    summary: issue.fields.summary ?? '',
    attachments: (issue.fields.attachment ?? []).map((a) => ({
      id: a.id,
      filename: a.filename,
      ...(a.mimeType ? { mimeType: a.mimeType } : {}),
      ...(a.size !== undefined ? { size: a.size } : {}),
    })),
    thumbs,
    comments: commentMapOf(issue).map.length,
  };
  if (property) out.property = property;
  return out;
}

export async function linkAttachments(
  ctx: AppCtx,
  input: { issueKey: string; viewpoints: Array<{ guid: string; snapshotAttachmentId?: string; bcfvAttachmentId?: string }> },
): Promise<void> {
  const issue = await getIssue(ctx.jira, input.issueKey, ['summary'], [PROPERTY_KEY]);
  const prop = issue ? propertyOf(issue) : undefined;
  if (!issue || !prop) throw new Error(`${input.issueKey} has no BCF data.`);
  for (const link of input.viewpoints) {
    const vp = prop.viewpoints.find((v) => v.guid.toLowerCase() === link.guid.toLowerCase());
    if (!vp) continue;
    if (link.snapshotAttachmentId) vp.snapshotAttachmentId = link.snapshotAttachmentId;
    if (link.bcfvAttachmentId) vp.bcfvAttachmentId = link.bcfvAttachmentId;
  }
  await setIssueProperty(ctx.jira, issue.key, PROPERTY_KEY, fitProperty(prop));
}

export async function saveThumb(ctx: AppCtx, input: { issueId: string; viewpointGuid: string; dataUrl: string }): Promise<void> {
  // Only users who can see the issue may store its thumbnail.
  const issue = await getIssue(ctx.jira, input.issueId, ['summary']);
  if (!issue) throw new Error('Issue not found.');
  await ctx.store.set(keys.thumb(issue.id, input.viewpointGuid), input.dataUrl);
}

/** Fallback upload path (Spike A2): base64 from the browser, multipart from the backend. */
export async function uploadAttachmentFromBase64(
  ctx: AppCtx,
  input: { issueKey: string; fileName: string; mimeType: string; base64: string },
): Promise<{ id: string }> {
  const bytes = Uint8Array.from(Buffer.from(input.base64, 'base64'));
  const a = await uploadAttachment(ctx.jira, input.issueKey, input.fileName, input.mimeType, bytes);
  return { id: a.id };
}

export async function getProjectMeta(ctx: AppCtx): Promise<ProjectMeta> {
  const [types, priorities, statuses] = await Promise.all([
    getCreatableIssueTypes(ctx.jira, ctx.project.id).catch(() => []),
    getPriorities(ctx.jira).catch(() => []),
    getProjectStatuses(ctx.jira, ctx.project.id).catch(() => []),
  ]);
  return {
    issueTypes: types.map((t) => ({ id: t.id, name: t.name })),
    priorities: priorities.map((p) => p.name),
    statuses,
  };
}

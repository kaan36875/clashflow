// Browser side of the import: parse → plan → apply in size-bounded chunks →
// upload snapshots/viewpoints → finish. No React here.
import { readBcf, visInfoXml21, BcfError, type BcfArchive, type BcfTopic, type BcfWarning } from '@shared/bcf-core';
import { defaultApplyFields, type PlanEntry } from '@shared/domain/diff';
import { parseElementIndex, type ElementIndex } from '@shared/domain/enrich';
import type { ApplyResult, ImportRecord, MissingTopic, PlanResponse } from '@shared/domain/contract';
import type { ApplyItem, FieldKey, Settings, TopicPayload } from '@shared/domain/guards';
import { toPlanTopic, toTopicPayload } from '@shared/domain/model';
import { call, callWithRetry, errorText, mapLimit, mimeOf, thumbnailDataUrl, uploadAttachment } from '../api';

export interface ParsedFile {
  fileName: string;
  archive: BcfArchive;
  warnings: BcfWarning[];
  payloads: TopicPayload[];
  topics: Map<string, BcfTopic>;
  indexSize: number;
}

const MAX_INVOKE_BYTES = 350_000;

export function humanBcfError(e: unknown): string {
  if (e instanceof BcfError) {
    switch (e.code) {
      case 'not-a-zip':
        return 'This file is not a BCF archive. Export a .bcf or .bcfzip file from your coordination tool and try again.';
      case 'not-bcf':
        return 'This ZIP file does not contain any BCF topics (no markup.bcf files were found).';
      case 'too-large':
      case 'too-many-entries':
        return `${e.message} Split the clash report into smaller BCF files.`;
      case 'empty':
        return 'The archive is empty.';
    }
  }
  return errorText(e);
}

export function parseIndexFile(text: string): ElementIndex {
  const idx = parseElementIndex(text);
  if (!idx) throw new Error('The element index must be a JSON object of the form { "<IfcGuid>": { "t": "IfcColumn", "s": "Level 3" } }.');
  return idx;
}

export async function parseFile(fileName: string, bytes: Uint8Array, index: ElementIndex | undefined, settings: Settings): Promise<ParsedFile> {
  const { archive, warnings } = await readBcf(bytes);
  const payloads = archive.topics.map((t) => toTopicPayload(t, index, settings));
  return {
    fileName,
    archive,
    warnings,
    payloads,
    topics: new Map(archive.topics.map((t) => [t.guid, t])),
    indexSize: index ? Object.keys(index).length : 0,
  };
}

const size = (v: unknown): number => new TextEncoder().encode(JSON.stringify(v)).byteLength;

/** Splits items into chunks bounded by count and serialized size (Forge invoke payload limit). */
export function chunkBySize<T>(items: T[], maxCount: number, maxBytes = MAX_INVOKE_BYTES): T[][] {
  const out: T[][] = [];
  let cur: T[] = [];
  let curBytes = 0;
  for (const it of items) {
    const b = size(it);
    if (cur.length > 0 && (cur.length >= maxCount || curBytes + b > maxBytes)) {
      out.push(cur);
      cur = [];
      curBytes = 0;
    }
    cur.push(it);
    curBytes += b;
  }
  if (cur.length > 0) out.push(cur);
  return out;
}

/** Keeps a single topic under the invoke limit by shortening very long comments. */
function fitTopic(t: TopicPayload): TopicPayload {
  if (size(t) <= MAX_INVOKE_BYTES - 10_000) return t;
  const comments = t.comments.map((c) => ({ ...c, comment: c.comment.length > 2000 ? `${c.comment.slice(0, 2000)}… (truncated)` : c.comment }));
  return { ...t, comments, description: t.description?.slice(0, 10_000) };
}

export interface Plan {
  entries: PlanEntry[];
  missing: MissingTopic[];
  unmappedUsers: string[];
}

export async function planAll(parsed: ParsedFile, onProgress: (done: number, total: number) => void): Promise<Plan> {
  const planTopics = parsed.payloads.map(toPlanTopic);
  const chunks = chunkBySize(planTopics, 50);
  const entries: PlanEntry[] = [];
  const unmapped = new Set<string>();
  let done = 0;
  onProgress(0, planTopics.length);
  for (const chunk of chunks) {
    const r = await callWithRetry<PlanResponse>('planImport', { topics: chunk });
    entries.push(...r.entries);
    r.unmappedUsers.forEach((u) => unmapped.add(u));
    done += chunk.length;
    onProgress(done, planTopics.length);
  }
  const missing = await callWithRetry<MissingTopic[]>('planMissing', { guids: parsed.payloads.map((p) => p.guid) });
  return { entries, missing, unmappedUsers: [...unmapped] };
}

export interface Decisions {
  /** Per topic: the fields to overwrite (defaults to non-conflicting changes). */
  applyFields: Map<string, FieldKey[]>;
  closeKeys: string[];
  /** Skip uploading snapshot/viewpoint attachments (faster). */
  skipAttachments?: boolean;
}

export interface ProgressEvent {
  phase: 'starting' | 'issues' | 'attachments' | 'finishing' | 'done';
  done: number;
  total: number;
  message?: string;
}

export interface RunOutcome {
  record: ImportRecord;
  results: ApplyResult[];
  attachmentWarnings: string[];
}

async function uploadViewpoints(parsed: ParsedFile, r: ApplyResult): Promise<string[]> {
  const warnings: string[] = [];
  const topic = parsed.topics.get(r.guid);
  if (!topic || !r.issueKey || !r.issueId) return warnings;
  const links: Array<{ guid: string; snapshotAttachmentId?: string; bcfvAttachmentId?: string }> = [];
  for (const guid of r.uploadViewpoints) {
    const vp = topic.viewpoints.find((v) => v.guid === guid);
    if (!vp) continue;
    const link: { guid: string; snapshotAttachmentId?: string; bcfvAttachmentId?: string } = { guid };
    try {
      const xml = visInfoXml21(vp.guid, vp.visinfo);
      link.bcfvAttachmentId = await uploadAttachment(r.issueKey, `bcf-viewpoint-${vp.guid}.bcfv`, 'application/xml', new TextEncoder().encode(xml));
    } catch (e) {
      warnings.push(`${r.issueKey}: viewpoint file not attached (${errorText(e)}).`);
    }
    if (vp.snapshot && vp.snapshot.byteLength > 0) {
      const mime = mimeOf(vp.snapshot);
      try {
        link.snapshotAttachmentId = await uploadAttachment(r.issueKey, `bcf-snapshot-${vp.guid}.${mime === 'image/jpeg' ? 'jpg' : 'png'}`, mime, vp.snapshot);
      } catch (e) {
        warnings.push(`${r.issueKey}: snapshot not attached (${errorText(e)}).`);
      }
      try {
        await callWithRetry('saveThumb', { issueId: r.issueId, viewpointGuid: vp.guid, dataUrl: await thumbnailDataUrl(vp.snapshot) });
      } catch (e) {
        warnings.push(`${r.issueKey}: thumbnail not stored (${errorText(e)}).`);
      }
    }
    links.push(link);
  }
  if (links.length > 0) {
    try {
      await callWithRetry('linkAttachments', { issueKey: r.issueKey, viewpoints: links });
    } catch (e) {
      warnings.push(`${r.issueKey}: could not link attachments to the BCF data (${errorText(e)}).`);
    }
  }
  return warnings;
}

export async function runImport(parsed: ParsedFile, plan: Plan, decisions: Decisions, onProgress: (e: ProgressEvent) => void): Promise<RunOutcome> {
  const byGuid = new Map(parsed.payloads.map((p) => [p.guid, p]));
  const items: ApplyItem[] = plan.entries
    .filter((e) => e.kind !== 'unchanged' || e.refresh)
    .map((e) => ({
      topic: fitTopic(byGuid.get(e.guid)!),
      kind: e.kind === 'unchanged' ? ('refresh' as const) : e.kind,
      ...(e.issueKey ? { issueKey: e.issueKey } : {}),
      applyFields: decisions.applyFields.get(e.guid) ?? defaultApplyFields(e),
    }));
  onProgress({ phase: 'starting', done: 0, total: items.length });
  const record = await call<ImportRecord>('startImport', {
    fileName: parsed.fileName,
    bcfVersion: parsed.archive.version,
    totalTopics: parsed.payloads.length,
    warnings: parsed.warnings.length,
  });

  const results: ApplyResult[] = [];
  const chunks = chunkBySize(items, 5);
  let done = 0;
  for (const chunk of chunks) {
    try {
      results.push(...(await callWithRetry<ApplyResult[]>('applyTopics', { importId: record.importId, sourceFile: parsed.fileName, items: chunk })));
    } catch (e) {
      // Keep going: report the whole chunk as failed. Re-running the import picks them up.
      results.push(...chunk.map((c) => ({ guid: c.topic.guid, status: 'failed' as const, error: errorText(e), uploadViewpoints: [] })));
    }
    done += chunk.length;
    onProgress({ phase: 'issues', done, total: items.length });
  }

  const attachmentWarnings: string[] = [];
  const toUpload = decisions.skipAttachments ? [] : results.filter((r) => r.uploadViewpoints.length > 0 && r.issueKey);
  let up = 0;
  onProgress({ phase: 'attachments', done: 0, total: toUpload.length });
  await mapLimit(toUpload, 3, async (r) => {
    attachmentWarnings.push(...(await uploadViewpoints(parsed, r)));
    up++;
    onProgress({ phase: 'attachments', done: up, total: toUpload.length });
  });

  onProgress({ phase: 'finishing', done: 0, total: 1 });
  const unchanged = plan.entries.filter((e) => e.kind === 'unchanged').length;
  const final = await callWithRetry<ImportRecord>('finishImport', { importId: record.importId, closeIssueKeys: decisions.closeKeys, unchanged });
  onProgress({ phase: 'done', done: 1, total: 1 });
  return { record: final, results, attachmentWarnings };
}

export async function fetchDemoFile(name: string): Promise<Uint8Array> {
  const res = await fetch(`./demo/${name}`);
  if (!res.ok) throw new Error(`Demo file ${name} could not be loaded (${res.status}).`);
  return new Uint8Array(await res.arrayBuffer());
}

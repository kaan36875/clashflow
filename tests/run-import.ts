// Drives an import the way the browser does (parse → plan → apply → finish).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readBcf } from '../shared/bcf-core';
import { defaultApplyFields, type PlanEntry } from '../shared/domain/diff';
import { parseElementIndex, type ElementIndex } from '../shared/domain/enrich';
import type { ApplyItem } from '../shared/domain/guards';
import { defaultSettings, toPlanTopic, toTopicPayload } from '../shared/domain/model';
import type { AppCtx } from '../src/domain/context';
import { applyTopics, finishImport, planImport, planMissing, startImport } from '../src/domain/importer';
import type { MemoryStore } from '../src/storage/kvs';
import type { FakeJira } from './fake-jira';
import { ROOT } from './helpers';

const index: ElementIndex = parseElementIndex(readFileSync(join(ROOT, 'demo', 'element-index.json'), 'utf8'))!;

export async function runImport(
  fake: FakeJira,
  store: MemoryStore,
  bytes: Uint8Array,
  fileName: string,
  opts: { closeMissing?: boolean; override?: (e: PlanEntry) => ApplyItem['applyFields'] } = {},
) {
  const ctx: AppCtx = { jira: fake.client(), store, project: { id: fake.project.id, key: fake.project.key } };
  const { archive, warnings } = await readBcf(bytes);
  const payloads = archive.topics.map((t) => toTopicPayload(t, index, defaultSettings()));
  const entries: PlanEntry[] = [];
  for (let i = 0; i < payloads.length; i += 50) {
    entries.push(...(await planImport(ctx, payloads.slice(i, i + 50).map(toPlanTopic))).entries);
  }
  const missing = await planMissing(ctx, payloads.map((p) => p.guid));
  const record = await startImport(ctx, { fileName, bcfVersion: archive.version, totalTopics: payloads.length, warnings: warnings.length });
  const byGuid = new Map(payloads.map((p) => [p.guid, p]));
  const items: ApplyItem[] = entries
    .filter((e) => e.kind !== 'unchanged' || e.refresh)
    .map((e) => ({
      topic: byGuid.get(e.guid)!,
      kind: e.kind === 'unchanged' ? 'refresh' : e.kind,
      ...(e.issueKey ? { issueKey: e.issueKey } : {}),
      applyFields: opts.override ? opts.override(e) : defaultApplyFields(e),
    }));
  const results = [];
  for (let i = 0; i < items.length; i += 5) {
    results.push(...(await applyTopics(ctx, { importId: record.importId, sourceFile: fileName, items: items.slice(i, i + 5) })));
  }
  const unchanged = entries.filter((e) => e.kind === 'unchanged').length;
  const done = await finishImport(ctx, { importId: record.importId, closeIssueKeys: opts.closeMissing ? missing.map((m) => m.key) : [], unchanged });
  return { ctx, entries, missing, results, record: done };
}


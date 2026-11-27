import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { readBcf, writeBcf21 } from '../shared/bcf-core';
import { defaultApplyFields, type PlanEntry } from '../shared/domain/diff';
import { parseElementIndex, type ElementIndex } from '../shared/domain/enrich';
import { exportArchive, exportTopicToBcf } from '../shared/domain/export-build';
import type { ApplyItem } from '../shared/domain/guards';
import { defaultSettings, toPlanTopic, toTopicPayload, type BcfIssueProperty, type CommentMapProperty } from '../shared/domain/model';
import type { AppCtx } from '../src/domain/context';
import { getExportData } from '../src/domain/exporter';
import { applyTopics, finishImport, listImports, planImport, planMissing, startImport } from '../src/domain/importer';
import { getIssueBcf } from '../src/domain/issue';
import { filterIssues, getOverview, loadBcfIssues } from '../src/domain/overview';
import { buildReportStorage } from '../src/confluence/report';
import { MemoryStore } from '../src/storage/kvs';
import { FakeJira } from './fake-jira';
import { demo, ROOT } from './helpers';

const index: ElementIndex = parseElementIndex(readFileSync(join(ROOT, 'demo', 'element-index.json'), 'utf8'))!;

async function runImport(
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

const count = (entries: PlanEntry[], kind: PlanEntry['kind']): number => entries.filter((e) => e.kind === kind).length;

describe('import flow against a fake Jira', () => {
  let fake: FakeJira;
  let store: MemoryStore;
  beforeEach(() => {
    fake = new FakeJira();
    store = new MemoryStore();
  });

  it('imports round 1 into issues with properties, comments, statuses and assignees', async () => {
    const { entries, record, results } = await runImport(fake, store, demo('round-1.bcfzip'), 'round-1.bcfzip');
    expect(count(entries, 'new')).toBe(25);
    expect(results.every((r) => r.status === 'created')).toBe(true);
    expect(fake.issues.size).toBe(25);
    expect(record.counts).toMatchObject({ new: 25, failed: 0 });

    const issues = [...fake.issues.values()];
    const statuses = issues.reduce<Record<string, number>>((acc, i) => ({ ...acc, [i.fields.status]: (acc[i.fields.status] ?? 0) + 1 }), {});
    expect(statuses).toEqual({ 'To Do': 19, 'In Progress': 4, Done: 2 });

    const withComments = issues.filter((i) => i.comments.length > 0);
    expect(withComments).toHaveLength(5);
    const cmap = withComments[0]!.properties['bcf-comments'] as CommentMapProperty;
    expect(cmap.map).toHaveLength(withComments[0]!.comments.length);

    const prop = issues[0]!.properties.bcf as BcfIssueProperty;
    expect(prop.topicGuid).toMatch(/^[0-9a-f-]{36}$/);
    expect(prop.storey).toBeTruthy();
    expect(prop.discipline).toBeTruthy();
    expect(prop.viewpoints[0]!.componentsSample).toHaveLength(2);
    expect(new TextEncoder().encode(JSON.stringify(prop)).byteLength).toBeLessThan(30 * 1024);

    // Assignees: hidden-email user resolved by search, structural lead by visible e-mail, others unmapped.
    expect(issues.some((i) => (i.fields.assignee as { accountId?: string } | null)?.accountId === 'acc-mep')).toBe(true);
    expect(issues.some((i) => (i.fields.assignee as { accountId?: string } | null)?.accountId === 'acc-str')).toBe(true);
        expect(record.unmappedUsers).toContain('architect@example.com');
    expect(issues.every((i) => i.fields.labels.includes('bcf') && i.fields.labels.some((l) => l.startsWith('bcf-type-')))).toBe(true);
  });

  it('enriches storey and discipline so Level 3 Structural × MEP can be queried', async () => {
    const { ctx } = await runImport(fake, store, demo('round-1.bcfzip'), 'round-1.bcfzip');
    const { issues } = await loadBcfIssues(ctx);
    const l3 = filterIssues(issues, { storey: '3. kat', discipline: 'yapı-MEP', status: 'open' });
    expect(l3.storeysMatched).toEqual(['Level 3']);
    expect(l3.issues.length).toBeGreaterThanOrEqual(4);
    expect(l3.issues.every((i) => i.storey === 'Level 3' && i.discipline === 'Structural × MEP')).toBe(true);
    expect(filterIssues(issues, { storey: 'Level 9' }).issues).toEqual([]);
    expect(filterIssues(issues, { storey: 'L03' }).storeysMatched).toEqual(['Level 3']);
  });

  it('re-importing the same file creates nothing and changes nothing', async () => {
    await runImport(fake, store, demo('round-1.bcfzip'), 'round-1.bcfzip');
    const before = fake.calls.length;
    const second = await runImport(fake, store, demo('round-1.bcfzip'), 'round-1.bcfzip');
    expect(count(second.entries, 'unchanged')).toBe(25);
    expect(second.entries.every((e) => !e.refresh)).toBe(true);
    expect(fake.issues.size).toBe(25);
    expect(second.record.counts).toMatchObject({ new: 0, updated: 0, unchanged: 25 });
    expect(fake.calls.slice(before).filter((c) => c.startsWith('PUT') || c.includes('/comment') || c.includes('bulk'))).toEqual([]);
  });

  it('uses the KVS mapping even when the JQL index lags behind', async () => {
    await runImport(fake, store, demo('round-1.bcfzip'), 'round-1.bcfzip');
    fake.aliasIndexed = false;
    const second = await runImport(fake, store, demo('round-1.bcfzip'), 'round-1.bcfzip');
    expect(count(second.entries, 'new')).toBe(0);
    expect(fake.issues.size).toBe(25);
  });

  it('round 2: 4 new, 6 resolved, 3 with new comments, 1 missing from the file', async () => {
    await runImport(fake, store, demo('round-1.bcfzip'), 'round-1.bcfzip');
    const r2 = await runImport(fake, store, demo('round-2.bcfzip'), 'round-2.bcfzip', { closeMissing: true });
    expect(count(r2.entries, 'new')).toBe(4);
    expect(count(r2.entries, 'changed')).toBe(9);
    expect(count(r2.entries, 'unchanged')).toBe(15);
    expect(r2.missing).toHaveLength(1);
    expect(r2.entries.filter((e) => e.newComments > 0)).toHaveLength(9);
    expect(r2.record.counts).toMatchObject({ new: 4, updated: 9, closed: 1, failed: 0 });
    // Two of the six were already Done in Jira (Resolved in round 1 → Closed in round 2 is the same category).
    expect(r2.record.counts.resolved).toBe(5);
    expect(fake.issues.size).toBe(29);

    const ov = await getOverview(r2.ctx);
    expect(ov.newThisRound).toBe(4);
    expect(ov.total).toBe(29);
    expect(ov.storeys[0]).toBe('Basement');
    expect(ov.storeys.at(-1)).toBe('Roof');
    const imports = await listImports(r2.ctx);
    expect(imports).toHaveLength(2);
    expect(imports[0]!.fileName).toBe('round-2.bcfzip');

    const storage = buildReportStorage(ov, (await loadBcfIssues(r2.ctx)).issues);
    expect(storage).toContain('<h2>New this round</h2>');
    expect(storage).toContain('ac:name="jira"');
    expect(storage).not.toContain('undefined');
  });

  it('flags a conflict when Jira and BCF both changed a field, and keeps Jira by default', async () => {
    await runImport(fake, store, demo('round-1.bcfzip'), 'round-1.bcfzip');
    const { archive } = await readBcf(demo('round-1.bcfzip'));
    const target = archive.topics[3]!;
    const issue = [...fake.issues.values()].find((i) => (i.properties.bcf as BcfIssueProperty).topicGuid === target.guid)!;
    issue.fields.summary = 'Renamed in Jira by the PM';
    target.title = 'Renamed in the BCF tool';
    target.priority = 'Minor';
    const r = await runImport(fake, store, await writeBcf21(archive), 'edited.bcfzip');
    const e = r.entries.find((x) => x.guid === target.guid)!;
    expect(e.kind).toBe('changed');
    expect(e.changes.find((c) => c.field === 'title')).toMatchObject({ conflict: true, from: 'Renamed in Jira by the PM' });
    expect(e.changes.find((c) => c.field === 'priority')).toMatchObject({ conflict: false, to: 'Low' });
    expect(issue.fields.summary).toBe('Renamed in Jira by the PM');
    expect((issue.fields.priority as { name: string }).name).toBe('Low');
  });

  it('export → re-import is idempotent (0 changes) and keeps GUIDs', async () => {
    await runImport(fake, store, demo('round-1.bcfzip'), 'round-1.bcfzip');
    await runImport(fake, store, demo('round-2.bcfzip'), 'round-2.bcfzip');
    const ctx: AppCtx = { jira: fake.client(), store, project: { id: fake.project.id, key: fake.project.key } };
    // A Jira-native issue and a Jira-native comment should travel too.
    const native = await fake.handle({ value: '/rest/api/3/issue' }, {
      method: 'POST',
      body: JSON.stringify({ fields: { project: { id: fake.project.id }, summary: 'Site: sleeve missing at grid C4', labels: ['bcf'] } }),
    });
    const nativeKey = ((await native.json()) as { key: string }).key;
    const first = [...fake.issues.values()][0]!;
    first.comments.push({ id: '777', body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Checked on site.' }] }] }, created: fake.now(), author: { accountId: 'acc-str', displayName: 'Sam Structure', emailAddress: 'structural.lead@example.com' } });

    const topics = [];
    let token: string | undefined;
    do {
      const page = await getExportData(ctx, { jql: `project = ${fake.project.key} AND labels = bcf ORDER BY key ASC`, ...(token ? { nextPageToken: token } : {}) });
      topics.push(...page.topics);
      token = page.nextPageToken;
    } while (token);
    expect(topics).toHaveLength(30);
    const bytes = await writeBcf21(exportArchive(topics.map((t) => exportTopicToBcf(t).topic)));
    const { archive } = await readBcf(bytes);
    expect(archive.topics).toHaveLength(30);
    const nativeTopic = archive.topics.find((t) => t.title.startsWith('Site: sleeve'))!;
    expect((fake.byKey(nativeKey)!.properties.bcf as BcfIssueProperty).origin).toBe('jira');
    expect(nativeTopic.guid).toBe((fake.byKey(nativeKey)!.properties.bcf as BcfIssueProperty).topicGuid);
    const exportedFirst = archive.topics.find((t) => t.guid === (first.properties.bcf as BcfIssueProperty).topicGuid)!;
    expect(exportedFirst.comments.some((c) => c.comment === 'Checked on site.' && c.author === 'structural.lead@example.com')).toBe(true);
    expect(exportedFirst.comments.every((c) => !c.comment.startsWith('💬'))).toBe(true);
    expect(archive.topics.some((t) => t.topicStatus === 'Resolved')).toBe(true);

    const re = await runImport(fake, store, bytes, 'export.bcfzip');
    expect(count(re.entries, 'new')).toBe(0);
    expect(re.entries.filter((e) => e.kind === 'changed').map((e) => ({ title: e.title, changes: e.changes, c: e.newComments, v: e.newViewpoints }))).toEqual([]);
    expect(fake.issues.size).toBe(30);
  });

  it('falls back to a minimal create when a field is not on the create screen', async () => {
    fake.rejectSummary = 'Clash 01';
    const r = await runImport(fake, store, demo('round-1.bcfzip'), 'round-1.bcfzip');
    expect(r.record.counts.failed).toBe(0);
    expect(fake.issues.size).toBe(25);
  });

  it('serves issue panel data with thumbnails', async () => {
    const { ctx } = await runImport(fake, store, demo('round-1.bcfzip'), 'round-1.bcfzip');
    const issue = [...fake.issues.values()][0]!;
    const prop = issue.properties.bcf as BcfIssueProperty;
    await store.set(`thumb:${issue.id}:${prop.viewpoints[0]!.guid}`, 'data:image/jpeg;base64,AAAA');
    const data = await getIssueBcf(ctx, issue.key);
    expect(data.property?.topicGuid).toBe(prop.topicGuid);
    expect(data.thumbs[prop.viewpoints[0]!.guid]).toContain('data:image/jpeg');
  });
});

import { describe, expect, it, vi } from 'vitest';
import type { APIResponse } from '@forge/api';
import { adfToText, normalizeText, textToAdf } from '../shared/domain/adf';
import { disciplineOfIfcType, enrichTopic, joinDisciplines, parseElementIndex, previewRules, DEFAULT_RULES } from '../shared/domain/enrich';
import { diffTopic } from '../shared/domain/diff';
import { datePart, defaultSettings, fitProperty, jiraLabelsFor, normalizeLabel, statusCategoryFor, toPlanTopic, topicFingerprint, truncateSummary, type BcfIssueProperty } from '../shared/domain/model';
import { exportTopicToBcf } from '../shared/domain/export-build';
import { ApplyTopicsSchema, TopicPayloadSchema } from '../shared/domain/guards';
import { stableGuid } from '../shared/bcf-core/guid';
import type { BcfTopic } from '../shared/bcf-core/types';
import { ApiError, RestClient, mapLimit } from '../src/jira/client';
import { multipartBody } from '../src/jira/issues';
import { commentHeader, descriptionText, parseImportedComment, buildProperty } from '../src/domain/mapping';
import { matchStoreys, matchesDiscipline, sortStoreys, summarize } from '../src/domain/overview';
import { reverseLabels, reversePriority, reverseStatus } from '../src/domain/exporter';
import { toError } from '../src/resolvers/errors';

const topic = (over: Partial<BcfTopic> = {}): BcfTopic => ({
  guid: stableGuid('t'),
  title: 'Duct SA-301 crosses beam B-3-01',
  labels: ['MEP', 'Level 3'],
  referenceLinks: [],
  headerFiles: [],
  documentReferences: [],
  relatedTopics: [],
  comments: [],
  viewpoints: [
    {
      guid: stableGuid('vp'),
      visinfo: {
        components: {
          selection: [{ ifcGuid: 'A' }, { ifcGuid: 'B' }],
          visibility: { defaultVisibility: true, exceptions: [] },
          coloring: [],
        },
        lines: [],
        clippingPlanes: [],
      },
    },
  ],
  ...over,
});

describe('ADF', () => {
  it('round-trips paragraphs, line breaks and links', () => {
    const text = 'First line\nsecond line with https://example.com/a\n\nSecond paragraph';
    const adf = textToAdf(text, { footer: 'Imported from BCF · f.bcf' });
    expect(adf.content).toHaveLength(3);
    const link = adf.content[0]!.content!.find((n) => n.marks?.some((m) => m.type === 'link'));
    expect(link?.text).toBe('https://example.com/a');
    expect(normalizeText(adfToText(adf))).toBe(normalizeText(`${text}\n\nImported from BCF · f.bcf`));
    expect(descriptionText(adf)).toBe(text);
  });

  it('handles empty input, lists and unknown nodes', () => {
    expect(textToAdf('').content).toEqual([{ type: 'paragraph' }]);
    expect(adfToText(null)).toBe('');
    expect(adfToText('plain')).toBe('plain');
    expect(
      adfToText({
        type: 'doc',
        content: [
          { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }] }] }] },
          { type: 'orderedList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'b' }] }] }] },
          { type: 'paragraph', content: [{ type: 'mention', attrs: { text: '@Sam' } }, { type: 'emoji', attrs: { shortName: ':ok:' } }, { type: 'inlineCard', attrs: { url: 'https://x' } }] },
          { type: 'mysteryBlock', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'deep' }] }] },
        ],
      }),
    ).toBe('- a\n\n1. b\n\n@Sam:ok:https://x\n\ndeep');
  });
});

describe('enrichment', () => {
  it('classifies IFC types and joins disciplines in a stable order', () => {
    expect(disciplineOfIfcType('IfcDuctSegment')).toBe('MEP');
    expect(disciplineOfIfcType('IfcBeam')).toBe('Structural');
    expect(disciplineOfIfcType('IfcWallStandardCase')).toBe('Architectural');
    expect(disciplineOfIfcType('IfcAnnotation')).toBeUndefined();
    expect(joinDisciplines(['MEP', 'Structural', 'MEP'])).toBe('Structural × MEP');
    expect(joinDisciplines([])).toBeUndefined();
  });

  it('uses the element index first', () => {
    const e = enrichTopic(topic(), { A: { t: 'IfcDuctSegment', s: 'Level 2', n: 'SA-301' }, B: { t: 'IfcBeam', s: 'Level 2', n: 'B-3-01' } });
    expect(e).toMatchObject({ storey: 'Level 2', discipline: 'Structural × MEP', componentCount: 2, elementNames: ['SA-301', 'B-3-01'] });
    expect(e.typeCounts).toEqual({ IfcBeam: 1, IfcDuctSegment: 1 });
  });

  it('falls back to rules, including Turkish wording', () => {
    expect(enrichTopic(topic(), undefined)).toMatchObject({ storey: 'Level 3', discipline: 'Structural × MEP' });
    expect(enrichTopic(topic({ title: '3. kat kolon kanal çakışması', labels: [] }), undefined).storey).toBe('Level 3');
    expect(enrichTopic(topic({ title: 'Çatı mekanik', labels: [] }), undefined)).toMatchObject({ storey: 'Roof', discipline: 'MEP' });
    expect(enrichTopic(topic({ title: 'Something', labels: [], viewpoints: [] }), undefined)).toMatchObject({ componentCount: 0 });
  });

  it('uses visible exceptions when there is no selection', () => {
    const t = topic();
    t.viewpoints[0]!.visinfo!.components = { selection: [], visibility: { defaultVisibility: false, exceptions: [{ ifcGuid: 'X' }] }, coloring: [] };
    expect(enrichTopic(t, { X: { t: 'IfcColumn', s: 'Level 1' } })).toMatchObject({ storey: 'Level 1', discipline: 'Structural' });
  });

  it('parses element indexes defensively and previews rules', () => {
    expect(parseElementIndex('[1,2]')).toBeUndefined();
    expect(parseElementIndex('nope')).toBeUndefined();
    expect(parseElementIndex('{"a":{"t":"IfcBeam","s":3},"b":null}')).toEqual({ a: { t: 'IfcBeam' } });
    expect(previewRules(DEFAULT_RULES.storeyRules, 'L04 duct').values).toEqual(['Level 4']);
    expect(previewRules([{ pattern: '([', value: 'x' }], 'a').invalid).toEqual(['([']);
  });
});

describe('model', () => {
  it('maps statuses, labels, dates and summaries', () => {
    const s = defaultSettings();
    expect(statusCategoryFor('Resolved', s)).toBe('done');
    expect(statusCategoryFor('Active', s)).toBe('indeterminate');
    expect(statusCategoryFor('Unknown', s)).toBe('new');
    expect(statusCategoryFor(undefined, s)).toBe('new');
    expect(normalizeLabel('  Level 3 / MEP ')).toBe('level-3-mep');
    expect(jiraLabelsFor({ labels: ['MEP', ''], topicType: 'Clash' }, 'bcf-')).toEqual(['bcf', 'bcf-type-clash', 'bcf-mep']);
    expect(datePart('2026-12-20T17:00:00Z')).toBe('2026-12-20');
    expect(datePart('Dec 20, 2026 UTC')).toBe('2026-12-20');
    expect(datePart('nope')).toBeUndefined();
    expect(truncateSummary('x'.repeat(300))).toHaveLength(255);
  });

  it('fingerprints ignore whitespace but notice real changes', () => {
    const base = { guid: 'g', title: 'A  title', labels: [], ifcTypes: [], componentCount: 0, comments: [], viewpoints: [] };
    expect(topicFingerprint(base)).toBe(topicFingerprint({ ...base, title: 'A title' }));
    expect(topicFingerprint(base)).not.toBe(topicFingerprint({ ...base, topicStatus: 'Closed' }));
  });

  it('fits oversized properties under the limit', () => {
    const big: BcfIssueProperty = {
      schema: 1,
      topicGuid: 'g',
      lastImportId: 'i',
      componentCount: 5000,
      viewpoints: Array.from({ length: 40 }, (_, i) => ({ guid: `vp${i}`, componentsSample: Array.from({ length: 50 }, (_, j) => `GUID${i}-${j}-xxxxxxxxxxxxx`) })),
      history: Array.from({ length: 60 }, (_, i) => ({ importId: `imp${i}`, at: new Date(0).toISOString(), change: 'updated' as const, detail: 'x'.repeat(200) })),
      origin: 'bcf',
    };
    const fitted = fitProperty(big);
    expect(new TextEncoder().encode(JSON.stringify(fitted)).byteLength).toBeLessThanOrEqual(30 * 1024);
    expect(fitted.history.length).toBeLessThanOrEqual(20);
  });

  it('validates payloads with zod', () => {
    expect(TopicPayloadSchema.safeParse({ guid: 'g' }).success).toBe(false);
    expect(ApplyTopicsSchema.safeParse({ importId: 'x', sourceFile: 'f', items: [] }).success).toBe(false);
  });
});

describe('diff', () => {
  const settings = defaultSettings();
  const incoming = toPlanTopic({
    guid: 'g',
    title: 'Title',
    labels: [],
    ifcTypes: [],
    componentCount: 0,
    comments: [],
    viewpoints: [],
    topicStatus: 'Open',
    fingerprint: 'new-fp',
  });
  it('classifies missing issues as new and equal fingerprints as unchanged', () => {
    expect(diffTopic({ incoming, existingCommentGuids: new Set(), settings }).kind).toBe('new');
    const prop: BcfIssueProperty = { schema: 1, topicGuid: 'g', lastImportId: 'i', componentCount: 0, viewpoints: [], history: [], origin: 'bcf', fingerprint: 'new-fp' };
    const jira = { id: '1', key: 'K-1', summary: 'Title', descriptionText: '', statusName: 'To Do', statusCategory: 'new' as const, labels: [] };
    expect(diffTopic({ incoming, property: prop, jira, existingCommentGuids: new Set(), settings }).kind).toBe('unchanged');
  });

  it('treats issues without a sync snapshot (created in Jira) without conflicts', () => {
    const prop: BcfIssueProperty = { schema: 1, topicGuid: 'g', lastImportId: 'i', componentCount: 0, viewpoints: [], history: [], origin: 'jira' };
    const jira = { id: '1', key: 'K-1', summary: 'Other', descriptionText: '', statusName: 'Done', statusCategory: 'done' as const, labels: ['bcf'] };
    const e = diffTopic({ incoming: { ...incoming, priority: 'Critical', dueDate: '2026-12-01', assignedTo: 'a@b.c' }, property: prop, jira, existingCommentGuids: new Set(), settings, incomingAssigneeId: 'acc' });
    expect(e.kind).toBe('changed');
    expect(e.changes.map((c) => c.field).sort()).toEqual(['assignee', 'dueDate', 'priority', 'status', 'title']);
    expect(e.changes.every((c) => !c.conflict)).toBe(true);
  });
});

describe('mapping helpers', () => {
  it('formats and parses imported comment headers', () => {
    const header = commentHeader({ author: 'a@b.c', date: '2026-12-01T09:30:00Z' });
    expect(header).toBe('💬 a@b.c, 2026-12-01 09:30 UTC (BCF)');
    expect(parseImportedComment(`${header}\n\nHello`)).toEqual({ author: 'a@b.c', date: '2026-12-01T09:30:00.000Z', comment: 'Hello' });
    expect(parseImportedComment('Plain Jira comment')).toEqual({ comment: 'Plain Jira comment' });
    expect(commentHeader({ author: '', date: '' })).toBe('💬 unknown, no date (BCF)');
  });

  it('keeps attachment ids of known viewpoints when rebuilding the property', () => {
    const t = TopicPayloadSchema.parse({
      guid: 'g',
      title: 'x',
      labels: [],
      ifcTypes: [],
      componentCount: 0,
      fingerprint: 'f',
      comments: [],
      viewpoints: [{ guid: 'VP', componentCount: 0, componentsSample: [], hasSnapshot: true }],
      modifiedDate: 'not a date',
    });
    const previous: BcfIssueProperty = { schema: 1, topicGuid: 'g', lastImportId: 'old', componentCount: 0, viewpoints: [{ guid: 'vp', componentsSample: [], snapshotAttachmentId: '9' }], history: [], origin: 'bcf' };
    const p = buildProperty(t, { importId: 'new', sourceFile: 'f.bcf', previous, history: [] });
    expect(p.viewpoints[0]!.snapshotAttachmentId).toBe('9');
    expect(p.modified).toBeUndefined();
  });

  it('builds a multipart body', () => {
    const { body, contentType } = multipartBody('a"b.png', 'image/png', new Uint8Array([1, 2, 3]));
    const text = new TextDecoder().decode(body);
    expect(contentType).toMatch(/^multipart\/form-data; boundary=/);
    expect(text).toContain('filename="a_b.png"');
    expect(text).toContain('Content-Type: image/png');
  });
});

describe('overview helpers', () => {
  it('orders storeys naturally and matches flexible storey names', () => {
    expect(sortStoreys(['Roof', 'Level 10', 'Level 2', 'Basement', 'No storey', 'Mezzanine'])).toEqual(['Basement', 'Level 2', 'Level 10', 'Mezzanine', 'Roof', 'No storey']);
    const known = ['Basement', 'Level 1', 'Level 3'];
    expect(matchStoreys('level 3', known)).toEqual(['Level 3']);
    expect(matchStoreys('3. Kat', known)).toEqual(['Level 3']);
    expect(matchStoreys('bodrum', known)).toEqual(['Basement']);
    expect(matchStoreys('Level 7', known)).toEqual([]);
    expect(matchStoreys('', known)).toEqual(known);
    expect(matchesDiscipline('MEP clashes', 'Structural × MEP')).toBe(true);
    expect(matchesDiscipline('mimari', 'Structural × MEP')).toBe(false);
  });

  it('summarizes an empty project', () => {
    expect(summarize('K', [], [])).toMatchObject({ total: 0, storeys: [], newThisRound: 0 });
  });
});

describe('export mapping', () => {
  const settings = defaultSettings();
  const prop: BcfIssueProperty = {
    schema: 1,
    topicGuid: 'g',
    lastImportId: 'i',
    componentCount: 0,
    viewpoints: [],
    history: [],
    origin: 'bcf',
    bcfStatus: 'Active',
    sync: { title: 't', descriptionHash: '', labels: ['Level 3', 'MEP'], priority: 'Critical' },
  };
  it('keeps BCF wording when Jira did not change the meaning', () => {
    expect(reverseStatus(prop, 'indeterminate', settings)).toBe('Active');
    expect(reverseStatus(prop, 'done', settings)).toBe('Closed');
    expect(reversePriority(prop, 'Highest', settings)).toBe('Critical');
    expect(reversePriority(prop, 'Low', settings)).toBe('Minor');
    expect(reversePriority(prop, 'Custom', settings)).toBe('Custom');
    expect(reverseLabels(prop, ['bcf', 'bcf-type-clash', 'bcf-level-3', 'bcf-mep', 'bcf-new-one', 'manual'], 'bcf-')).toEqual(['Level 3', 'MEP', 'new-one', 'manual']);
  });

  it('rebuilds viewpoints from the stored summary when no .bcfv is available', () => {
    const { topic: t, warnings } = exportTopicToBcf(
      {
        issueKey: 'K-1',
        guid: 'g',
        title: 'x',
        topicStatus: 'Open',
        labels: [],
        creationDate: '2026-12-01T00:00:00Z',
        creationAuthor: 'a',
        referenceLinks: [],
        comments: [],
        origin: 'bcf',
        viewpoints: [{ guid: 'v', componentsSample: ['A'], camera: { type: 'perspective', viewPoint: [0, 0, 0], direction: [1, 0, 0], up: [0, 0, 1], fov: 50 } }],
      },
      new Map([['v', { bcfvXml: '<broken' }]]),
    );
    expect(warnings).toHaveLength(1);
    expect(t.viewpoints[0]!.visinfo!.components.selection).toEqual([{ ifcGuid: 'A' }]);
    expect(t.viewpoints[0]!.visinfo!.camera!.fov).toBe(50);
  });
});

function res(status: number, body = '', headers: Record<string, string> = {}): APIResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    headers: { get: (k: string) => headers[k] ?? null, append() {}, delete() {}, has: () => false, set() {}, forEach() {} },
    json: async () => JSON.parse(body),
    text: async () => body,
    arrayBuffer: async () => new ArrayBuffer(0),
  };
}

describe('RestClient', () => {
  it('retries 429 and 5xx honouring Retry-After, then succeeds', async () => {
    const sleep = vi.fn(async () => {});
    const responses = [res(429, '', { 'Retry-After': '1' }), res(503), res(200, '{"ok":true}')];
    const c = new RestClient(async () => responses.shift()!, { sleep });
    expect(await c.get<{ ok: boolean }>({ value: '/x' })).toEqual({ ok: true });
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(sleep.mock.calls[0]).toEqual([1000]);
  });

  it('gives up when the time budget is exhausted and returns typed errors', async () => {
    let t = 0;
    const c = new RestClient(async () => res(429, '{"errorMessages":["slow down"]}', { 'Retry-After': '10' }), { now: () => t, budgetMs: 5000, sleep: async () => {} });
    t = 1000;
    await expect(c.get({ value: '/x' })).rejects.toMatchObject({ status: 429 });
    const notFound = new RestClient(async () => res(404, '{"errorMessages":["missing"]}'));
    expect(await notFound.maybe({ value: '/x' })).toBeUndefined();
    await expect(new RestClient(async () => res(400, '{"errors":{"summary":"required"}}')).get({ value: '/y' })).rejects.toThrow('summary: required');
    expect(await new RestClient(async () => res(204)).post({ value: '/z' }, {})).toBeUndefined();
  });

  it('maps errors to user-facing messages', () => {
    expect(toError(new ApiError(403, '/p', '{"errorMessages":["nope"]}')).code).toBe('forbidden');
    expect(toError(new ApiError(429, '/p', '')).code).toBe('rate-limited');
    expect(toError(new ApiError(500, '/p', 'boom')).message).toBe('boom');
    expect(toError(new Error('plain')).message).toBe('plain');
  });

  it('mapLimit preserves order with bounded concurrency', async () => {
    let active = 0;
    let peak = 0;
    const out = await mapLimit([1, 2, 3, 4, 5], 2, async (n) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return n * 2;
    });
    expect(out).toEqual([2, 4, 6, 8, 10]);
    expect(peak).toBe(2);
  });
});

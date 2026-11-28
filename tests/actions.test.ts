// Rovo actions against the fake Jira: answers must cite real issue keys and never invent data.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { APIResponse } from '@forge/api';

const h = vi.hoisted(() => ({ fake: undefined as unknown, store: undefined as unknown, pages: [] as Array<{ title: string; body: string }> }));

vi.mock('../src/jira/client', async (orig) => {
  const real = await orig<typeof import('../src/jira/client')>();
  const confluence = (): InstanceType<typeof real.RestClient> =>
    new real.RestClient(async (path, init): Promise<APIResponse> => {
      const ok = (status: number, body: unknown): APIResponse => ({
        ok: status < 300,
        status,
        statusText: '',
        headers: { get: () => null, append() {}, delete() {}, has: () => false, set() {}, forEach() {} },
        json: async () => body,
        text: async () => JSON.stringify(body),
        arrayBuffer: async () => new ArrayBuffer(0),
      });
      if (path.value.startsWith('/wiki/api/v2/spaces')) {
        return path.value.includes('keys=COORD') ? ok(200, { results: [{ id: '42', key: 'COORD' }] }) : ok(200, { results: [] });
      }
      if (path.value === '/wiki/api/v2/pages') {
        const b = JSON.parse(String(init?.body)) as { title: string; body: { value: string } };
        h.pages.push({ title: b.title, body: b.body.value });
        return ok(200, { id: '900', title: b.title, _links: { base: 'https://fake.atlassian.net/wiki', webui: '/spaces/COORD/pages/900' } });
      }
      return ok(404, {});
    });
  return {
    ...real,
    jiraAsUser: () => (h.fake as { client: () => InstanceType<typeof real.RestClient> }).client(),
    confluenceAsUser: confluence,
  };
});

vi.mock('../src/storage/kvs', async (orig) => {
  const real = await orig<typeof import('../src/storage/kvs')>();
  h.store = new real.MemoryStore();
  return { ...real, forgeStore: h.store };
});

import { FakeJira } from './fake-jira';
import { demo } from './helpers';
import { runImport } from './run-import';
import type { MemoryStore } from '../src/storage/kvs';
import {
  compareCoordinationRounds,
  createCoordinationReportAction,
  getBcfIssueContext,
  searchBcfIssues,
  summarizeCoordinationStatus,
} from '../src/actions/rovo';

const ctx = { context: { jira: { projectKey: 'HVMC' } } };

describe('Rovo actions', () => {
  beforeAll(async () => {
    const fake = new FakeJira();
    h.fake = fake;
    await runImport(fake, h.store as MemoryStore, demo('round-1.bcfzip'), 'round-1.bcfzip');
    await runImport(fake, h.store as MemoryStore, demo('round-2.bcfzip'), 'round-2.bcfzip');
    // Re-importing the same file changes nothing and must not count as a new round.
    await runImport(fake, h.store as MemoryStore, demo('round-2.bcfzip'), 'round-2.bcfzip');
  });

  it('search: open Level 3 clashes, flexible storey wording, keys only from Jira', async () => {
    const out = await searchBcfIssues({ ...ctx, storey: '3. kat', status: 'open' });
    expect(out).toContain('Storey "3. kat" matched: Level 3');
    const keys = out.match(/HVMC-\d+/g) ?? [];
    expect(keys.length).toBeGreaterThan(3);
    const fake = h.fake as FakeJira;
    for (const k of keys) expect(fake.byKey(k)).toBeDefined();
    expect(out).toContain('By assignee:');
  });

  it('search: unknown storey says so instead of inventing results', async () => {
    const out = await searchBcfIssues({ ...ctx, storey: 'Level 9' });
    expect(out).toContain('NO STOREY');
    expect(out).toContain('No matching issues. Do not invent any.');
    expect(out).not.toMatch(/HVMC-\d+/);
  });

  it('search: discipline pairs and assignee filter', async () => {
    const out = await searchBcfIssues({ ...ctx, discipline: 'yapı-MEP', assignee: 'Mia', limit: 5 });
    expect(out).toMatch(/Structural × MEP/);
    expect(out).toMatch(/Mia MEP/);
  });

  it('issue context: storey, elements, history and comments', async () => {
    const fake = h.fake as FakeJira;
    const withComments = [...fake.issues.values()].find((i) => i.comments.length > 1)!;
    const out = await getBcfIssueContext({ issueKey: withComments.key });
    expect(out).toContain(withComments.key);
    expect(out).toMatch(/storey Level|storey Basement|storey Roof/);
    expect(out).toMatch(/Elements: 2 component\(s\) — /);
    expect(out).toContain('Revision history:');
    expect(out).toMatch(/Last \d+ of \d+ comment\(s\):/);
    expect(await getBcfIssueContext({})).toContain('ERROR');
    expect(await getBcfIssueContext({ issueKey: 'HVMC-9999' })).toContain('ERROR');
  });

  it('summary: storeys, disciplines and overdue', async () => {
    const out = await summarizeCoordinationStatus({ ...ctx, since: '2026-12-08' });
    expect(out).toMatch(/Project HVMC: 29 BCF issues/);
    expect(out).toContain('Storeys in this project: Basement, Level 1, Level 2, Level 3, Roof.');
    expect(out).toMatch(/Created in Jira since 2026-12-08: \d+/);
    expect(out).toContain('NEW IN THIS ROUND: 4');
    // The exact keys of the latest round, not a sample of recently created issues.
    const fake = h.fake as FakeJira;
    const newBlock = out.split('NEW IN THIS ROUND (4, list exactly these):\n')[1]!.split('\nRESOLVED')[0]!;
    const newKeys = newBlock.match(/HVMC-\d+/g) ?? [];
    expect(newKeys).toHaveLength(4);
    for (const k of newKeys) expect(fake.byKey(k)!.properties.bcf).toBeDefined();
    const created2 = [...fake.issues.values()].slice(-4).map((i) => i.key).sort();
    expect([...newKeys].sort()).toEqual(created2);
    expect(out).toMatch(/RESOLVED\/CLOSED IN THIS ROUND \(\d+, list exactly these\):\n- HVMC-\d+/);
  });

  it('compare rounds: new, resolved and counts with keys', async () => {
    const out = await compareCoordinationRounds(ctx);
    expect(out).toContain('round-2.bcfzip');
    expect(out).toContain('Compared with the previous round: round-1.bcfzip');
    expect(out).toMatch(/Counts: 4 new/);
    expect(out).toMatch(/New \(4\):\n- HVMC-\d+/);
    expect(out).toMatch(/Resolved \(\d\):/);
  });

  it('report: asks for a space, reports unknown spaces, creates a page', async () => {
    expect(await createCoordinationReportAction(ctx)).toContain('spaceKey is required');
    expect(await createCoordinationReportAction({ ...ctx, spaceKey: 'NOPE' })).toContain('was not found');
    const out = await createCoordinationReportAction({ ...ctx, spaceKey: 'COORD' });
    expect(out).toContain('https://fake.atlassian.net/wiki/spaces/COORD/pages/900');
    expect(h.pages.at(-1)!.body).toContain('Open issues by storey and discipline');
  });

  it('still sees import rounds when called from the Confluence installation (empty Jira-side storage)', async () => {
    const store = h.store as MemoryStore;
    const saved = new Map(store.data);
    store.data.clear();
    try {
      const out = await compareCoordinationRounds(ctx);
      expect(out).toContain('round-2.bcfzip');
      expect(out).toMatch(/Counts: 4 new/);
      expect(await summarizeCoordinationStatus(ctx)).toContain('NEW IN THIS ROUND: 4');
      // No project key and no local "last project": found through the latest BCF issue.
      expect(await compareCoordinationRounds({})).toMatch(/Counts: 4 new/);
    } finally {
      for (const [k, v] of saved) store.data.set(k, v);
    }
  });

  it('falls back to the last imported project and reports unknown projects', async () => {
    expect(await summarizeCoordinationStatus({})).toMatch(/Project HVMC/);
    expect(await summarizeCoordinationStatus({ projectKey: 'NOPE' })).toContain('ERROR: Project "NOPE" was not found');
  });
});

// Dev-only fake Atlassian site: the integration-test Jira plus a tiny Confluence.
import type { APIResponse, RequestInit, Route } from '@forge/api';
import { FakeJira } from '../../tests/fake-jira';

let jira: FakeJira | undefined;
export const fakeJira = (): FakeJira => (jira ??= new FakeJira());

export async function fakeConfluence(path: Route, init?: RequestInit): Promise<APIResponse> {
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
    const key = new URL(path.value, 'https://x').searchParams.get('keys');
    return key === 'COORD' ? ok(200, { results: [{ id: '1', key }] }) : ok(200, { results: [] });
  }
  if (path.value === '/wiki/api/v2/pages') {
    const b = JSON.parse(String(init?.body)) as { title: string; body: { value: string } };
    console.info('[confluence] page created', b.title, b.body.value.length, 'chars');
    (window as unknown as { lastReport?: string }).lastReport = b.body.value;
    return ok(200, { id: '900', title: b.title, _links: { base: 'https://example.atlassian.net/wiki', webui: '/spaces/COORD/pages/900' } });
  }
  return ok(404, {});
}

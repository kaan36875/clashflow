// Dev-only stand-in for @forge/bridge: invoke → the real resolver handlers, requestJira → fake Jira.
import { registry } from './forge-resolver';
import '../../../src/resolvers';
import { fakeJira } from '../fake-site';

const params = new URLSearchParams(location.search);
function context() {
  const issue = (window as unknown as { devIssue?: { id: string; key: string } }).devIssue;
  return {
    accountId: 'dev-user',
    siteUrl: 'https://example.atlassian.net',
    extension: { project: { id: '10000', key: 'HVMC' }, ...(issue ? { issue } : {}) },
  };
}

export async function invoke(name: string, payload: unknown): Promise<unknown> {
  const fn = registry.get(name);
  if (!fn) throw new Error(`No resolver "${name}"`);
  await new Promise((r) => setTimeout(r, Number(params.get('latency') ?? 60)));
  return fn({ payload, context: context() });
}

export async function requestJira(path: string, init: RequestInit = {}): Promise<Response> {
  const r = await fakeJira().handle({ value: path }, init as never);
  const body = r.status === 204 ? null : await r.arrayBuffer();
  return new Response(body, { status: r.status, headers: { 'content-type': 'application/json' } });
}

export const view = {
  getContext: async () => context(),
  theme: { enable: async () => undefined },
};
export const router = { open: async (url: string) => console.info('[router.open]', url) };
export const rovo = {
  isEnabled: async () => params.get('rovo') !== '0',
  open: async (p: unknown) => console.info('[rovo.open]', p),
};

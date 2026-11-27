// Dev-only stand-in for @forge/api: routes product requests to the in-browser fake Jira.
import { fakeConfluence, fakeJira } from '../fake-site';

export type Route = { readonly value: string };
export function route(strings: TemplateStringsArray, ...params: unknown[]): Route {
  let value = strings[0] ?? '';
  params.forEach((p, i) => {
    const v = p instanceof URLSearchParams ? p.toString() : typeof p === 'object' && p && 'value' in p ? String((p as Route).value) : encodeURIComponent(String(p));
    value += v + (strings[i + 1] ?? '');
  });
  return { value };
}
const methods = {
  requestJira: (path: Route, init?: unknown) => fakeJira().handle(path, init as never),
  requestConfluence: (path: Route, init?: unknown) => fakeConfluence(path, init as never),
};
const api = { asUser: () => methods, asApp: () => methods };
export default api;

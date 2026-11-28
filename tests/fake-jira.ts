// In-memory Jira Cloud stand-in for integration tests. Implements only the
// endpoints and the JQL subset the app uses.
import type { APIResponse, RequestInit, Route } from '@forge/api';
import { RestClient } from '../src/jira/client';

type Cat = 'new' | 'indeterminate' | 'done';
const STATUSES: Record<string, Cat> = { 'To Do': 'new', 'In Progress': 'indeterminate', Done: 'done' };

export interface FakeIssue {
  id: string;
  key: string;
  projectId: string;
  fields: Record<string, unknown> & { summary: string; labels: string[]; status: string };
  properties: Record<string, unknown>;
  comments: Array<{ id: string; body: unknown; created: string; author: { accountId: string; displayName: string; emailAddress?: string } }>;
  attachments: Array<{ id: string; filename: string; mimeType: string; size: number; bytes: Uint8Array }>;
  created: string;
  updated: string;
}

export interface FakeUser {
  accountId: string;
  displayName: string;
  emailAddress?: string;
  /** Email used for search even when hidden (emailAddress undefined). */
  searchEmail: string;
}

function json(status: number, body: unknown): APIResponse {
  const text = body === undefined ? '' : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    headers: { get: () => null, append() {}, delete() {}, has: () => false, set() {}, forEach() {} },
    json: async () => JSON.parse(text),
    text: async () => text,
    arrayBuffer: async () => new TextEncoder().encode(text).buffer as ArrayBuffer,
  };
}

export class FakeJira {
  readonly project = { id: '10000', key: 'HVMC', name: 'Harbor View' };
  readonly issues = new Map<string, FakeIssue>();
  readonly users: FakeUser[] = [
    { accountId: 'acc-mep', displayName: 'Mia MEP', searchEmail: 'mep.coordinator@example.com' }, // e-mail hidden
    { accountId: 'acc-str', displayName: 'Sam Structure', emailAddress: 'structural.lead@example.com', searchEmail: 'structural.lead@example.com' },
  ];
  readonly calls: string[] = [];
  readonly projectProperties = new Map<string, unknown>();
  private seq = 1;
  private clock = Date.parse('2026-12-01T10:00:00Z');
  /** Simulates a JQL index that has not caught up yet. */
  aliasIndexed = true;
  /** Project permissions the calling user holds (mypermissions). */
  permissions = new Set(['BROWSE_PROJECTS', 'CREATE_ISSUES', 'EDIT_ISSUES']);
  /** Fail bulk creates for elements whose summary contains this text. */
  rejectSummary?: string;

  now(): string {
    this.clock += 1000;
    return new Date(this.clock).toISOString();
  }

  client(): RestClient {
    return new RestClient((path, init) => this.handle(path, init), { sleep: async () => {} });
  }

  byKey(idOrKey: string): FakeIssue | undefined {
    return this.issues.get(idOrKey) ?? [...this.issues.values()].find((i) => i.key === idOrKey);
  }

  private view(i: FakeIssue, fields: string[] | undefined, props: string[] | undefined): Record<string, unknown> {
    const all: Record<string, unknown> = {
      ...i.fields,
      status: { name: i.fields.status, statusCategory: { key: STATUSES[i.fields.status] } },
      created: i.created,
      updated: i.updated,
      attachment: i.attachments.map(({ bytes: _b, ...a }) => a),
      issuetype: { id: '1', name: 'Task' },
    };
    const f: Record<string, unknown> = {};
    for (const k of fields ?? Object.keys(all)) if (k in all) f[k] = all[k];
    const p: Record<string, unknown> = {};
    for (const k of props ?? []) if (k in i.properties) p[k] = structuredClone(i.properties[k]);
    return { id: i.id, key: i.key, fields: f, properties: p };
  }

  private matches(i: FakeIssue, jql: string): boolean {
    const clauses = jql.replace(/ORDER BY.*$/i, '').split(/\s+AND\s+/i).map((c) => c.trim()).filter(Boolean);
    return clauses.every((c) => {
      let m: RegExpExecArray | null;
      if ((m = /^project\s*=\s*"?([\w-]+)"?$/i.exec(c))) return m[1] === i.projectId || m[1] === this.project.key;
      if ((m = /^labels\s*=\s*"?([\w-]+)"?$/i.exec(c))) return i.fields.labels.includes(m[1]!);
      if ((m = /^statusCategory\s*!=\s*Done$/i.exec(c))) return STATUSES[i.fields.status] !== 'done';
      if ((m = /^id\s+in\s*\(([^)]*)\)$/i.exec(c))) return m[1]!.split(',').map((s) => s.trim()).includes(i.id);
      if ((m = /^key\s+in\s*\(([^)]*)\)$/i.exec(c))) return m[1]!.split(',').map((s) => s.trim()).includes(i.key);
      if ((m = /^bcfTopicGuid\s+in\s*\(([^)]*)\)$/i.exec(c))) {
        if (!this.aliasIndexed) return false;
        const guids = m[1]!.split(',').map((s) => s.trim().replace(/^"|"$/g, '').toLowerCase());
        const p = i.properties.bcf as { topicGuid?: string } | undefined;
        return !!p?.topicGuid && guids.includes(p.topicGuid.toLowerCase());
      }
      throw new Error(`FakeJira: unsupported JQL clause "${c}"`);
    });
  }

  private create(fields: Record<string, unknown>): FakeIssue {
    const id = String(10000 + this.seq);
    const key = `${this.project.key}-${this.seq++}`;
    const now = this.now();
    const issue: FakeIssue = {
      id,
      key,
      projectId: String((fields.project as { id: string }).id),
      fields: {
        summary: String(fields.summary),
        description: fields.description,
        labels: (fields.labels as string[]) ?? [],
        status: 'To Do',
        priority: fields.priority ? { id: '3', name: (fields.priority as { name: string }).name } : { id: '3', name: 'Medium' },
        assignee: fields.assignee ? this.user((fields.assignee as { accountId: string }).accountId) : null,
        duedate: (fields.duedate as string) ?? null,
      },
      properties: {},
      comments: [],
      attachments: [],
      created: now,
      updated: now,
    };
    this.issues.set(id, issue);
    return issue;
  }

  private user(accountId: string): Record<string, unknown> | null {
    const u = this.users.find((x) => x.accountId === accountId);
    return u ? { accountId: u.accountId, displayName: u.displayName, ...(u.emailAddress ? { emailAddress: u.emailAddress } : {}) } : null;
  }

  async handle(path: Route, init: RequestInit = {}): Promise<APIResponse> {
    const method = init.method ?? 'GET';
    const url = new URL(path.value, 'https://fake.atlassian.net');
    const p = url.pathname;
    this.calls.push(`${method} ${p}`);
    const body = typeof init.body === 'string' && init.body ? (JSON.parse(init.body) as Record<string, unknown>) : {};
    let m: RegExpExecArray | null;

    if (method === 'POST' && p === '/rest/api/3/search/jql') {
      const jql = String(body.jql);
      const all = [...this.issues.values()].filter((i) => this.matches(i, jql));
      const start = body.nextPageToken ? Number(body.nextPageToken) : 0;
      const max = Number(body.maxResults ?? 50);
      const page = all.slice(start, start + max);
      const next = start + max < all.length ? String(start + max) : undefined;
      return json(200, {
        issues: page.map((i) => this.view(i, body.fields as string[], body.properties as string[])),
        ...(next ? { nextPageToken: next } : {}),
        isLast: !next,
      });
    }
    if (method === 'POST' && p === '/rest/api/3/issue/bulk') {
      const updates = body.issueUpdates as Array<{ fields: Record<string, unknown> }>;
      const issues: Array<{ id: string; key: string }> = [];
      const errors: unknown[] = [];
      updates.forEach((u, idx) => {
        if (this.rejectSummary && String(u.fields.summary).includes(this.rejectSummary) && u.fields.priority) {
          errors.push({ failedElementNumber: idx, elementErrors: { errors: { priority: 'Field cannot be set' } }, status: 400 });
        } else {
          const c = this.create(u.fields);
          issues.push({ id: c.id, key: c.key });
        }
      });
      return json(201, { issues, errors });
    }
    if (method === 'POST' && p === '/rest/api/3/issue') {
      const c = this.create(body.fields as Record<string, unknown>);
      return json(201, { id: c.id, key: c.key });
    }
    if ((m = /^\/rest\/api\/3\/issue\/([^/]+)\/properties\/([^/]+)$/.exec(p))) {
      const issue = this.byKey(decodeURIComponent(m[1]!));
      if (!issue) return json(404, { errorMessages: ['Issue does not exist'] });
      const key = decodeURIComponent(m[2]!);
      if (method === 'PUT') {
        const size = new TextEncoder().encode(String(init.body)).byteLength;
        if (size > 32_768) return json(400, { errorMessages: ['The property value is too large'] });
        issue.properties[key] = body;
        return json(200, {});
      }
      return key in issue.properties ? json(200, { key, value: issue.properties[key] }) : json(404, { errorMessages: ['no property'] });
    }
    if ((m = /^\/rest\/api\/3\/issue\/([^/]+)\/transitions$/.exec(p))) {
      const issue = this.byKey(decodeURIComponent(m[1]!));
      if (!issue) return json(404, {});
      const ts = Object.entries(STATUSES).map(([name, cat], i) => ({ id: String(11 + i), name: `Move to ${name}`, to: { name, statusCategory: { key: cat } } }));
      if (method === 'GET') return json(200, { transitions: ts.filter((t) => t.to.name !== issue.fields.status) });
      const t = ts.find((x) => x.id === (body.transition as { id: string }).id);
      if (!t) return json(400, { errorMessages: ['bad transition'] });
      issue.fields.status = t.to.name;
      issue.updated = this.now();
      return json(204, undefined);
    }
    if ((m = /^\/rest\/api\/3\/issue\/([^/]+)\/comment$/.exec(p))) {
      const issue = this.byKey(decodeURIComponent(m[1]!));
      if (!issue) return json(404, {});
      if (method === 'POST') {
        const c = { id: String(50000 + this.seq++), body: body.body, created: this.now(), author: { accountId: 'acc-app', displayName: 'Clashflow user' } };
        issue.comments.push(c);
        return json(201, c);
      }
      const startAt = Number(url.searchParams.get('startAt') ?? 0);
      return json(200, { comments: issue.comments.slice(startAt, startAt + 100), total: issue.comments.length });
    }
    if ((m = /^\/rest\/api\/3\/issue\/([^/]+)\/attachments$/.exec(p))) {
      const issue = this.byKey(decodeURIComponent(m[1]!));
      if (!issue) return json(404, {});
      let filename = 'upload.bin';
      let mimeType = 'application/octet-stream';
      let bytes = new Uint8Array();
      const raw: unknown = init.body;
      if (typeof FormData !== 'undefined' && raw instanceof FormData) {
        const f = raw.get('file');
        if (f && typeof f !== 'string') {
          filename = f.name;
          mimeType = f.type || mimeType;
          bytes = new Uint8Array(await f.arrayBuffer());
        }
      } else if (raw instanceof ArrayBuffer) {
        // Hand-built multipart from the backend fallback path.
        const all = new Uint8Array(raw);
        const text = new TextDecoder('latin1').decode(all);
        const fn = /filename="([^"]*)"/.exec(text);
        const ct = /Content-Type: ([^\r\n]+)\r\n\r\n/.exec(text);
        if (fn) filename = fn[1]!;
        if (ct) mimeType = ct[1]!;
        bytes = all.slice(text.indexOf('\r\n\r\n') + 4, text.lastIndexOf('\r\n--'));
      }
      const a = { id: String(90000 + this.seq++), filename, mimeType, size: bytes.byteLength, bytes };
      issue.attachments.push(a);
      issue.updated = this.now();
      return json(200, [{ id: a.id, filename, mimeType, size: a.size }]);
    }
    if ((m = /^\/rest\/api\/3\/attachment\/content\/([^/]+)$/.exec(p))) {
      const id = m[1];
      const a = [...this.issues.values()].flatMap((i) => i.attachments).find((x) => x.id === id);
      if (!a) return json(404, {});
      return { ...json(200, {}), arrayBuffer: async () => a.bytes.slice().buffer as ArrayBuffer, text: async () => new TextDecoder().decode(a.bytes) };
    }
    if ((m = /^\/rest\/api\/3\/attachment\/([^/]+)$/.exec(p)) && method === 'DELETE') {
      const id = m[1];
      for (const i of this.issues.values()) i.attachments = i.attachments.filter((x) => x.id !== id);
      return json(204, undefined);
    }
    if (p === '/rest/api/3/user') {
      const u = this.user(url.searchParams.get('accountId') ?? '');
      return u ? json(200, u) : json(404, {});
    }
    if ((m = /^\/rest\/api\/3\/issue\/([^/]+)$/.exec(p))) {
      const issue = this.byKey(decodeURIComponent(m[1]!));
      if (!issue) return json(404, { errorMessages: ['Issue does not exist or you do not have permission to see it.'] });
      if (method === 'PUT') {
        const f = body.fields as Record<string, unknown>;
        for (const [k, v] of Object.entries(f)) {
          if (k === 'assignee') issue.fields.assignee = v ? this.user((v as { accountId: string }).accountId) : null;
          else if (k === 'priority') issue.fields.priority = { id: '1', name: (v as { name: string }).name };
          else (issue.fields as Record<string, unknown>)[k] = v;
        }
        issue.updated = this.now();
        return json(204, undefined);
      }
      const fields = url.searchParams.get('fields')?.split(',');
      const props = url.searchParams.get('properties')?.split(',');
      return json(200, this.view(issue, fields, props));
    }
    if ((m = /^\/rest\/api\/3\/issue\/createmeta\/([^/]+)\/issuetypes$/.exec(p))) {
      return json(200, { issueTypes: [{ id: '10001', name: 'Epic' }, { id: '1', name: 'Task' }, { id: '2', name: 'Sub-task', subtask: true }] });
    }
    if (p === '/rest/api/3/priority/search') {
      return json(200, { values: ['Highest', 'High', 'Medium', 'Low', 'Lowest'].map((name, i) => ({ id: String(i + 1), name })) });
    }
    if (p === '/rest/api/3/user/search') {
      const q = (url.searchParams.get('query') ?? '').toLowerCase();
      return json(200, this.users.filter((u) => u.searchEmail === q || (q.length > 1 && !q.includes('@') && u.displayName.toLowerCase().includes(q))).map((u) => ({ ...this.user(u.accountId), accountType: 'atlassian', active: true })));
    }
    if (p === '/rest/api/3/mypermissions') {
      const keys = (url.searchParams.get('permissions') ?? '').split(',').filter(Boolean);
      return json(200, { permissions: Object.fromEntries(keys.map((k) => [k, { key: k, havePermission: this.permissions.has(k) }])) });
    }
    if ((m = /^\/rest\/api\/3\/project\/([^/]+)\/properties\/([^/]+)$/.exec(p))) {
      const k = decodeURIComponent(m[2]!);
      if (method === 'PUT') {
        if (new TextEncoder().encode(String(init.body)).byteLength > 32_768) return json(400, { errorMessages: ['too large'] });
        this.projectProperties.set(k, body);
        return json(200, {});
      }
      return this.projectProperties.has(k) ? json(200, { key: k, value: this.projectProperties.get(k) }) : json(404, {});
    }
    if ((m = /^\/rest\/api\/3\/project\/([^/]+)\/statuses$/.exec(p))) {
      return json(200, [{ statuses: Object.entries(STATUSES).map(([name, key]) => ({ name, statusCategory: { key } })) }]);
    }
    if ((m = /^\/rest\/api\/3\/project\/([^/]+)$/.exec(p))) {
      const k = decodeURIComponent(m[1]!);
      return k === this.project.key || k === this.project.id ? json(200, this.project) : json(404, {});
    }
    throw new Error(`FakeJira: unhandled ${method} ${p}`);
  }
}

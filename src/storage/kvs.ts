// Typed key-value storage. Production uses Forge KVS; tests use MemoryStore.
import { kvs, WhereConditions } from '@forge/kvs';

export interface KeyValueStore {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
  getMany<T>(keys: string[]): Promise<Map<string, T>>;
  listPrefix<T>(prefix: string, limit?: number): Promise<Array<{ key: string; value: T }>>;
}

export const forgeStore: KeyValueStore = {
  get: <T>(key: string) => kvs.get<T>(key),
  set: <T>(key: string, value: T) => kvs.set<T>(key, value),
  delete: (key: string) => kvs.delete(key),
  async getMany<T>(keys: string[]): Promise<Map<string, T>> {
    const out = new Map<string, T>();
    for (let i = 0; i < keys.length; i += 20) {
      const slice = keys.slice(i, i + 20);
      const r = await kvs.batchGet<T>(slice.map((key) => ({ key })));
      for (const s of r.successfulKeys ?? []) out.set(s.key, s.value);
    }
    return out;
  },
  async listPrefix<T>(prefix: string, limit = 1000): Promise<Array<{ key: string; value: T }>> {
    const out: Array<{ key: string; value: T }> = [];
    let cursor: string | undefined;
    do {
      let q = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
      if (cursor) q = q.cursor(cursor);
      const page = await q.getMany<T>();
      out.push(...page.results.map((r) => ({ key: r.key, value: r.value })));
      cursor = page.nextCursor;
    } while (cursor && out.length < limit);
    return out;
  },
};

export class MemoryStore implements KeyValueStore {
  readonly data = new Map<string, unknown>();
  async get<T>(key: string): Promise<T | undefined> {
    return structuredClone(this.data.get(key)) as T | undefined;
  }
  async set<T>(key: string, value: T): Promise<void> {
    this.data.set(key, structuredClone(value));
  }
  async delete(key: string): Promise<void> {
    this.data.delete(key);
  }
  async getMany<T>(keys: string[]): Promise<Map<string, T>> {
    const out = new Map<string, T>();
    for (const k of keys) if (this.data.has(k)) out.set(k, structuredClone(this.data.get(k)) as T);
    return out;
  }
  async listPrefix<T>(prefix: string, limit = 1000): Promise<Array<{ key: string; value: T }>> {
    return [...this.data]
      .filter(([k]) => k.startsWith(prefix))
      .slice(0, limit)
      .map(([key, value]) => ({ key, value: structuredClone(value) as T }));
  }
}

// Key layout (see IMPLEMENTATION_PLAN.md §4.3)
export const keys = {
  map: (projectId: string, topicGuid: string) => `map:${projectId}:${topicGuid.toLowerCase()}`,
  importRecord: (projectId: string, importId: string) => `import:${projectId}:${importId}`,
  imports: (projectId: string) => `imports:${projectId}`,
  settings: (projectId: string) => `settings:${projectId}`,
  thumb: (issueId: string, vpGuid: string) => `thumb:${issueId}:${vpGuid.toLowerCase()}`,
  lastProject: () => 'last-project',
  importCache: (projectId: string, importId: string) => `importcache:${projectId}:${importId}`,
};

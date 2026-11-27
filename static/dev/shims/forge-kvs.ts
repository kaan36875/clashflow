// Dev-only stand-in for @forge/kvs (in-memory).
const data = new Map<string, unknown>();
const save = (): void => undefined;
export const WhereConditions = { beginsWith: (v: string) => ({ beginsWith: v }) };
export const kvs = {
  get: async (k: string) => structuredClone(data.get(k)),
  set: async (k: string, v: unknown) => {
    data.set(k, structuredClone(v));
    save();
  },
  delete: async (k: string) => {
    data.delete(k);
    save();
  },
  batchGet: async (items: Array<{ key: string }>) => ({
    successfulKeys: items.filter((i) => data.has(i.key)).map((i) => ({ key: i.key, value: structuredClone(data.get(i.key)) })),
    failedKeys: [],
  }),
  query: () => {
    let prefix = '';
    const q = {
      where: (_p: string, c: { beginsWith: string }) => ((prefix = c.beginsWith), q),
      limit: () => q,
      cursor: () => q,
      getMany: async () => ({ results: [...data].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value })) }),
    };
    return q;
  },
};
export default kvs;

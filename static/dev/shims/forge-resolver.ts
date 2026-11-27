// Dev-only stand-in for @forge/resolver: collects handlers so the bridge mock can call them.
type Fn = (req: { payload: unknown; context: unknown }) => unknown;
export const registry = new Map<string, Fn>();
export default class Resolver {
  define(key: string, fn: Fn): this {
    registry.set(key, fn);
    return this;
  }
  getDefinitions(): Fn {
    return () => undefined;
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isGuid(s: string | undefined): s is string {
  return typeof s === 'string' && UUID_RE.test(s);
}

/** Random RFC 4122 v4 UUID (uses Web Crypto, available in browsers and Node ≥ 19). */
export function newGuid(): string {
  return globalThis.crypto.randomUUID();
}

/** 32-bit FNV-1a hash of a string, with a seed so we can derive several words. */
export function fnv1a(input: string, seed = 0x811c9dc5): number {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** MurmurHash3 finaliser: spreads FNV output so similar seeds give dissimilar words. */
function fmix32(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Deterministic UUID derived from a seed string. Used when an archive omits a
 * GUID, so re-importing the same file yields the same identifiers.
 */
export function stableGuid(seed: string): string {
  const words = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b].map((s) =>
    fmix32(fnv1a(seed, s)).toString(16).padStart(8, '0'),
  );
  const hex = words.join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    '4' + hex.slice(13, 16),
    ((parseInt(hex.charAt(16), 16) & 0x3) | 0x8).toString(16) + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join('-');
}

/** Short stable content hash (hex). Not cryptographic; used for change detection. */
export function contentHash(input: string): string {
  return fnv1a(input).toString(16).padStart(8, '0') + fnv1a(input, 0x9e3779b9).toString(16).padStart(8, '0');
}

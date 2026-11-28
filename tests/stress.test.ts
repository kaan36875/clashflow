// 200-topic synthetic file: import must stay within the resolver budget per call
// and use a bounded number of Jira requests. Prints a short profile.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FakeJira } from './fake-jira';
import { ROOT } from './helpers';
import { runImport } from './run-import';
import { MemoryStore } from '../src/storage/kvs';

describe('stress: 200 topics', () => {
  it('imports, then re-imports with 0 changes, with bounded Jira calls', async () => {
    const fake = new FakeJira();
    const store = new MemoryStore();
    const bytes = new Uint8Array(readFileSync(join(ROOT, 'fixtures/bcf/synthetic/stress-200.bcfzip')));
    const t0 = performance.now();
    const first = await runImport(fake, store, bytes, 'stress-200.bcfzip');
    const t1 = performance.now();
    const callsFirst = fake.calls.length;
    const second = await runImport(fake, store, bytes, 'stress-200.bcfzip');
    const t2 = performance.now();
    const callsSecond = fake.calls.length - callsFirst;

    expect(first.record.counts.new).toBe(200);
    expect(first.results.filter((r) => r.status === 'failed')).toHaveLength(0);
    expect(second.record.counts.new + second.record.counts.updated).toBe(0);
    const kinds = new Map<string, number>();
    for (const c of fake.calls.slice(0, callsFirst)) {
      const k = c.replace(/\d+/g, '#');
      kinds.set(k, (kinds.get(k) ?? 0) + 1);
    }
    console.log(
      `stress-200: first import ${Math.round(t1 - t0)} ms CPU, ${callsFirst} Jira calls (${(callsFirst / 200).toFixed(1)}/topic); ` +
        `re-import ${Math.round(t2 - t1)} ms, ${callsSecond} calls\n` +
        [...kinds].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `  ${n}\t${k}`).join('\n'),
    );
    expect(callsFirst / 200).toBeLessThan(12);
    expect(callsSecond).toBeLessThan(40);
  }, 60_000);
});

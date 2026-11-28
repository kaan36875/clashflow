// The only asApp write (round summary on the project property) must respect the user's permissions.
import { describe, expect, it } from 'vitest';
import { publishRounds } from '../src/domain/importer';
import { MemoryStore } from '../src/storage/kvs';
import { FakeJira } from './fake-jira';
import { demo } from './helpers';
import { runImport } from './run-import';

describe('asApp project property write', () => {
  it('writes only when the user may browse the project and edit issues', async () => {
    const fake = new FakeJira();
    const { ctx } = await runImport(fake, new MemoryStore(), demo('round-1.bcfzip'), 'round-1.bcfzip');
    const withApp = { ...ctx, appJira: fake.client() };

    fake.projectProperties.clear();
    fake.permissions.delete('EDIT_ISSUES');
    await publishRounds(withApp);
    expect(fake.projectProperties.has('clashflow-rounds')).toBe(false);

    fake.permissions.add('EDIT_ISSUES');
    await publishRounds(withApp);
    expect(fake.projectProperties.has('clashflow-rounds')).toBe(true);
  });
});

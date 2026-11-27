// Dev preview entry: renders one of the three apps against the fake site.
//   /project-page.html?seed=0|1|2&theme=dark   /issue-panel.html?issue=HVMC-3   /settings.html
import '@atlaskit/css-reset';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { setGlobalTheme } from '@atlaskit/tokens/set-global-theme';
import { defaultSettings } from '@shared/domain/model';
import { parseIndexFile, parseFile, planAll, runImport, fetchDemoFile } from '../src/project/importEngine';
import { App as ProjectPage } from '../src/project/App';
import { App as IssuePanel } from '../src/panel/App';
import { App as SettingsPage } from '../src/settings/App';
import { fakeJira } from './fake-site';

const params = new URLSearchParams(location.search);
const app = document.body.dataset.app ?? 'project-page';

async function seed(rounds: number): Promise<void> {
  const index = parseIndexFile(await (await fetch('./demo/element-index.json')).text());
  for (const name of ['round-1.bcfzip', 'round-2.bcfzip'].slice(0, rounds)) {
    const parsed = await parseFile(name, await fetchDemoFile(name), index, defaultSettings());
    const plan = await planAll(parsed, () => undefined);
    await runImport(parsed, plan, { applyFields: new Map(), closeKeys: plan.missing.map((m) => m.key) }, () => undefined);
  }
}

async function main(): Promise<void> {
  await setGlobalTheme({ colorMode: params.get('theme') === 'dark' ? 'dark' : 'light' });
  const rounds = Number(params.get('seed') ?? (app === 'project-page' ? 0 : 2));
  if (rounds > 0) await seed(rounds);
  let node: React.ReactElement;
  if (app === 'issue-panel') {
    const issues = [...fakeJira().issues.values()];
    const pick = issues.find((i) => i.key === params.get('issue')) ?? issues.find((i) => i.comments.length > 1) ?? issues[0];
    if (pick) (window as unknown as { devIssue?: { id: string; key: string } }).devIssue = { id: pick.id, key: pick.key };
    node = (
      <div style={{ maxWidth: 480, margin: '16px auto', padding: '0 12px', borderLeft: '1px solid #ddd', borderRight: '1px solid #ddd' }}>
        <IssuePanel />
      </div>
    );
  } else if (app === 'settings') node = <SettingsPage />;
  else node = <ProjectPage />;
  document.body.style.background = 'var(--ds-surface, #fff)';
  createRoot(document.getElementById('root')!).render(node);
}

void main();

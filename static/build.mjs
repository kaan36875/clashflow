// Builds the three Custom UI apps into dist/<app>.
import { build } from 'vite';

for (const app of ['project-page', 'issue-panel', 'settings']) {
  process.env.APP = app;
  console.log(`\n▶ building ${app}`);
  await build({ configFile: new URL('./vite.config.ts', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1') });
}

// Renders review frames for several compositions with a single bundle.
// Usage (from video/): node scripts/check-frames.mjs Scene3:20,60,120 Scene4:40
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve('out/check');
fs.mkdirSync(outDir, { recursive: true });
const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts') });
for (const arg of process.argv.slice(2)) {
  const [id, list] = arg.split(':');
  const composition = await selectComposition({ serveUrl, id });
  for (const f of list.split(',').map(Number)) {
    const output = path.join(outDir, `${id}-${String(f).padStart(4, '0')}.png`);
    await renderStill({ serveUrl, composition, frame: f, output, scale: 0.5 });
    console.log(output);
  }
}

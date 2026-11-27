// Dev preview of the Custom UI apps without Jira: npm run preview (in static/).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const here = __dirname;
export default defineConfig({
  root: here,
  publicDir: resolve(here, '..', 'public'),
  plugins: [react()],
  resolve: {
    alias: {
      '@forge/bridge': resolve(here, 'shims/forge-bridge.ts'),
      '@forge/api': resolve(here, 'shims/forge-api.ts'),
      '@forge/kvs': resolve(here, 'shims/forge-kvs.ts'),
      '@forge/resolver': resolve(here, 'shims/forge-resolver.ts'),
      '@shared': resolve(here, '..', '..', 'shared'),
      '@ui': resolve(here, '..', 'src'),
    },
  },
  server: { port: 5199, strictPort: true, fs: { allow: [resolve(here, '..', '..')] } },
  build: { target: 'es2022' },
  esbuild: { target: 'es2022' },
  optimizeDeps: { esbuildOptions: { target: 'es2022' } },
});

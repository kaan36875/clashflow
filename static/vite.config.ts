import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// One Vite config, three Custom UI apps. APP selects which one is built.
const app = process.env.APP ?? 'project-page';

export default defineConfig({
  root: resolve(__dirname, 'apps', app),
  base: './',
  plugins: [react()],
  publicDir: app === 'project-page' ? resolve(__dirname, 'public') : false,
  resolve: {
    alias: {
      '@shared': resolve(__dirname, '..', 'shared'),
      '@ui': resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: resolve(__dirname, 'dist', app),
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 3000,
    sourcemap: false,
  },
});

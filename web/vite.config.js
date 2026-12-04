import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'node:path';

const r = (p) => resolve(import.meta.dirname, p);
export default defineConfig({
  root: import.meta.dirname,
  base: '/',
  plugins: [vue()],
  build: {
    outDir: r('../site'), emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 900,
    rollupOptions: { input: { index: r('index.html'), app: r('app/index.html'), download: r('download/index.html'), docs: r('docs/index.html') } },
  },
  worker: { format: 'es' },
  server: { port: 5173 },
});

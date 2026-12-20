import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const trialId = process.env.TRIAL_ID ?? 'main';

export default defineConfig({
  root: __dirname,
  cacheDir: path.join(__dirname, '.vite-cache', trialId),
  server: {
    host: '127.0.0.1',
    port: 5180,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 5190,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: {
        index: path.resolve(__dirname, 'index.html'),
        reference: path.resolve(__dirname, 'reference/index.html'),
        studioA: path.resolve(__dirname, 'studio-a/index.html'),
        studioB: path.resolve(__dirname, 'studio-b/index.html'),
        studioC: path.resolve(__dirname, 'studio-c/index.html'),
      },
    },
  },
});

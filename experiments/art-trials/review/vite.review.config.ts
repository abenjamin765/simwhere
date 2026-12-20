import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

export default defineConfig({
  root: rootDir,
  cacheDir: path.join(rootDir, '.vite-cache', 'review'),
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
        reference: path.resolve(rootDir, 'reference/index.html'),
        studioA: path.resolve(rootDir, 'studio-a/index.html'),
        studioB: path.resolve(rootDir, 'studio-b/index.html'),
        studioC: path.resolve(rootDir, 'studio-c/index.html'),
      },
    },
  },
});

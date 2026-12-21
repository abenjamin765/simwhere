import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default {
  root: __dirname,
  cacheDir: path.join(__dirname, '.vite-cache'),
  server: {
    host: '127.0.0.1',
    port: 5194,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 5195,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
  },
  resolve: {
    alias: {
      three: path.resolve(__dirname, '../../web/node_modules/three'),
    },
  },
};

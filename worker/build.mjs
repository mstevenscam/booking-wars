/**
 * Compiles worker/src/index.ts into a single ES module worker/dist/worker.js
 * using the workspace's installed Vite/Rolldown toolchain (zero extra npm packages).
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

await build({
  root: repoRoot,
  configFile: false,
  logLevel: 'info',
  build: {
    outDir: path.join(__dirname, 'dist'),
    emptyOutDir: true,
    sourcemap: false,
    minify: true,
    target: 'es2022',
    lib: {
      entry: path.join(__dirname, 'src/index.ts'),
      formats: ['es'],
      fileName: () => 'worker.js',
    },
    rolldownOptions: {
      external: ['cloudflare:workers'],
      output: {
        entryFileNames: 'worker.js',
      },
    },
  },
});

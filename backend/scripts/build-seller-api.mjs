// Bundles the standalone API (backend/src/seller-api/main.ts) into one file that Node can run directly.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/seller-api/main.ts'],
  outfile: 'dist/seller-api.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
console.log('Built dist/seller-api.mjs');

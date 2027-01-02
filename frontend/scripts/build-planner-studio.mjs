// Bundles the Planner Studio (planner-studio/src) for the buyer app's WebView:
//   buyer/src/planner/studio/studio.json   = { js, css, strings }  the 2D editor, loaded with the page, and the texts it shows
//   buyer/src/planner/studio/studio3d.json = { js }       three.js, the 3D view, the CC0 models and the share picture, loaded when needed
// Run after changing the studio: npm run build:studio (first time: npm --prefix planner-studio install, for three.js).
// esbuild is taken from the backend's dependencies, so the buyer app gains no new package.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const studio = join(root, 'planner-studio');
const require = createRequire(join(root, '..', 'backend', 'package.json'));
let esbuild;
try { esbuild = require('esbuild'); } catch { console.error('esbuild was not found. Run "npm install" in backend first.'); process.exit(1); }
if (!existsSync(join(studio, 'node_modules', 'three'))) { console.error('three.js is missing. Run: npm --prefix planner-studio install'); process.exit(1); }

// `import models from 'virtual:models'`: every GLB in planner-studio/models as base64, by file name.
const modelsPlugin = {
  name: 'models',
  setup(build) {
    build.onResolve({ filter: /^virtual:models$/ }, () => ({ path: 'models', namespace: 'models' }));
    build.onLoad({ filter: /.*/, namespace: 'models' }, () => {
      const dir = join(studio, 'models'), out = {};
      for (const f of readdirSync(dir).filter(f => f.endsWith('.glb')).sort()) out[basename(f, '.glb')] = readFileSync(join(dir, f)).toString('base64');
      return { contents: `export default ${JSON.stringify(out)};`, loader: 'js' };
    });
  },
};
// `import logo from 'virtual:brand'`: the iSmart Realty logo (buyer/assets/brand-logo.png) as base64, for the share picture.
const brandPlugin = {
  name: 'brand',
  setup(build) {
    build.onResolve({ filter: /^virtual:brand$/ }, () => ({ path: 'brand', namespace: 'brand' }));
    build.onLoad({ filter: /.*/, namespace: 'brand' }, () => ({ contents: `export default ${JSON.stringify(readFileSync(join(root, 'buyer', 'assets', 'brand-logo.png')).toString('base64'))};`, loader: 'js' }));
  },
};
const bundle = async entry => (await esbuild.build({ entryPoints: [join(studio, 'src', entry)], bundle: true, format: 'iife', target: 'es2019', minify: true, write: false, legalComments: 'none', logLevel: 'warning', plugins: [modelsPlugin, brandPlugin] })).outputFiles[0].text;

const js = await bundle('main.ts');
const css = (await esbuild.transform(readFileSync(join(studio, 'src', 'studio.css'), 'utf8'), { loader: 'css', minify: true })).code;
// three.js is MIT licensed: its notice travels with the bundle. The models are CC0 (planner-studio/models/*-License.txt).
const notice = `/*! three.js (c) 2010-2025 three.js authors, MIT License. Models: Kenney Furniture Kit and Nature Kit, CC0 (www.kenney.nl). */\n`;
const js3d = notice + await bundle('three/entry.ts');
const outDir = join(root, 'buyer', 'src', 'planner', 'studio');
mkdirSync(outDir, { recursive: true });
// The texts the editor can show, so the app can hand it their translations (buyer/src/planner/studio/document.ts).
// Values inside a sentence become {v0}, {v1}. Room and furniture names come from the planner's own files.
const ts = createRequire(join(root, 'package.json'))('typescript');
const strings = new Set(['north', 'east', 'south', 'west', 'north-east', 'north-west', 'south-east', 'south-west', 'centre', 'North', 'East', 'South', 'West', 'North-east', 'North-west', 'South-east', 'South-west', 'Centre']);
const addText = text => { const s = text.replace(/\s+/g, ' ').trim(); if (/[A-Za-z]{2}/.test(s.replace(/\{v\d\}/g, '')) && (/^[A-Z{+]/.test(s) || / /.test(s)) && !/[<>=]|system-ui|px\b|https?:/.test(s)) strings.add(s); };
const collect = file => {
  const visit = node => {
    if (ts.isImportDeclaration(node)) return;
    if (ts.isStringLiteralLike(node)) addText(node.text);
    else if (ts.isTemplateExpression(node)) addText(node.head.text + node.templateSpans.map((span, k) => `{v${k}}${span.literal.text}`).join(''));
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true));
};
for (const dir of [join(studio, 'src'), join(studio, 'src', 'three'), join(root, 'buyer', 'src', 'planner')]) for (const f of readdirSync(dir).filter(f => /\.ts$/.test(f) && !/\.d\.ts$/.test(f)).sort()) collect(join(dir, f));
writeFileSync(join(outDir, 'studio.json'), JSON.stringify({ js, css, strings: [...strings] }));
writeFileSync(join(outDir, 'studio3d.json'), JSON.stringify({ js: js3d }));
console.log(`Planner Studio: 2D ${(js.length / 1024).toFixed(1)} KB + ${(css.length / 1024).toFixed(1)} KB styles; 3D ${(js3d.length / 1024).toFixed(0)} KB -> ${outDir}`);

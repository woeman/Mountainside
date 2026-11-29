// Builds what the OzBot hub loads to run Mountainside with no screen (see src/linked/index.js):
//   dist/ms-geo.js     Jindabyne's terrain data as the global MSGeo (6.7 MB; changes only when the terrain does)
//   dist/ms-linked.js  the simulation, the manager and the hub adapter as the global MSLinked (small)
// Two files so the hub's copy of the big one rarely has to be replaced. Load ms-geo.js first. Both are plain
// scripts, so a hub opened from disk can load them with a script tag; Node can import them for their side effect.
//   node tools/build-linked.mjs [--out folder] [--dev]
import * as esbuild from 'esbuild';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const out = resolve(arg('--out') || 'dist'), minify = !process.argv.includes('--dev');
mkdirSync(out, { recursive: true });
const geoNames = [...readFileSync('src/data/geo.js', 'utf8').matchAll(/^export const (\w+)/gm)].map(m => m[1]);
// The terrain data is taken from the global that ms-geo.js sets, instead of being bundled a second time.
const geoFromGlobal = { name: 'geo-from-global', setup(b) {
  b.onResolve({ filter: /data\/geo\.js$/ }, () => ({ path: 'ms-geo', namespace: 'ms-geo' }));
  b.onLoad({ filter: /.*/, namespace: 'ms-geo' }, () => ({ contents: `const g = globalThis.MSGeo; if (!g) throw new Error('Load ms-geo.js before ms-linked.js.');\n${geoNames.map(n => `export const ${n} = g.${n};`).join('\n')}`, loader: 'js' }));
} };
await esbuild.build({ entryPoints: ['src/data/geo.js'], bundle: true, format: 'iife', globalName: 'MSGeo', footer: { js: 'globalThis.MSGeo = MSGeo;' }, outfile: `${out}/ms-geo.js`, minify, target: 'es2020' });
const w = await esbuild.build({ entryPoints: ['src/worker/cat.worker.js'], bundle: true, format: 'iife', write: false, minify, target: 'es2020' });
await esbuild.build({ entryPoints: ['src/linked/index.js'], bundle: true, format: 'iife', globalName: 'MSLinked', footer: { js: 'globalThis.MSLinked = MSLinked;' }, outfile: `${out}/ms-linked.js`, minify, target: 'es2020', plugins: [geoFromGlobal], define: { __WORKER_SRC__: JSON.stringify(w.outputFiles[0].text) } });
const kb = f => (readFileSync(`${out}/${f}`).length / 1e3).toFixed(0);
console.log(`${out}/ms-geo.js ${kb('ms-geo.js')} kB, ${out}/ms-linked.js ${kb('ms-linked.js')} kB`);

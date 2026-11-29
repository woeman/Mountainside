// Builds the game as a small page plus separate files, for serving from a web address:
//   <out>/index.html, app.js, data/*.js
// The usual build (tools/build.mjs) makes one self-contained 22 MB page, which is what you want for double-click
// play. Some hosts will not serve one file that big (the OzBot playable link caps a file at 16 MB), so this build
// leaves the six terrain and model data files beside the page. It needs a web server: browsers do not load
// modules from disk.
//   node tools/build-web.mjs [--out folder]   (default dist/web)
import * as esbuild from 'esbuild';
import { writeFileSync, mkdirSync, copyFileSync, readdirSync, rmSync } from 'node:fs';
import { resolve, basename } from 'node:path';
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const out = resolve(arg('--out') || 'dist/web'), minify = !process.argv.includes('--dev');
rmSync(out, { recursive: true, force: true }); mkdirSync(`${out}/data`, { recursive: true });
const dataBeside = { name: 'data-beside', setup(b) { b.onResolve({ filter: /data\/\w+\.js$/ }, a => ({ path: `./data/${basename(a.path)}`, external: true })); } };
const w = await esbuild.build({ entryPoints: ['src/worker/cat.worker.js'], bundle: true, format: 'iife', write: false, minify, target: 'es2020' });
const m = await esbuild.build({ entryPoints: ['src/main.js'], bundle: true, format: 'esm', write: false, minify, target: 'es2020', outdir: 'dist/tmp', plugins: [dataBeside], define: { __WORKER_SRC__: JSON.stringify(w.outputFiles[0].text) }, loader: { '.css': 'css', '.webp': 'dataurl', '.jpg': 'dataurl', '.png': 'dataurl' }, legalComments: 'eof' });
let js = '', css = ''; for (const f of m.outputFiles) { if (f.path.endsWith('.js')) js = f.text; else if (f.path.endsWith('.css')) css = f.text; }
writeFileSync(`${out}/app.js`, js);
for (const f of readdirSync('src/data')) if (f.endsWith('.js')) copyFileSync(`src/data/${f}`, `${out}/data/${f}`);
writeFileSync(`${out}/index.html`, `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mountainside — Jindabyne</title>
<meta name="description" content="A 3D strategy game of property development, insurance and catastrophe on the real terrain of Jindabyne, NSW.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Fraunces:opsz,wght@9..144,600;9..144,700;9..144,800&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>${css}</style></head><body><noscript>This game needs JavaScript and WebGL.</noscript><script type="module" src="app.js"></script></body></html>`);
console.log(`${out}: index.html ${(css.length / 1e3).toFixed(0)} kB of styles, app.js ${(js.length / 1e6).toFixed(2)} MB, ${readdirSync(`${out}/data`).length} data files`);

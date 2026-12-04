// Builds the game as a small page plus separate files, for serving from a web address:
//   <out>/index.html, app.js, data/*.js, art/*.webp, assets/audio/**.mp3, assets/tex/*.webp
// Loading order matters on a slow line, so this build is arranged for the first picture:
//   - the page shows the loading screen at once, from its own markup, with a bar that follows the downloads;
//   - the program and the six data files download side by side (modulepreload), not one after the other;
//   - the paintings and portraits (3 MB) are separate files, fetched when a screen first shows them
//     (and quietly in the background once the game is up), not part of the program.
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
const m = await esbuild.build({ entryPoints: ['src/main.js'], bundle: true, format: 'esm', write: false, minify, target: 'es2020', outdir: 'dist/tmp', plugins: [dataBeside], define: { __WORKER_SRC__: JSON.stringify(w.outputFiles[0].text), __ASSET_BASE__: '"assets/"', __ARCH_TEX__: 'null' }, loader: { '.css': 'css', '.webp': 'file', '.jpg': 'file', '.png': 'file' }, assetNames: 'art/[name]-[hash]', legalComments: 'eof' });
let js = '', css = '', nArt = 0, artBytes = 0, dawn = ''; mkdirSync(`${out}/art`, { recursive: true });
for (const f of m.outputFiles) { if (f.path.endsWith('.js')) js = f.text; else if (f.path.endsWith('.css')) css = f.text;
  else { const n = basename(f.path); writeFileSync(`${out}/art/${n}`, f.contents); nArt++; artBytes += f.contents.length; if (n.startsWith('01_alpine_dawn')) dawn = `art/${n}`; } }
writeFileSync(`${out}/app.js`, js);
for (const f of readdirSync('src/data')) if (f.endsWith('.js')) copyFileSync(`src/data/${f}`, `${out}/data/${f}`);
// the files the page fetches after it has started: the radio's music and weather sounds, and the building textures
let nAssets = 0; for (const d of ['audio/music', 'audio/ambience', 'tex']) { mkdirSync(`${out}/assets/${d}`, { recursive: true }); for (const f of readdirSync(`assets/${d}`)) if (/\.(mp3|webp)$/.test(f)) { copyFileSync(`assets/${d}/${f}`, `${out}/assets/${d}/${f}`); nAssets++; } }
const dataFiles = readdirSync(`${out}/data`);
writeFileSync(`${out}/index.html`, `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mountainside — Jindabyne</title>
<meta name="description" content="A 3D strategy game of property development, insurance and catastrophe on the real terrain of Jindabyne, NSW.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700&family=Alegreya+Sans:ital,wght@0,400;0,500;0,700;1,400;1,500&display=swap" rel="stylesheet">
${dataFiles.map(f => `<link rel="modulepreload" href="data/${f}">`).join('')}<link rel="modulepreload" href="app.js">${dawn ? `<link rel="preload" as="image" href="${dawn}">` : ''}
<style>${css}</style></head><body><noscript>This game needs JavaScript and WebGL.</noscript>
<div id="loading" style="background:linear-gradient(90deg,rgba(12,16,15,.9),rgba(12,16,15,.35))${dawn ? `,url('${dawn}') 62% 45%/cover` : ''},#0f1413;font-family:'Alegreya Sans','Avenir Next','Segoe UI',system-ui,sans-serif"><div class="lt" style="font:600 44px/1 Cinzel,'Trajan Pro',Georgia,serif;letter-spacing:.12em;text-transform:uppercase;text-align:center;color:#f4ead2">Mountainside<small style="display:block;font:italic 500 20px 'Alegreya Sans',system-ui,sans-serif;letter-spacing:.06em;text-transform:none;color:#d9c9a6;margin-top:6px">Jindabyne</small></div><div id="ldmsg">Fetching the real terrain of Jindabyne…</div><div class="bar"><i id="ldbar" style="width:2%"></i></div><small style="opacity:.6">Elevation: Copernicus GLO-30 · Land cover: ESA WorldCover · Map data: © OpenStreetMap contributors via Overture Maps</small></div>
<script>(function(){var need=${dataFiles.length + 1},got={},n=0;function see(l){l.getEntries().forEach(function(e){if((e.name.indexOf('/app.js')>=0||e.name.indexOf('/data/')>=0)&&!got[e.name]){got[e.name]=1;n++;}});var b=document.getElementById('ldbar'),m=document.getElementById('ldmsg');if(b&&n<=need&&!window.HSJ){b.style.width=Math.round(2+70*n/need)+'%';if(n>=need&&m)m.textContent='Building the 3D landscape…';}}
try{var o=new PerformanceObserver(see);o.observe({type:'resource',buffered:true});window.__bootObs=o;}catch(e){}})();</script>
<script type="module" src="app.js"></script></body></html>`);
console.log(`${out}: index.html ${(css.length / 1e3).toFixed(0)} kB of styles, app.js ${(js.length / 1e6).toFixed(2)} MB, ${dataFiles.length} data files, ${nArt} paintings (${(artBytes / 1e6).toFixed(1)} MB, fetched as needed), ${nAssets} sound and texture files`);

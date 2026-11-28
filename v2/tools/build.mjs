// Builds the whole game into one self-contained HTML file: dist/index.html
// The catastrophe worker is bundled first and embedded as a string, then the main bundle
// (with Three.js, the terrain data and the CSS) is inlined into the page.
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const minify = !process.argv.includes('--dev');
const w = await esbuild.build({ entryPoints: ['src/worker/cat.worker.js'], bundle: true, format: 'iife', write: false, minify, target: 'es2020' });
const workerSrc = w.outputFiles[0].text;
const m = await esbuild.build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', write: false, minify, target: 'es2020', outdir: 'dist/tmp', define: { __WORKER_SRC__: JSON.stringify(workerSrc) }, loader: { '.css': 'css', '.webp': 'dataurl', '.jpg': 'dataurl', '.png': 'dataurl' }, legalComments: 'eof' });
let js = '', css = ''; for (const f of m.outputFiles) { if (f.path.endsWith('.js')) js = f.text; else if (f.path.endsWith('.css')) css = f.text; }
js = js.replace(/<\/script/gi, '<\\/script');
const html = `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mountainside — Jindabyne</title>
<meta name="description" content="A 3D strategy game of property development, insurance and catastrophe on the real terrain of Jindabyne, NSW.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Fraunces:opsz,wght@9..144,600;9..144,700;9..144,800&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>${css}</style></head><body><noscript>This game needs JavaScript and WebGL.</noscript><script>${js}</script></body></html>`;
mkdirSync('dist', { recursive: true }); writeFileSync('dist/index.html', html);
console.log(`dist/index.html ${(html.length / 1e6).toFixed(2)} MB (worker ${(workerSrc.length / 1e3).toFixed(0)} kB)`);

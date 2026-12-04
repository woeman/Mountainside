// Load time and renderer cost of a web build (tools/build-web.mjs), served over http as the live site serves it.
//   node tests/e2e/polish_perf.cjs <web build folder> [label] [--load-only]
// Software WebGL: use the numbers to compare versions, not as absolute speed.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(process.argv[2] || 'dist/web'), label = process.argv[3] || path.basename(root);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://127.0.0.1:${srv.address().port}/index.html${process.env.Q || ''}`;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => localStorage.setItem('msv2-settings', JSON.stringify({ quality: 'high', sound: 0, reduced: true })));
  // timed inside the page (a poll from outside waits behind the first slow frames): when the game says it is ready,
  // and when its first two frames have been drawn
  await p.addInitScript(() => { const M = window.__perf = { ready: 0, frames: [] }; const iv = setInterval(() => { if (window.HSJ && window.HSJ.ready && !M.ready) { M.ready = performance.now(); clearInterval(iv); } }, 10);
    const raf = window.requestAnimationFrame; window.requestAnimationFrame = f => raf(t => { f(t); if (window.HSJ && window.HSJ.ready && M.frames.length < 3) M.frames.push(performance.now()); }); });
  const t0 = Date.now(); await p.goto(url, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.HSJ && window.HSJ.world, null, { timeout: 300000 }); const tWorld = Date.now() - t0;
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 300000 }); const tReady = Date.now() - t0;
  const info = () => p.evaluate(async () => { await new Promise(r => setTimeout(r, 4000)); const W = HSJ.world, i = W.renderer.info; let n = 0; const t0 = performance.now(); await new Promise(res => { const f = () => { n++; if (performance.now() - t0 < 8000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return { msPerFrame: Math.round((performance.now() - t0) / n), calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, programs: i.programs.length }; });
  await p.waitForFunction(() => window.__perf.frames.length >= 2, null, { timeout: 300000 }); const inPage = await p.evaluate(() => ({ readyS: +((window.HSJ.readyAt || __perf.ready) / 1000).toFixed(2), firstFrameS: +(__perf.frames[0] / 1000).toFixed(2), secondFrameS: +(__perf.frames[1] / 1000).toFixed(2) }));
  if (process.argv.includes('--load-only')) { console.log(JSON.stringify({ label, ...inPage })); await b.close(); srv.close(); return; }
  const menu = await info();
  await p.evaluate(() => { HSJ.newGame({ mode: 'sandbox', guide: 'mate' }); }); await p.waitForTimeout(2500);
  await p.evaluate(() => { document.querySelector('#dlg').classList.remove('on'); HSJ.inDlg = false; document.querySelector('#scene [data-sclose]')?.click(); HSJ.camPreset('town'); });
  await p.waitForTimeout(4000); const town = await info();
  await p.evaluate(() => HSJ.camPreset('overview')); await p.waitForTimeout(4000); const overview = await info();
  console.log(JSON.stringify({ label, ...inPage, menu, town, overview, errors: errs.slice(0, 5) }, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

// Load time and renderer cost of a web build (tools/build-web.mjs), served over http as the live site serves it.
//   node tests/e2e/polish_perf.cjs <web build folder> [label] [--load-only]
// Software WebGL: use the numbers to compare versions, not as absolute speed.
// "triangles" and "calls" are the picture itself; shadowTriangles and shadowCalls are the shadow map drawn before it.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(process.argv[2] || 'dist/web'), label = process.argv[3] || path.basename(root);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png' };
const reqs = []; let counting = true;
const srv = http.createServer((q, r) => { if (counting) reqs.push(q.url); const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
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
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 300000 }); const tReady = Date.now() - t0; counting = false;
  const info = () => p.evaluate(async () => { await new Promise(r => setTimeout(r, 4000)); const W = HSJ.world, i = W.renderer.info; let n = 0; const t0 = performance.now(); await new Promise(res => { const f = () => { n++; if (performance.now() - t0 < 8000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    const main = { calls: i.render.calls, triangles: i.render.triangles };
    // three.js clears its counters after the shadow map is drawn, so the usual numbers leave the shadow pass out: count one frame with the clearing off
    i.autoReset = false; i.reset(); W.renderer.render(W.scene, W.camera); const all = { calls: i.render.calls, triangles: i.render.triangles }; i.autoReset = true;
    return { msPerFrame: Math.round((performance.now() - t0) / n), calls: main.calls, triangles: main.triangles, shadowCalls: all.calls - main.calls, shadowTriangles: all.triangles - main.triangles, textures: i.memory.textures, geometries: i.memory.geometries, programs: i.programs.length }; });
  await p.waitForFunction(() => window.__perf.frames.length >= 2, null, { timeout: 300000 }); const inPage = await p.evaluate(() => { const A = window.HSJ, f = A.frameAt || __perf.frames, s = v => v == null ? null : +(v / 1000).toFixed(2);
    // landscapeS: the 3D world exists; firstFrameS: the first picture is on screen (since round 2 the title screen does not wait for the catastrophe library); readyS: a game can start
    return { loadedS: s(A.modAt), landscapeS: s(A.worldAt), stats: A.world.stats, firstFrameS: s(f[0]), secondFrameS: s(f[1]), readyS: s(A.readyAt || __perf.ready), programs: A.world.renderer.info.programs.length }; });
  // what was downloaded before the first picture, as the live site would send it (gzip for text, as GitHub Pages does)
  { const zlib = require('zlib'); let raw = 0, gz = 0; const list = [];
    for (const u of reqs) { const f = path.join(root, decodeURIComponent(u.split('?')[0]).replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) continue; const d = fs.readFileSync(f), z = /\.(js|html|css)$/.test(f) ? zlib.gzipSync(d, { level: 6 }).length : d.length; raw += d.length; gz += z; list.push(path.relative(root, f) + ' ' + (z / 1e6).toFixed(2)); }
    inPage.beforeReadyMB = { files: reqs.length, raw: +(raw / 1e6).toFixed(2), gzip: +(gz / 1e6).toFixed(2) }; if (process.env.LIST) inPage.list = list; }
  if (process.argv.includes('--load-only')) { console.log(JSON.stringify({ label, ...inPage })); await b.close(); srv.close(); return; }
  const menu = await info();
  await p.evaluate(() => { HSJ.newGame({ mode: 'sandbox', guide: 'mate' }); }); await p.waitForTimeout(2500);
  await p.evaluate(() => { document.querySelector('#dlg').classList.remove('on'); HSJ.inDlg = false; document.querySelector('#scene [data-sclose]')?.click(); HSJ.camPreset('town'); });
  await p.waitForTimeout(4000); const town = await info();
  await p.evaluate(() => HSJ.camPreset('overview')); await p.waitForTimeout(4000); const overview = await info();
  await p.evaluate(() => HSJ.world.flyTo(326, 440, 230, 1.15, 0.6, 0.1)); await p.waitForTimeout(4000); const forest = await info(); /* in the trees east of the town, 230 m from the ground */
  await p.evaluate(() => HSJ.world.flyTo(268, 404, 120, 1.15, 0.5, 0.1)); await p.waitForTimeout(4000); const street = await info(); /* low over the main street */
  console.log(JSON.stringify({ label, ...inPage, menu, town, overview, forest, street, errors: errs.slice(0, 5) }, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

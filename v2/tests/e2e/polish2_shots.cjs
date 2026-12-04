// Round 2 of the OzBot polish: screenshots with the renderer's cost for each view (trees at four distances, rain,
// snow, buildings close up, a building site, the camera pad, the Settings dialog).
//   node tests/e2e/polish2_shots.cjs <web build folder> <out folder> [only,names]
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(process.argv[2] || 'dist/web'), out = path.resolve(process.argv[3] || 'tests/e2e/shots'), only = (process.argv[4] || '').split(',').filter(Boolean);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  fs.mkdirSync(out, { recursive: true }); await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => localStorage.setItem('msv2-settings', JSON.stringify({ quality: 'high', sound: 0, reduced: true, light: 'plan' })));
  await p.goto(`http://127.0.0.1:${srv.address().port}/index.html?mute=1`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 300000 });
  const want = n => !only.length || only.includes(n);
  const shot = async (n, wait = 14000) => { if (!want(n)) return; await p.waitForTimeout(wait); await p.screenshot({ path: path.join(out, n + '.png'), timeout: 300000 });
    const i = await p.evaluate(() => { const r = HSJ.world.renderer.info.render; return r.calls + ' calls, ' + (r.triangles / 1e6).toFixed(2) + ' M triangles'; }); console.log('shot', n, i); };
  const quiet = () => p.evaluate(() => { const q = s => document.querySelector(s); (q('#scene [data-amb]') || q('#scene [data-sclose2]') || q('#scene [data-sclose]') || q('#dskip') || q('#dnext'))?.click(); q('#modal').classList.remove('on'); });
  const day = (d, wx) => p.evaluate(([d, wx]) => { const S = HSJ.S; S.day = d; HSJ.world.colourTerrain(S.day, 1); if (HSJ.polish) { HSJ.polish.lastDay = -1; HSJ.polish.wx = null; HSJ.polish.daily(); } HSJ.after(); if (wx) (HSJ.polish?.debugWeather || (k => HSJ.world.setWeather(k)))(wx); }, [d, wx || null]);
  const fly = (...a) => p.evaluate(a => HSJ.world.flyTo(...a, 0.1), a);
  await shot('01_title', 20000);
  await p.evaluate(() => HSJ.newGame({ mode: 'campaign', guide: 'nudge', chapter: 7 })); await p.waitForTimeout(3000);
  for (let i = 0; i < 14; i++) { await quiet(); await p.waitForTimeout(900); }
  await p.evaluate(() => { HSJ.world.todAuto = false; HSJ.world.tod = 0.4; HSJ.camPreset('town'); });
  await day(15, 'clear'); await shot('02_town');
  await fly(326, 440, 230, 1.15, 0.6); await shot('03_trees_230m');
  await fly(326, 440, 600, 1.1, 0.6); await shot('04_trees_600m');
  await fly(326, 440, 1500, 1.0, 0.6); await shot('05_trees_1500m');
  await fly(326, 440, 4500, 0.95, 0.6); await shot('06_trees_4500m');
  await fly(262, 400, 16000, 0.75, 0.4); await shot('07_overview');
  await fly(268, 404, 700, 1.1, 0.5); await day(15, 'rain'); await shot('08_town_rain');
  await day(15, 'storm'); await shot('09_town_storm');
  await day(195, 'snow'); await shot('10_town_snow');
  await fly(262, 400, 6000, 0.9, 0.4); await shot('11_lake_snow');
  await day(15, 'clear'); await fly(268, 404, 120, 1.15, 0.5); await shot('12_buildings_close');
  await fly(271, 402, 70, 1.25, 2.2); await shot('13_buildings_closer');
  await p.evaluate(() => { HSJ.debugOwnMountainside(40); }); await fly(214, 420, 420, 1.0, 0.3); await day(285, 'clear'); await shot('14_estate_sites');
  await fly(214, 420, 160, 1.1, 0.3); await shot('15_estate_close');
  if (want('16_settings')) { await p.evaluate(() => { HSJ.camPreset('town'); (HSJ.settings || HSJ.openSettings)?.(); }); await shot('16_settings', 8000); }
  console.log('errors', JSON.stringify(errs.slice(0, 8)));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

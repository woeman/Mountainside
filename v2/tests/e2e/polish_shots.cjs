// Screenshots of the OzBot polish: the shared look, the goal banner, the radio, the seasons and the weather.
//   node tests/e2e/polish_shots.cjs <web build folder> <out folder> [only,names]
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(process.argv[2] || 'dist/web'), out = path.resolve(process.argv[3] || 'tests/e2e/shots'), only = (process.argv[4] || '').split(',').filter(Boolean);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.webp': 'image/webp' };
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
  const shot = async (n, wait = 14000) => { if (!want(n)) return; await p.waitForTimeout(wait); await p.screenshot({ path: path.join(out, n + '.png'), timeout: 300000 }); console.log('shot', n); };
  const quiet = () => p.evaluate(() => { const q = s => document.querySelector(s); (q('#scene [data-amb]') || q('#scene [data-sclose2]') || q('#scene [data-sclose]') || q('#dskip') || q('#dnext'))?.click(); q('#modal').classList.remove('on'); });
  const day = (d, wx) => p.evaluate(([d, wx]) => { const S = HSJ.S; S.day = d; HSJ.world.colourTerrain(S.day, 1); if (HSJ.polish) { HSJ.polish.lastDay = -1; HSJ.polish.wx = null; HSJ.polish.daily(); } HSJ.after(); if (wx) (HSJ.polish?.debugWeather || (k => HSJ.world.setWeather(k)))(wx); }, [d, wx || null]);
  await shot('01_title', 20000);
  await p.evaluate(() => HSJ.newGame({ mode: 'campaign', guide: 'nudge', chapter: 7 })); await p.waitForTimeout(3000);
  for (let i = 0; i < 14; i++) { await quiet(); await p.waitForTimeout(900); }
  await p.evaluate(() => { HSJ.world.todAuto = false; HSJ.world.tod = 0.46; HSJ.camPreset('town'); });
  await day(15, 'clear'); await shot('02_hud_goal_summer');
  await p.evaluate(() => document.querySelector('#tFin')?.click()); await shot('03_finance_panel', 6000); await p.evaluate(() => HSJ.closePanel());
  await p.evaluate(() => { document.querySelector('#ozradio [data-a=menu]')?.click(); }); await shot('04_radio_menu', 5000); await p.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  await p.evaluate(() => HSJ.world.flyTo(262, 400, 16000, 0.75, 0.4, 0.1));
  await day(15, 'clear'); await shot('05_overview_summer');
  await day(105, 'clear'); await shot('06_overview_autumn');
  await day(195, 'snow'); await shot('07_overview_winter_snow');
  await day(285, 'clear'); await shot('08_overview_spring');
  await p.evaluate(() => HSJ.world.flyTo(268, 404, 700, 1.1, 0.5, 0.1));
  await day(105, 'clear'); await shot('09_town_autumn_trees');
  await day(15, 'storm'); await shot('10_town_summer_storm');
  await day(20, 'smoke'); await shot('11_town_smoke_haze');
  await p.evaluate(() => { HSJ.debugOwnMountainside(40); HSJ.world.flyTo(214, 420, 520, 1.05, 0.3, 0.1); }); await day(285, 'clear'); await shot('12_estate_sites_spring');
  await p.evaluate(() => HSJ.world.flyTo(150, 330, 5200, 1.15, 1.2, 0.1)); await day(225, 'clear'); await shot('13_range_snowline_august');
  console.log('errors', JSON.stringify(errs.slice(0, 8)));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

// Ground-cover screenshots and frame times at the zoom levels people actually play at. Run:
// node tests/e2e/foliage_shots.cjs <outdir> [prefix] [quality] [html]   VIEWS=a,b   MENU=1 (title screen)
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || path.join(__dirname, 'shots'); const PRE = process.argv[3] || 'g'; const Q = process.argv[4] || 'high';
const HTML = process.argv[5] || path.resolve(__dirname, '../../dist/index.html');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +(process.env.VW || 1280), height: +(process.env.VH || 760) }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(([q, menu]) => localStorage.setItem('msv2-settings', JSON.stringify({ quality: q, sound: 0, reduced: !menu, autosave: 0 })), [Q, !!process.env.MENU]);
  p.setDefaultTimeout(400000);
  const t0 = Date.now(); await p.goto('file://' + HTML);
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 400000 }); const loadS = (Date.now() - t0) / 1000;
  const fps = () => p.evaluate(async () => { const t0 = performance.now(); let n = 0; await new Promise(res => { const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }); const i = HSJ.world.renderer.info.render; return { msPerFrame: Math.round((performance.now() - t0) / n), tris: i.triangles, calls: i.calls }; });
  const res = [];
  if (process.env.MENU) { const times = (process.env.TIMES || '6,40').split(',').map(Number);
    for (const ts of times) { await p.evaluate(t => { const W = HSJ.world; if (W.menuFly) W.menuFly.t = t; }, ts); await p.waitForTimeout(+(process.env.WAIT || 4000));
      const perf = await fps(); await p.screenshot({ path: path.join(OUT, `${PRE}_menu_${ts}.png`) }); res.push({ view: 'menu' + ts, ...perf }); }
    console.log(JSON.stringify({ quality: Q, loadS, views: res, stats: await p.evaluate(() => HSJ.world.stats), errors: errs.slice(0, 5) })); await b.close(); return; }
  await p.evaluate(() => { HSJ.newGame({ mode: 'sandbox', guide: 'mate' }); }); await p.waitForTimeout(2500);
  await p.evaluate(() => { document.querySelector('#dlg').classList.remove('on'); HSJ.inDlg = false; HSJ.closeModal?.(); document.querySelector('#scene [data-sclose]')?.click(); });
  if (!process.env.UI) await p.addStyleTag({ content: '#top,#tools,#rhys,#objt,#dlg,#toasts,#legend,.pin{display:none!important}.labels{display:none!important}' });
  // [name, gx, gy, dist, tilt, azimuth]
  const views = [
    ['estate_2200', 217, 419, 2200, 0.85, 0.6],   // the default "open a site" zoom, over the Mountainside estate
    ['town_4200', 281, 430, 4200, 0.95, 0.6],     // the "town" camera button
    ['hills_1500', 175, 360, 1500, 0.95, 1.2],    // tussock hills west of the lake
    ['monaro_2200', 470, 300, 2200, 0.9, 2.2],    // farmland east of the lake
    ['mid_900', 245, 395, 900, 1.05, 0.9],
    ['close_420', 217, 419, 420, 1.18, 0.6],      // the "close" camera button
  ];
  const only = (process.env.VIEWS || '').split(',').filter(Boolean);
  for (const [k, gx, gy, dist, tilt, az] of views) { if (only.length && !only.includes(k)) continue;
    await p.evaluate(([gx, gy, dist, tilt, az]) => { const W = HSJ.world; W.todAuto = false; W.tod = 0.4; W.flyTo(gx, gy, dist, tilt, az, 0.01); }, [gx, gy, dist, tilt, az]);
    await p.waitForTimeout(+(process.env.WAIT || 5000)); const perf = await fps();
    await p.screenshot({ path: path.join(OUT, `${PRE}_${k}.png`) }); res.push({ view: k, ...perf }); }
  console.log(JSON.stringify({ quality: Q, loadS, views: res, errors: errs.slice(0, 5) }));
  await b.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

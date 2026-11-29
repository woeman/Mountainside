// Farm and title-screen screenshots and frame times. Run:
// NODE_PATH=<playwright> node tests/e2e/farm_shots.cjs <outdir> [prefix] [quality] [html]   VIEWS=a,b  MENU=1 (title screen shots)
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || path.join(__dirname, 'shots'); const PRE = process.argv[3] || 'f'; const Q = process.argv[4] || 'high';
const HTML = process.argv[5] || path.resolve(__dirname, '../../dist/index.html');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +(process.env.VW || 1280), height: +(process.env.VH || 760) }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(([q, menu]) => localStorage.setItem('msv2-settings', JSON.stringify({ quality: q, sound: 0, reduced: !menu, autosave: 0 })), [Q, !!process.env.MENU]);
  p.setDefaultTimeout(300000);
  const t0 = Date.now(); await p.goto('file://' + HTML);
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 300000 }); const loadS = (Date.now() - t0) / 1000;
  const fps = () => p.evaluate(async () => { const t0 = performance.now(); let n = 0; await new Promise(res => { const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }); const i = HSJ.world.renderer.info.render; return { msPerFrame: Math.round((performance.now() - t0) / n), tris: i.triangles, calls: i.calls }; });
  const res = [];
  if (process.env.MENU) { // the live title screen: a shot every SHOT_S seconds of its loop
    const times = (process.env.TIMES || '6,30,55,80,105,130').split(',').map(Number);
    for (const ts of times) { await p.evaluate(t => { const W = HSJ.world; if (W.menuFly) W.menuFly.t = t; }, ts); await p.waitForTimeout(+(process.env.WAIT || 3000));
      const perf = await fps(); await p.screenshot({ path: path.join(OUT, `${PRE}_menu_${ts}.png`) }); res.push({ view: 'menu' + ts, ...perf, cam: await p.evaluate(() => { const c = HSJ.world.camera.position, T = HSJ.T || {}; return [Math.round(c.x), Math.round(c.y), Math.round(c.z)]; }) }); }
    console.log(JSON.stringify({ quality: Q, loadS, views: res, stats: await p.evaluate(() => HSJ.world.stats.farm), errors: errs.slice(0, 5) })); await b.close(); return; }
  await p.evaluate(() => { HSJ.newGame({ mode: 'sandbox', guide: 'mate' }); }); await p.waitForTimeout(2500);
  await p.evaluate(() => { document.querySelector('#dlg').classList.remove('on'); HSJ.inDlg = false; HSJ.closeModal?.(); document.querySelector('#scene [data-sclose]')?.click(); });
  if (process.env.EVAL) await p.evaluate(process.env.EVAL);
  if (!process.env.UI) await p.addStyleTag({ content: '#top,#tools,#rhys,#objt,#dlg,#toasts,#legend,.pin{display:none!important}.labels{display:none!important}' });
  // [name, gx, gy, dist, tilt, azimuth]
  const views = [
    ['wide_east', 470, 300, 9000, 0.9, 2.2],       // the Monaro farms east of the lake
    ['farm_mid', 550, 328, 2200, 1.0, 2.6],        // Coolamatong
    ['yard', 550, 328, 380, 1.1, 2.4],             // its homestead yard
    ['yard_low', 550, 328, 120, 1.3, 2.0],
    ['crops', 196, 685, 900, 1.05, 1.2],          // Merrigang, south
    ['crops_low', 200, 308, 220, 1.25, 0.8],       // Kara Creek, west of the lake
    ['paddock_low', 87, 664, 160, 1.3, 1.6],      // Wollondibby, sheep country
    // the title screen's building sites, close up (run with EVAL='HSJ.world.construction.setVisible(true)')
    ['site_east', 333.5, 331.5, 260, 1.15, 2.2], ['site_east_far', 333.5, 331.5, 750, 1.42, 1.9], ['site_estate', 217, 419, 230, 1.15, 0.6], ['site_tyrolean', 304.5, 363.5, 200, 1.15, 2.6],
  ];
  const only = (process.env.VIEWS || '').split(',').filter(Boolean);
  for (const [k, gx, gy, dist, tilt, az] of views) { if (only.length && !only.includes(k)) continue;
    await p.evaluate(([gx, gy, dist, tilt, az]) => { const W = HSJ.world; W.todAuto = false; W.tod = 0.4; W.flyTo(gx, gy, dist, tilt, az, 0.01); }, [gx, gy, dist, tilt, az]);
    await p.waitForTimeout(+(process.env.WAIT || 4000)); const perf = await fps();
    await p.screenshot({ path: path.join(OUT, `${PRE}_${k}.png`) }); res.push({ view: k, ...perf }); }
  console.log(JSON.stringify({ quality: Q, loadS, views: res, stats: await p.evaluate(() => HSJ.world.stats.farm), errors: errs.slice(0, 5) }));
  await b.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

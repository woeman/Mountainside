// Ground, grass and town-centre screenshots for judging terrain sharpness (the views Will flagged as blurry:
// medium and close zoom over open grass and bush), the Mountainside estate and the main street. Also frame time.
// Run: NODE_PATH=<playwright> node tests/e2e/ground_shots.cjs <outdir> [prefix] [quality] [html]   VIEWS=a,b  OWN=1 (buy Mountainside)
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || path.join(__dirname, 'shots'); const PRE = process.argv[3] || 'g'; const Q = process.argv[4] || 'high';
const HTML = process.argv[5] || path.resolve(__dirname, '../../dist/index.html');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +(process.env.VW || 1280), height: +(process.env.VH || 760) }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(q => localStorage.setItem('msv2-settings', JSON.stringify({ quality: q, sound: 0, reduced: true, autosave: 0 })), Q);
  p.setDefaultTimeout(300000);
  const t0 = Date.now(); await p.goto('file://' + HTML);
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 300000 }); const loadS = (Date.now() - t0) / 1000;
  await p.evaluate(() => { HSJ.newGame({ mode: 'sandbox', guide: 'mate' }); }); await p.waitForTimeout(2500);
  await p.evaluate(() => { document.querySelector('#dlg').classList.remove('on'); HSJ.inDlg = false; HSJ.closeModal?.(); document.querySelector('#scene [data-sclose]')?.click(); });
  if (process.env.OWN) await p.evaluate(() => HSJ.debugOwnMountainside?.());
  if (process.env.EVAL) await p.evaluate(process.env.EVAL); // debugging hook, e.g. EVAL='HSJ.world.grass.layers.forEach(m=>m.visible=false)'
  if (!process.env.UI) await p.addStyleTag({ content: '#top,#tools,#rhys,#objt,#dlg,#toasts,#legend,.pin{display:none!important}' + (process.env.LABELS ? '' : '.labels{display:none!important}') });
  // [name, gx, gy, dist, tilt, azimuth]
  const views = [
    ['hill_mid', 292, 470, 1400, 1.0, 2.6],        // Will's first shot: open grass and bush on the hills south of the lake
    ['hill_wide', 262, 470, 3200, 1.05, 3.1],      // Will's second shot
    ['grass_close', 300, 588, 320, 1.15, 1.4],     // Mowenbah paddocks close up
    ['grass_low', 300, 590, 90, 1.32, 1.4],        // standing in a paddock
    ['bush_close', 303, 486, 260, 1.12, 1.0],
    ['jindabyne', 250, 418, 5200, 0.85, 1.55],    // Will's third shot (looking west over the town)
    ['mountainside', 222, 418, 900, 1.0, 0.25],    // the estate west of Barry Way, from the lake side
    ['mountainside_close', 223, 418, 330, 1.12, 0.4],
    ['centre', 268, 403, 420, 1.0, 0.5],           // town centre and main street
    ['centre_low', 266.8, 401.9, 75, 1.36, 1.5],    // standing at the end of Snowy River Avenue looking west
    ['centre_square', 268.6, 402.6, 160, 1.15, 2.4],
  ];
  const res = [], only = (process.env.VIEWS || '').split(',').filter(Boolean);
  for (const [k, gx, gy, dist, tilt, az] of views) { if (only.length && !only.includes(k)) continue;
    await p.evaluate(([gx, gy, dist, tilt, az]) => { const W = HSJ.world; W.todAuto = false; W.tod = 0.42; W.flyTo(gx, gy, dist, tilt, az, 0.01); }, [gx, gy, dist, tilt, az]);
    await p.waitForTimeout(+(process.env.WAIT || 4000));
    const perf = await p.evaluate(async () => { const t0 = performance.now(); let n = 0; await new Promise(res => { const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }); const i = HSJ.world.renderer.info; return { ms: Math.round((performance.now() - t0) / n), calls: i.render.calls, tris: i.render.triangles }; });
    await p.screenshot({ path: path.join(OUT, `${PRE}_${k}.png`) }); res.push({ view: k, ...perf });
  }
  console.log(JSON.stringify({ quality: Q, loadS, views: res, errors: errs.slice(0, 5) }));
  await b.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

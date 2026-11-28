// Screenshots of the title screen and several terrain views, for judging the look of the land.
// Run: NODE_PATH=<playwright> node tests/e2e/terrain_shots.cjs <outdir> [prefix] [quality]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || path.join(__dirname, 'shots'); const PRE = process.argv[3] || 't'; const Q = process.argv[4] || 'high';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(q => localStorage.setItem('msv2-settings', JSON.stringify({ quality: q, sound: 0, reduced: false, autosave: 0 })), Q);
  p.setDefaultTimeout(240000);
  await p.goto('file://' + path.resolve(__dirname, '../../dist/index.html'));
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 240000 });
  await p.waitForTimeout(+(process.env.MENU1 || 7000));
  await p.screenshot({ path: path.join(OUT, `${PRE}_menu.png`) });
  // MENUT=60,140 jumps the title-screen flyover to those times (seconds) for extra shots: light changes over a 3-minute cycle
  for (const t of (process.env.MENUT || '').split(',').filter(Boolean)) { await p.evaluate(t => { HSJ.world.menuFly.t = +t; }, t); await p.waitForTimeout(4000); await p.screenshot({ path: path.join(OUT, `${PRE}_menu_t${t}.png`) }); }
  if (process.env.MENU2) { await p.waitForTimeout(+process.env.MENU2); await p.screenshot({ path: path.join(OUT, `${PRE}_menu2.png`) }); }
  await p.evaluate(() => { HSJ.newGame({ mode: 'sandbox', guide: 'mate' }); }); await p.waitForTimeout(2500);
  for (let i = 0; i < 4; i++) { const b = await p.$('#dlg button'); if (b && await b.isVisible()) { await b.click().catch(() => {}); await p.waitForTimeout(400); } }
  await p.evaluate(() => { document.querySelector('#scene [data-sclose]')?.click(); HSJ.closeModal?.(); });
  if (process.env.NOUI) await p.addStyleTag({ content: '#top,#tools,#rhys,#objt,#dlg,#toasts,#legend,.labels{display:none!important}' });
  const views = { wide: [2500, 5200, 9800, 1200, 30, 900], far: [-9000, 9000, 16000, 0, 0, 0], low: [-1500, 1300, 5200, 1500, 0, 600], close: [1500, 450, 2600, 1100, 0, 1400], edge: [7000, 2200, -7000, 3000, 0, -3000], top: [100, 26000, 400, 0, 0, 0] };
  for (const [k, v] of Object.entries(views)) {
    await p.evaluate(v => { const W = HSJ.world; W.anim = null; W.pathAnim = null; W.todAuto = false; W.tod = 0.42; W.camera.position.set(v[0], v[1], v[2]); W.controls.target.set(v[3], v[4], v[5]); W.controls.update(); }, v);
    await p.waitForTimeout(3500);
    await p.screenshot({ path: path.join(OUT, `${PRE}_${k}.png`) });
  }
  console.log('errors', errs.length, errs.slice(0, 5));
  await b.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

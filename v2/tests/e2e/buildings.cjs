// Visual check of the building models: all eight types finished, and one house at each
// construction stage, by day and at night. Uses throwaway display-only properties in a sandbox.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.addInitScript(() => localStorage.setItem('msv2-settings', JSON.stringify({ quality: 'medium', sound: 0, reduced: true })));
  const errs = []; p.on('pageerror', e => errs.push('PAGEERROR ' + e.stack)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../../dist/index.html'));
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 180000 });
  await p.evaluate(() => { HSJ.newGame({ mode: 'sandbox', guide: 'mate' }); });
  await p.waitForTimeout(2500); await p.evaluate(() => { document.querySelector('#dlg').classList.remove('on'); HSJ.inDlg = false; HSJ.closeModal?.(); document.querySelector('#scene [data-sclose]')?.click(); });
  const r = await p.evaluate(() => { const S = HSJ.S, x0 = 214, y0 = 572; let id = 900000; const types = ['house', 'townhouse', 'chalet', 'worker', 'apartments', 'lodge', 'hotel', 'shops'];
    types.forEach((t, i) => S.props.push({ id: id++, owner: 'player', projId: -1, type: t, status: 'complete', progress: 1, gx: x0 + (i % 4) * 2.6, gy: y0 + Math.floor(i / 4) * 2.4, rot: 0, devSlope: 3, mit: i === 0 ? { apz: 1, tanks: 1 } : {}, std: 'std', dmg: 0, kind: 'home' }));
    for (let k = 0; k < 7; k++) S.props.push({ id: id++, owner: 'player', projId: -1, type: k === 4 ? 'apartments' : 'house', status: k === 6 ? 'complete' : 'construction', progress: [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1][k], gx: x0 + k * 1.3, gy: y0 + 5.4, rot: 0, devSlope: 2, mit: {}, std: 'std', dmg: k === 6 ? 0.3 : 0, kind: 'home' });
    HSJ.world.syncProps(S); HSJ.world.flyTo(x0 + 4, y0 + 3, 520, 1.05, 0.5, 0.01); HSJ.setLight('plan'); return S.props.length; });
  await p.waitForTimeout(3000); await p.screenshot({ path: path.join(OUT, 'b01_types_day.png') });
  await p.evaluate(() => { HSJ.world.flyTo(218, 577.4, 300, 1.1, 0.3, 0.01); }); await p.waitForTimeout(2500); await p.screenshot({ path: path.join(OUT, 'b02_stages.png') });
  await p.evaluate(() => { HSJ.setLight('night'); HSJ.world.flyTo(218, 573, 560, 1.0, 0.5, 0.01); }); await p.waitForTimeout(3000); await p.screenshot({ path: path.join(OUT, 'b03_night.png') });
  await p.evaluate(() => { HSJ.setLight('dusk'); HSJ.camPreset('town'); }); await p.waitForTimeout(3500); await p.screenshot({ path: path.join(OUT, 'b04_town_dusk.png') });
  const perf = await p.evaluate(async () => { const t0 = performance.now(); let n = 0; await new Promise(res => { const f = () => { n++; if (performance.now() - t0 < 8000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }); return { frames: n, msPerFrame: Math.round((performance.now() - t0) / n), calls: HSJ.world.renderer.info.render.calls, tris: HSJ.world.renderer.info.render.triangles }; });
  console.log('props', r, 'perf (software GL)', JSON.stringify(perf)); console.log('ERRORS', errs.length, errs.slice(0, 10).join('\n'));
  await b.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

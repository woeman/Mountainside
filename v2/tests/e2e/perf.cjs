// Frame-time check for an early scene and a dense late scene (about 200 finished player
// buildings), at low and high quality. Software WebGL (SwiftShader) is far slower than any
// real GPU, so these numbers are for comparing settings and versions, not absolute speed.
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const out = [];
  for (const quality of ['low', 'high']) {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.addInitScript(q => localStorage.setItem('msv2-settings', JSON.stringify({ quality: q, sound: 0, reduced: true })), quality);
    await p.goto('file://' + path.resolve(__dirname, '../../dist/index.html'));
    await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 180000 });
    await p.evaluate(() => { HSJ.newGame({ mode: 'sandbox', guide: 'mate' }); }); await p.waitForTimeout(2500);
    await p.evaluate(() => { document.querySelector('#dlg').classList.remove('on'); HSJ.inDlg = false; document.querySelector('#scene [data-sclose]')?.click(); HSJ.camPreset('town'); });
    const measure = () => p.evaluate(async () => { await new Promise(r => setTimeout(r, 2500)); const t0 = performance.now(); let n = 0; await new Promise(res => { const f = () => { n++; if (performance.now() - t0 < 10000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }); const i = HSJ.world.renderer.info; return { msPerFrame: Math.round((performance.now() - t0) / n), drawCalls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries }; });
    const early = await measure();
    const n = await p.evaluate(() => { const S = HSJ.S, types = ['house', 'townhouse', 'chalet', 'worker', 'apartments', 'lodge', 'hotel', 'shops']; let id = 800000, k = 0;
      const sites = [[281.5, 448.5], [211.5, 567.5], [304.5, 363.5], [299.5, 111.5], [302.5, 595.5], [332.5, 332.5], [276.5, 402.5]];
      for (const [x, y] of sites) for (let i = 0; i < 30; i++) S.props.push({ id: id++, owner: 'player', projId: -1, type: types[(k++) % 8], status: i % 7 ? 'complete' : 'construction', progress: (i % 7) / 7, gx: x + (i % 6) * 1.1 - 3, gy: y + Math.floor(i / 6) * 1.1 - 3, rot: 0, devSlope: 4, mit: {}, std: 'std', dmg: 0, kind: 'home' });
      HSJ.world.syncProps(S); HSJ.camPreset('town'); return id - 800000; });
    const late = await measure();
    out.push({ quality, early, late, extraBuildings: n, errors: errs.length });
    await p.close();
  }
  console.log(JSON.stringify(out, null, 1)); await b.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

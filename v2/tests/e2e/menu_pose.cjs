// Try title-screen still views. Run: POSES='[[gx,gy,h,lgx,lgy,lh,tod],...]' node tests/e2e/menu_pose.cjs <outdir> [prefix] [quality] [html]
// With no POSES it shoots the built-in view. Prints frame times.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || path.join(__dirname, 'shots'); const PRE = process.argv[3] || 'pose'; const Q = process.argv[4] || 'high';
const HTML = process.argv[5] || path.resolve(__dirname, '../../dist/index.html'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +(process.env.VW || 1280), height: +(process.env.VH || 760) }, deviceScaleFactor: +(process.env.DPR || 1) });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(q => localStorage.setItem('msv2-settings', JSON.stringify({ quality: q, sound: 0, reduced: false, autosave: 0 })), Q);
  p.setDefaultTimeout(400000); await p.goto('file://' + HTML); await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 400000 });
  if (process.env.NOMENU) await p.addStyleTag({ content: '#menu{display:none!important}' });
  const poses = process.env.POSES ? JSON.parse(process.env.POSES) : [null], res = [];
  for (let k = 0; k < poses.length; k++) { await p.evaluate(P => { HSJ.world.menuPoseOverride = P; }, poses[k]); await p.waitForTimeout(+(process.env.WAIT || 6000));
    const perf = await p.evaluate(async () => { const t0 = performance.now(); let n = 0; await new Promise(r => { const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); }); const i = HSJ.world.renderer.info.render; return { ms: Math.round((performance.now() - t0) / n), tris: i.triangles, calls: i.calls }; });
    await p.screenshot({ path: path.join(OUT, `${PRE}_${k}.png`) });
    const parts = await p.evaluate(() => { const W = HSJ.world, R = W.renderer, cnt = () => { R.info.autoReset = false; R.info.reset(); R.render(W.scene, W.camera); const t = R.info.render.triangles; R.info.autoReset = true; return t; };
      const all = cnt(); W.shrubs?.setVisible(false); const noShrub = cnt(); W.shrubs?.setVisible(true); return { shrubTris: all - noShrub }; });
    res.push({ k, pose: poses[k], ...perf, ...parts }); }
  console.log(JSON.stringify({ res, stats: await p.evaluate(() => ({ shrubs: HSJ.world.stats.shrubs, trees: HSJ.world.stats.trees, rocks: HSJ.world.stats.rocks })), errors: errs.slice(0, 5) })); await b.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

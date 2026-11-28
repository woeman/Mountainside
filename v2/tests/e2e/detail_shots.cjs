// Close-up screenshots for judging town and tree detail: the real (OSM) town, the player's eight
// building types, and forest at three distances. Also records frame time and draw counts per view.
// Run: NODE_PATH=<playwright> node tests/e2e/detail_shots.cjs <outdir> [prefix] [quality] [html]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || path.join(__dirname, 'shots'); const PRE = process.argv[3] || 'd'; const Q = process.argv[4] || 'high';
const HTML = process.argv[5] || path.resolve(__dirname, '../../dist/index.html');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(q => localStorage.setItem('msv2-settings', JSON.stringify({ quality: q, sound: 0, reduced: true, autosave: 0 })), Q);
  p.setDefaultTimeout(300000);
  const t0 = Date.now(); await p.goto('file://' + HTML);
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 300000 }); const loadS = (Date.now() - t0) / 1000;
  await p.evaluate(() => { HSJ.newGame({ mode: 'sandbox', guide: 'mate' }); }); await p.waitForTimeout(2500);
  await p.evaluate(() => { document.querySelector('#dlg').classList.remove('on'); HSJ.inDlg = false; HSJ.closeModal?.(); document.querySelector('#scene [data-sclose]')?.click(); });
  await p.addStyleTag({ content: '#top,#tools,#rhys,#objt,#dlg,#toasts,#legend,.labels,.pin{display:none!important}' });
  // eight player building types on a gentle slope west of town
  await p.evaluate(() => { const S = HSJ.S, x0 = 214, y0 = 572; let id = 900000; const types = ['house', 'townhouse', 'chalet', 'worker', 'apartments', 'lodge', 'hotel', 'shops'];
    types.forEach((t, i) => S.props.push({ id: id++, owner: 'player', projId: -1, type: t, status: 'complete', progress: 1, gx: x0 + (i % 4) * 2.6, gy: y0 + Math.floor(i / 4) * 2.4, rot: 0, devSlope: 3, mit: i === 0 ? { apz: 1, tanks: 1 } : {}, std: 'std', dmg: 0, kind: 'home' }));
    HSJ.world.syncProps(S); });
  const views = [['town_close', 262, 409, 650, 1.05, 0.6], ['town_low', 266, 414, 300, 1.25, 2.2], ['town_mid', 270, 420, 1800, 0.95, 0.6], ['types', 218, 574, 480, 1.05, 0.5], ["forest_close", "F", 0, 260, 1.12, 1.0], ['forest_mid', 'F', 0, 1500, 1.05, 1.0], ['forest_far', 'F', 0, 5000, 0.85, 1.0], ['wide', 262, 400, 16000, 0.75, 0.4], ['edge', 'C', [7000, 2200, -7000, 3000, 0, -3000]], ['far', 'C', [-9000, 9000, 16000, 0, 0, 0]], ['edge_low', 'C', [-6500, 700, 9000, -9500, 0, 9500]], ['shore', 266, 392, 260, 1.2, 3.6], ['house_close', 262, 409, 110, 1.2, 0.6], ['types_close', 219, 574, 230, 1.12, 0.5], ['night_close', 262, 409, 160, 1.15, 0.6], ['night', 266, 414, 700, 1.1, 2.2]];
  const res = [], only = (process.env.VIEWS || '').split(',').filter(Boolean);
  for (const [k, gx, gy, dist, tilt, az] of views) { if (only.length && !only.includes(k)) continue;
    await p.evaluate(([k, gx, gy, dist, tilt, az]) => { const W = HSJ.world; W.todAuto = false; W.tod = k.startsWith('night') ? 1.07 : 0.42; if (gx === 'C') { W.anim = null; W.camera.position.set(gy[0], gy[1], gy[2]); W.controls.target.set(gy[3], gy[4], gy[5]); W.controls.update(); return; } if (gx === 'F') { gx = 303; gy = 486; } W.flyTo(gx, gy, dist, tilt, az, 0.01); }, [k, gx, gy, dist, tilt, az]);
    await p.waitForTimeout(+(process.env.WAIT || 4000));
    const perf = await p.evaluate(async () => { const t0 = performance.now(); let n = 0; await new Promise(res => { const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }); const i = HSJ.world.renderer.info, Wd = HSJ.world; return { ms: Math.round((performance.now() - t0) / n), calls: i.render.calls, tris: i.render.triangles, dyn: { tree: Wd.forest?.stats, rock: Wd.rocks?.stats, band: Wd.bandTrees?.stats } }; });
    await p.screenshot({ path: path.join(OUT, `${PRE}_${k}.png`) }); res.push({ view: k, ...perf });
  }
  const mem = await p.evaluate(() => ({ heapMB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6), geoms: HSJ.world.renderer.info.memory.geometries, tex: HSJ.world.renderer.info.memory.textures }));
  const stats = await p.evaluate(() => HSJ.world.stats || null);
  console.log(JSON.stringify({ quality: Q, loadS, mem, stats, views: res, errors: errs.slice(0, 5) }));
  await b.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

// Measures water flicker: renders the same view twice with the camera nudged by under a metre
// (what a small mouse drag does) and counts lake pixels where the lakebed shows through the water.
// Run: NODE_PATH=<playwright> node tests/e2e/water_flicker.cjs [quality]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const Q = process.argv[2] || 'high';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  await p.addInitScript(q => localStorage.setItem('msv2-settings', JSON.stringify({ quality: q, sound: 0, reduced: true, autosave: 0 })), Q);
  p.on('pageerror', e => console.log('PAGEERROR', e.stack)); p.setDefaultTimeout(240000);
  await p.goto('file://' + path.resolve(__dirname, '../../dist/index.html'));
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 240000 });
  // views: [camera offset from lake centre (x, height, z)] at several distances, like normal play
  const views = [[2500, 5200, 9800], [1500, 2500, 4000], [800, 1200, 2200], [3000, 1400, 6000], [600, 500, 1500]];
  let total = 0, worst = 0;
  for (let k = 0; k < views.length; k++) {
    const r = await p.evaluate(([v, k]) => {
      const W = HSJ.world, cam = W.camera, R = W.renderer, gl = R.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const c = W.water.position.clone(); c.y = W.water.position.y;
      const read = () => { const a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
      const shoot = (dx) => { cam.position.set(c.x + v[0] + dx, c.y + v[1] + dx * .5, c.z + v[2] + dx); cam.lookAt(c); cam.updateMatrixWorld(); if (W.syncNear) W.syncNear(); R.render(W.scene, cam); return read(); };
      // mask of water pixels: water drawn flat magenta, everything else as usual
      const om = W.water.material; W.water.material = new (W.wakeMesh.material.constructor)({ color: 0xff00ff, toneMapped: false, fog: false, alphaMap: om.alphaMap, alphaTest: om.alphaTest, polygonOffset: om.polygonOffset, polygonOffsetFactor: om.polygonOffsetFactor, polygonOffsetUnits: om.polygonOffsetUnits }); const M = shoot(0); W.water.material = om;
      const A = shoot(0), B = shoot(0.35), N = (W.water.visible = false, shoot(0)); W.water.visible = true;
      let water = 0, through = 0, changed = 0;
      for (let i = 0; i < w * h * 4; i += 4) { const isW = M[i] > 200 && M[i + 1] < 60 && M[i + 2] > 200; if (!isW) continue; water++;
        const dAB = Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
        const dAN = Math.abs(A[i] - N[i]) + Math.abs(A[i + 1] - N[i + 1]) + Math.abs(A[i + 2] - N[i + 2]);
        const dBN = Math.abs(B[i] - N[i]) + Math.abs(B[i + 1] - N[i + 1]) + Math.abs(B[i + 2] - N[i + 2]);
        if (dAB > 30) changed++; if (dAN < 6 || dBN < 6) through++; }
      // save frame A as an image for eyeballing
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'), id = x.createImageData(w, h);
      for (let y = 0; y < h; y++) id.data.set(A.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); x.putImageData(id, 0, 0);
      return { water, through, changed, near: cam.near, png: cv.toDataURL('image/png') };
    }, [views[k], k]).catch(e => ({ err: e.message }));
    if (r.err) { console.log('ERR', r.err); continue; }
    fs.writeFileSync(path.join(OUT, `wf_${Q}_${k}.png`), Buffer.from(r.png.split(',')[1], 'base64'));
    const pct = r.water ? (100 * r.through / r.water) : 0, ch = r.water ? 100 * r.changed / r.water : 0; total += pct; worst = Math.max(worst, pct);
    console.log(`view ${k}: water px ${r.water}, lakebed showing through ${pct.toFixed(2)}%, changed by nudge ${ch.toFixed(2)}%, near ${r.near}`);
  }
  console.log(`RESULT quality=${Q} worst lakebed-through ${worst.toFixed(2)}%`);
  await b.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

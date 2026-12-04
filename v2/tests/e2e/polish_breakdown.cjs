// Where the triangles are: lists the heaviest visible meshes of a web build's scene (menu view, then the town view).
//   node tests/e2e/polish_breakdown.cjs <web build folder>
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(process.argv[2] || 'dist/web');
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.addInitScript(() => localStorage.setItem('msv2-settings', JSON.stringify({ quality: 'high', sound: 0, reduced: true })));
  await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 300000 });
  const list = () => p.evaluate(async () => { await new Promise(r => setTimeout(r, 15000)); const out = []; HSJ.world.scene.traverse(o => { if (!(o.isMesh || o.isPoints) || !o.visible) return; let v = o; while (v) { if (!v.visible) return; v = v.parent; }
    const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position?.count || 0) / 3, inst = g.isInstancedBufferGeometry ? g.instanceCount : o.isInstancedMesh ? o.count : 1, m = Array.isArray(o.material) ? o.material[0] : o.material;
    out.push({ key: (m.customProgramCacheKey ? m.customProgramCacheKey() : '') || o.name || m.type, tris: Math.round(n * (isFinite(inst) ? inst : 1)), shadow: !!o.castShadow }); });
    const by = {}; for (const e of out) { const k = e.key.slice(0, 60) + (e.shadow ? ' [shadow]' : ''); by[k] = by[k] || { tris: 0, meshes: 0 }; by[k].tris += e.tris; by[k].meshes++; }
    return { info: { calls: HSJ.world.renderer.info.render.calls, tris: HSJ.world.renderer.info.render.triangles }, top: Object.entries(by).sort((a, c) => c[1].tris - a[1].tris).slice(0, 22) }; });
  console.log('MENU', JSON.stringify(await list()));
  await p.evaluate(() => { HSJ.newGame({ mode: 'sandbox', guide: 'mate' }); }); await p.waitForTimeout(2500);
  await p.evaluate(() => { document.querySelector('#dlg').classList.remove('on'); HSJ.inDlg = false; document.querySelector('#scene [data-sclose]')?.click(); HSJ.camPreset('town'); });
  console.log('TOWN', JSON.stringify(await list()));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

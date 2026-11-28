// Procedural architectural-model buildings for player developments, with construction stages.
import * as THREE from 'three';
const M = {}; const mat = (k, o) => M[k] || (M[k] = new THREE.MeshStandardMaterial(o));
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); g.position.set(x, y + h / 2, z); g.castShadow = g.receiveShadow = true; return g; };
function gable(w, h, d, m, y, steep = 1) { const g = new THREE.BufferGeometry(); const hw = w / 2, hd = d / 2, r = h * steep;
  const v = [-hw, 0, -hd, hw, 0, -hd, 0, r, -hd, -hw, 0, hd, hw, 0, hd, 0, r, hd]; g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex([0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4, 0, 1, 4, 0, 4, 3]); g.computeVertexNormals();
  const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = true; return o; }
const PAL = {
  wall: [0xe9e3d6, 0xcbb59a, 0x8e6b4b, 0x6f5a48, 0xdedad2], roof: [0x2f3a40, 0x48525a, 0x5d4a3e, 0x3c4a3c], glass: 0x6f8fa6, timber: 0x9a6f46, stone: 0x8a857c,
};
function storeyH() { return 3.0; }
export function buildingMesh(p, T) {
  const g = new THREE.Group(); const seed = p.id * 7; const st = p.status, pr = p.progress ?? 1;
  const wallC = PAL.wall[seed % PAL.wall.length], roofC = PAL.roof[(seed >> 1) % PAL.roof.length];
  const fireRes = p.std === 'bal40' || p.std === 'bal29';
  const wm = mat('w' + wallC + fireRes, { color: fireRes ? 0x9da3a6 : wallC, roughness: .85 }), rm = mat('r' + roofC, { color: roofC, roughness: .5, metalness: .35 }), gm = mat('glass', { color: PAL.glass, roughness: .05, metalness: .8, emissive: 0x000000 }), tm = mat('timber', { color: PAL.timber, roughness: .8 }), sm = mat('stone', { color: PAL.stone, roughness: .95 });
  const slab = mat('slab', { color: 0xbab5ad, roughness: 1 }), frame = mat('frame', { color: 0xd8b98a, roughness: .9 }), wrap = mat('wrap', { color: 0xdfe5ea, roughness: .9 }), dirt = mat('dirt', { color: 0x7b6650, roughness: 1 }), char = mat('char', { color: 0x231f1c, roughness: 1 });
  const dims = { house: [16, 11, 1, 3.5], townhouse: [7, 12, 2, 3.2], chalet: [16, 13, 2, 7], worker: [34, 11, 2, 2.2], apartments: [30, 17, 3, 1.6], lodge: [28, 16, 3, 7.5], hotel: [52, 22, 3, 2.5], shops: [24, 16, 2, 1.4] }[p.type] || [14, 10, 1, 3];
  const [w, d, fl, roofH] = dims, hgt = fl * storeyH();
  // platform / retaining for sloping sites
  const sl = p.devSlope || 0; const plat = sl > 6 ? Math.min(6, (sl - 4) * 0.25) : 0.4;
  const base = box(w + 3, plat + 0.6, d + 3, p.mit && p.mit.retaining ? sm : dirt, 0, -0.6); g.add(base);
  const y0 = plat;
  if (st === 'construction') {
    if (pr < 0.16) { g.add(box(w, 0.35, d, slab, 0, y0)); g.add(box(4, 2.2, 2.2, mat('ute', { color: 0xf2f2f2 }), w / 2 + 5, y0)); }
    else if (pr < 0.55) { g.add(box(w, 0.35, d, slab, 0, y0)); const fh = hgt * Math.min(1, (pr - 0.16) / 0.3 + 0.3);
      for (let x = -w / 2; x <= w / 2 + 0.01; x += 1.8) { g.add(box(0.15, fh, 0.15, frame, x, y0 + .35, -d / 2)); g.add(box(0.15, fh, 0.15, frame, x, y0 + .35, d / 2)); }
      for (let z = -d / 2; z <= d / 2 + 0.01; z += 1.8) { g.add(box(0.15, fh, 0.15, frame, -w / 2, y0 + .35, z)); g.add(box(0.15, fh, 0.15, frame, w / 2, y0 + .35, z)); }
      g.add(box(w, 0.15, 0.15, frame, 0, y0 + .35 + fh, -d / 2)); g.add(box(w, 0.15, 0.15, frame, 0, y0 + .35 + fh, d / 2));
      const crane = mat('crane', { color: 0xf0b400, metalness: .4 }); if (fl >= 3) { g.add(box(1, hgt + 14, 1, crane, w / 2 + 4, y0)); g.add(box(26, 0.8, 0.8, crane, w / 2 - 6, y0 + hgt + 13)); } }
    else { g.add(box(w, hgt, d, wrap, 0, y0)); g.add(gable(w + .6, roofH, d + .6, mat('roofbare', { color: 0x9aa0a3, metalness: .5, roughness: .4 }), y0 + hgt)); g.add(box(0.1, hgt + 1, d + 2, mat('scaf', { color: 0x7d8a96, metalness: .6 }), w / 2 + 1.2, y0)); }
    return g;
  }
  if ((p.dmg || 0) > 0.6) { g.add(box(w * .9, 1.4, d * .9, char, 0, y0)); g.add(box(1.2, 4, 1.2, sm, -w / 3, y0)); return g; }
  // finished building by type
  if (p.type === 'townhouse') { for (let k = 0; k < 2; k++) { const x = (k - 0.5) * w; g.add(box(w - .3, hgt, d, wm, x, y0)); g.add(gable(w, roofH, d + .6, rm, y0 + hgt)); g.children[g.children.length - 1].position.x = x; g.add(box(w * .7, 2, .1, gm, x, y0 + 3.4, d / 2 + .05)); } }
  else if (p.type === 'chalet') { g.add(box(w, hgt * .55, d, sm, 0, y0)); g.add(box(w, hgt * .45, d, tm, 0, y0 + hgt * .55)); const rf = gable(w + 1.4, roofH, d + 1.2, rm, y0 + hgt); g.add(rf); g.add(box(w * .55, hgt * .8, .12, gm, 0, y0 + .8, d / 2 + .1)); g.add(box(w + 2, .3, 4, tm, 0, y0 + 3, d / 2 + 2)); }
  else if (p.type === 'apartments' || p.type === 'worker' || p.type === 'hotel') { g.add(box(w, hgt, d, wm, 0, y0)); for (let f = 0; f < fl; f++) { g.add(box(w * .9, 1.4, .1, gm, 0, y0 + f * 3 + 1.1, d / 2 + .06)); if (p.type !== 'worker') g.add(box(w * .92, .2, 1.6, tm, 0, y0 + f * 3 + .3, d / 2 + .8)); }
    const sk = new THREE.Mesh(new THREE.BoxGeometry(w + 1, .5, d + 1), rm); sk.position.set(0, y0 + hgt + .25, 0); sk.rotation.x = .06; sk.castShadow = true; g.add(sk); if (p.type === 'hotel') { g.add(box(w * .45, hgt * .66, d * 1.6, wm, -w * .3, y0, d * .3)); } }
  else if (p.type === 'lodge') { g.add(box(w, hgt * .7, d, tm, 0, y0)); g.add(gable(w + 1.5, roofH, d + 1.5, rm, y0 + hgt * .7, 1)); g.add(box(w * .8, 1.6, .1, gm, 0, y0 + 2.5, d / 2 + .06)); g.add(box(1.6, roofH + 3, 1.6, sm, w / 3, y0 + hgt * .7)); }
  else if (p.type === 'shops') { g.add(box(w, hgt, d, wm, 0, y0)); g.add(box(w * .9, 2.6, .1, gm, 0, y0 + .4, d / 2 + .06)); g.add(box(w, .2, 2.4, mat('awn', { color: 0x2f5d50 }), 0, y0 + 3.1, d / 2 + 1.2)); const sk = new THREE.Mesh(new THREE.BoxGeometry(w + .6, .4, d + .6), rm); sk.position.set(0, y0 + hgt + .2, 0); g.add(sk); }
  else { // detached house: L-plan with deck and chimney
    g.add(box(w, hgt + .4, d, wm, 0, y0)); g.add(gable(w + .8, roofH, d + .8, rm, y0 + hgt + .4)); g.add(box(w * .45, hgt + .4, d * .55, wm, w * .3, y0, d * .55)); const r2 = gable(w * .45 + .6, roofH * .8, d * .55 + .6, rm, y0 + hgt + .4); r2.position.x = w * .3; r2.position.z = d * .55; r2.rotation.y = Math.PI / 2; g.add(r2);
    g.add(box(w * .5, 1.6, .1, gm, -w * .15, y0 + 1, d / 2 + .06)); g.add(box(w * .6, .25, 3.5, tm, -w * .15, y0 + .2, d / 2 + 1.75)); g.add(box(1, roofH + 2, 1, sm, -w * .35, y0 + hgt)); }
  if ((p.dmg || 0) > 0.05) g.traverse(o => { if (o.isMesh && o.material !== char) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.55); } });
  if (p.mit && p.mit.tanks) g.add(box(2.4, 2.6, 2.4, mat('tank', { color: 0x5b6d63, metalness: .3 }), -w / 2 - 3, y0));
  return g;
}

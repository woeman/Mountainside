// Procedural architectural-model buildings for the player's developments.
// Eight types, each with seeded variants (materials, roof form, decks, orientation details),
// landscaping (driveway, fence, garden, parked car), visible mitigation, damage and repair,
// and seven construction stages: surveyed lot, earthworks, slab, frame, roof, lock-up and
// fit-out, then occupied. Each building is merged into one mesh per material, so a town of
// a few hundred buildings stays at a few draw calls each.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const M = {}; const mat = (k, o) => M[k] || (M[k] = new THREE.MeshStandardMaterial(o));
// lit windows: one shared material whose glow follows the time of day (see setNight)
const WIN = mat('win', { color: 0x46606f, roughness: 0.08, metalness: 0.6, emissive: 0xffc47a, emissiveIntensity: 0 });
export function setNight(n) { WIN.emissiveIntensity = n * 2.4; }
const G = {}; const unitBox = () => G.box || (G.box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
const unitCyl = () => G.cyl || (G.cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10).translate(0, 0.5, 0));
const unitBall = () => G.ball || (G.ball = new THREE.IcosahedronGeometry(0.5, 1));
const unitCone = () => G.cone || (G.cone = new THREE.ConeGeometry(0.5, 1, 7).translate(0, 0.5, 0));
function gableGeo(w, h, d) { const g = new THREE.BufferGeometry(); const hw = w / 2, hd = d / 2;
  const v = [-hw, 0, -hd, hw, 0, -hd, 0, h, -hd, -hw, 0, hd, hw, 0, hd, 0, h, hd]; g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex([0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4, 0, 1, 4, 0, 4, 3]);
  return g.toNonIndexed(); }
function skillionGeo(w, h, d) { const g = new THREE.BoxGeometry(w, 0.4, d); g.rotateX(Math.atan2(h, d)); g.translate(0, h / 2 + 0.2, 0); return g; }
// a little builder that collects transformed geometry per material
class Kit {
  constructor() { this.parts = new Map(); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.s = new THREE.Vector3(); this.p = new THREE.Vector3(); }
  add(geo, material, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0) { this.e.set(rx, ry, 0); this.q.setFromEuler(this.e); this.p.set(x, y, z); this.s.set(sx, sy, sz); this.m.compose(this.p, this.q, this.s);
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(this.m); g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals();
    let l = this.parts.get(material); if (!l) this.parts.set(material, l = []); l.push(g); }
  box(m, w, h, d, x = 0, y = 0, z = 0, ry = 0) { this.add(unitBox(), m, x, y, z, w, h, d, ry); }
  cyl(m, r, h, x, y, z) { this.add(unitCyl(), m, x, y, z, r * 2, h, r * 2); }
  ball(m, r, x, y, z, sy = 1) { this.add(unitBall(), m, x, y, z, r * 2, r * 2 * sy, r * 2); }
  cone(m, r, h, x, y, z) { this.add(unitCone(), m, x, y, z, r * 2, h, r * 2); }
  gable(m, w, h, d, x, y, z, ry = 0) { const g = gableGeo(w, h, d); this.add(g, m, x, y, z, 1, 1, 1, ry); }
  bake(shadow = true) { const grp = new THREE.Group(); for (const [m, list] of this.parts) { const geo = mergeGeometries(list, false); for (const g of list) g.dispose(); geo.computeBoundingSphere(); const mesh = new THREE.Mesh(geo, m); mesh.castShadow = shadow && m !== M.ground; mesh.receiveShadow = true; grp.add(mesh); } return grp; }
}
const PAL = { wall: [0xe9e3d6, 0xd9cdb8, 0x8e6b4b, 0x6f5a48, 0xdedad2, 0xb7b1a4], roof: [0x2f3a40, 0x48525a, 0x5d4a3e, 0x3c4a3c, 0x6a6e70], trim: [0x2b2b2b, 0xf2efe8, 0x4a3a2c] };
const DIMS = { house: [16, 11, 1, 3.6], townhouse: [7, 12, 2, 3.2], chalet: [16, 13, 2, 7], worker: [34, 11, 2, 2.2], apartments: [30, 17, 3, 1.6], lodge: [28, 16, 3, 7.5], hotel: [52, 22, 3, 2.5], shops: [24, 16, 2, 1.4] };
const STOREY = 3.0;
export const STAGES = ['Surveyed lot', 'Earthworks', 'Slab poured', 'Frame going up', 'Roof on', 'Lock-up and fit-out', 'Finished'];
export function stageOf(p) { if (p.status !== 'construction') return 6; const pr = p.progress ?? 0; if (pr <= 0) return 0; return 1 + Math.min(4, Math.floor(pr * 5)); }

export function buildingMesh(p) {
  const K = new Kit(), seed = (p.id * 2654435761) >>> 0, rnd = k => ((seed >>> (k * 3)) & 1023) / 1023;
  const [w, d, fl, roofH0] = DIMS[p.type] || [14, 10, 1, 3], hgt = fl * STOREY, roofH = roofH0 * (0.8 + rnd(1) * 0.45);
  const fireRes = p.std === 'bal40' || p.std === 'bal29', mit = p.mit || {};
  const wallC = fireRes ? 0x9da3a6 : PAL.wall[seed % PAL.wall.length], roofC = mit.hailroof ? 0x7d878d : PAL.roof[(seed >>> 4) % PAL.roof.length], trimC = PAL.trim[(seed >>> 8) % 3];
  const wm = mat('w' + wallC, { color: wallC, roughness: .85 }), rm = mat('r' + roofC, { color: roofC, roughness: .45, metalness: mit.hailroof ? .65 : .35 }), trim = mat('t' + trimC, { color: trimC, roughness: .7 });
  const tm = mat('timber', { color: 0x9a6f46, roughness: .8 }), sm = mat('stone', { color: 0x8a857c, roughness: .95 }), glass = mat('glass', { color: 0x6f8fa6, roughness: .05, metalness: .8 });
  const ground = M.ground || mat('ground', { color: 0x8c7a5e, roughness: 1 }), conc = mat('conc', { color: 0xb9b4aa, roughness: 1 }), gravel = mat('gravel', { color: 0xb3a88f, roughness: 1 });
  const frame = mat('frame', { color: 0xd8b98a, roughness: .9 }), wrap = mat('wrap', { color: 0xdfe5ea, roughness: .9 }), dirt = mat('dirt', { color: 0x7b6650, roughness: 1 }), char = mat('char', { color: 0x231f1c, roughness: 1 });
  const steel = mat('steel', { color: 0x7d8a96, metalness: .6, roughness: .4 }), crane = mat('crane', { color: 0xf0b400, metalness: .4, roughness: .5 }), hivis = mat('hivis', { color: 0xf07a1a, roughness: .7 }), white = mat('white', { color: 0xf2f2f2, roughness: .5 });
  const leaf = mat('leaf', { color: 0x4f6b3f, roughness: 1 }), leaf2 = mat('leaf2', { color: 0x6d7f4a, roughness: 1 }), fence = mat('fence', { color: 0x6b5a48, roughness: .9 }), carC = [0x2f4f6f, 0xb8b8b8, 0x7a2a22, 0xe8e4dc][seed % 4], car = mat('car' + carC, { color: carC, metalness: .5, roughness: .4 });
  // platform: cut-and-fill pad on sloping ground, with retaining walls if mitigated or steep
  const sl = p.devSlope || 0, plat = sl > 6 ? Math.min(6, (sl - 4) * 0.25) : 0.4, y0 = plat;
  const stage = stageOf(p), dmg = p.dmg || 0;
  K.box(stage <= 1 ? dirt : ground, w + 4, plat + 0.6, d + 4, 0, -0.6, 0);
  if (sl > 6 || mit.retaining) { K.box(sm, w + 4.4, plat + 1.2, 0.5, 0, -0.6, -(d + 4) / 2); K.box(sm, 0.5, plat + 1.2, d + 4.4, -(w + 4) / 2, -0.6, 0); }
  if (mit.apz && stage === 6) K.box(gravel, w + 14, 0.08, d + 14, 0, y0 - 0.05, 0); // cleared defensible space
  if (mit.drainage) K.box(gravel, w + 4, 0.12, 0.9, 0, y0 - 0.02, d / 2 + 3.2);
  // --------------------------------------------------- construction stages
  if (stage < 6) {
    if (stage === 0) { for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { K.box(white, 0.12, 1.1, 0.12, x * w / 2, y0, z * d / 2); K.box(hivis, 0.14, 0.16, 0.14, x * w / 2, y0 + 1.1, z * d / 2); }
      K.box(white, 2.4, 1.4, 0.1, 0, y0 + 1, d / 2 + 4); K.box(steel, 0.1, 2.4, 0.1, -1, y0, d / 2 + 4); K.box(steel, 0.1, 2.4, 0.1, 1, y0, d / 2 + 4); return K.bake(); }
    if (stage === 1) { K.box(dirt, w + 2, 0.4, d + 2, 0, y0 - 0.6, 0); K.ball(dirt, 3, w / 2 + 5, y0, -d / 3, 0.5); // excavated pad and spoil heap
      K.box(crane, 2.4, 1.4, 4.4, -w / 2 - 4, y0, d / 4); K.box(crane, 1.8, 1.4, 1.8, -w / 2 - 4, y0 + 1.4, d / 4 - 0.6); K.box(steel, 0.4, 0.4, 4.5, -w / 2 - 4, y0 + 2.4, d / 4 + 2.6, 0); return K.bake(); }
    K.box(conc, w, 0.35, d, 0, y0, 0);
    if (stage === 2) { for (let x = -w / 2; x <= w / 2; x += w / 3) K.box(frame, 0.3, 0.3, d, x, y0 + .35, 0); K.box(white, 4, 2.2, 2.2, w / 2 + 5, y0, 0); return K.bake(); }
    const fh = stage === 3 ? hgt * 0.65 : hgt;
    for (let x = -w / 2; x <= w / 2 + 0.01; x += 1.8) { K.box(frame, 0.15, fh, 0.15, x, y0 + .35, -d / 2); K.box(frame, 0.15, fh, 0.15, x, y0 + .35, d / 2); }
    for (let z = -d / 2; z <= d / 2 + 0.01; z += 1.8) { K.box(frame, 0.15, fh, 0.15, -w / 2, y0 + .35, z); K.box(frame, 0.15, fh, 0.15, w / 2, y0 + .35, z); }
    for (let f = 1; f <= fl; f++) if (f * STOREY <= fh + 0.1) K.box(frame, w, 0.2, d, 0, y0 + .35 + f * STOREY - 0.2, 0);
    if (fl >= 2) { K.box(crane, 1, hgt + 14, 1, w / 2 + 4, y0, 0); K.box(crane, 28, 0.8, 0.8, w / 2 - 6, y0 + hgt + 13, 0); K.box(steel, 3, 2, 1, w / 2 + 12, y0 + hgt + 11.5, 0); }
    if (stage >= 4) { K.gable(mat('roofbare', { color: 0x9aa0a3, metalness: .5, roughness: .4 }), w + .6, roofH, d + .6, 0, y0 + .35 + hgt, 0); }
    if (stage === 5) { K.box(wrap, w - 0.2, hgt, d - 0.2, 0, y0 + .35, 0); K.box(steel, 0.12, hgt + 1, d + 2, w / 2 + 1.2, y0, 0); K.box(steel, w + 2, hgt + 1, 0.12, 0, y0, d / 2 + 1.2); K.box(steel, w + 2.4, 0.1, 1.2, 0, y0 + hgt * 0.5, d / 2 + 1.2); }
    K.box(white, 4, 2.2, 2.2, w / 2 + 5, y0, d / 3); K.box(mat('skip', { color: 0xc2541c, roughness: .8 }), 4.5, 1.6, 2.2, -w / 2 - 4, y0, -d / 3); // ute and skip bin
    return K.bake();
  }
  // ------------------------------------------------------------- ruins
  if (dmg > 0.6) { K.box(char, w * .9, 1.4, d * .9, 0, y0, 0); K.box(sm, 1.2, 4, 1.2, -w / 3, y0, 0); K.box(char, 0.3, 3, 0.3, w / 4, y0, d / 4); if (p.repairing) { K.box(conc, w, .35, d, 0, y0, 0); K.box(white, 4, 2.2, 2.2, w / 2 + 5, y0, 0); } return K.bake(); }
  // ---------------------------------------------------------- finished
  const roofV = (seed >>> 12) % 3; // 0 gable, 1 hip-ish (two gables crossed), 2 skillion (where it suits)
  if (p.type === 'townhouse') { const n = 2 + (seed % 2); for (let k = 0; k < n; k++) { const x = (k - (n - 1) / 2) * w; K.box(k % 2 ? wm : mat('w2' + wallC, { color: new THREE.Color(wallC).multiplyScalar(0.9).getHex(), roughness: .85 }), w - .3, hgt, d, x, y0, 0); K.gable(rm, w, roofH, d + .6, x, y0 + hgt, 0);
      K.box(WIN, w * .6, 1.5, .1, x, y0 + 3.6, d / 2 + .05); K.box(WIN, w * .3, 2.1, .1, x - w * .2, y0 + .2, d / 2 + .05); K.box(trim, w * .7, .15, 1.2, x, y0 + 2.9, d / 2 + .6); } }
  else if (p.type === 'chalet') { const lo = hgt * .5; K.box(sm, w, lo, d, 0, y0, 0); K.box(tm, w, hgt - lo, d, 0, y0 + lo, 0); K.gable(rm, w + 1.6, roofH, d + 1.4, 0, y0 + hgt, 0);
    K.box(WIN, w * .55, hgt * .8, .12, 0, y0 + .6, d / 2 + .1); K.gable(WIN, w * .5, roofH * .8, .12, 0, y0 + hgt, d / 2 + .7); K.box(tm, w + 3, .3, 4.5, 0, y0 + lo, d / 2 + 2.2); for (const x of [-w / 2 - 1, w / 2 + 1]) K.box(tm, .3, lo, .3, x, y0, d / 2 + 4.2);
    K.box(sm, 1.4, roofH + hgt * .4, 1.4, -w / 2 + 1, y0 + hgt * .6, -d / 4); }
  else if (p.type === 'apartments' || p.type === 'worker' || p.type === 'hotel') {
    const wing = p.type === 'hotel' ? 1 : 0; K.box(wm, w, hgt, d, 0, y0, 0);
    for (let f = 0; f < fl; f++) { const fy = y0 + f * STOREY; for (let x = -w / 2 + 2; x < w / 2 - 1; x += p.type === 'worker' ? 3 : 4) { K.box(WIN, p.type === 'worker' ? 1.3 : 2.4, 1.5, .1, x + 1, fy + 1.1, d / 2 + .06); K.box(WIN, p.type === 'worker' ? 1.3 : 2.4, 1.5, .1, x + 1, fy + 1.1, -d / 2 - .06); }
      if (p.type !== 'worker') K.box(tm, w * .92, .22, 1.8, 0, fy + .3 + (f ? 0 : 0), d / 2 + .9); if (p.type === 'apartments' && f) for (let x = -w / 2 + 2; x < w / 2; x += 4) K.box(steel, .06, 1, 1.8, x, fy + .5, d / 2 + .9); }
    if (roofV === 2 || p.type === 'worker') K.add(skillionGeo(w + 1, 1.2, d + 1), rm, 0, y0 + hgt, 0); else { K.box(rm, w + 1, .5, d + 1, 0, y0 + hgt, 0); K.box(steel, 4, 1.4, 3, w / 4, y0 + hgt + .5, 0); }
    if (wing) { K.box(wm, w * .45, hgt * .66, d * 1.2, -w * .3, y0, d * .9); K.box(rm, w * .45 + .6, .4, d * 1.2 + .6, -w * .3, y0 + hgt * .66, d * .9); K.box(WIN, w * .4, 1.6, .1, -w * .3, y0 + 1, d * 1.5 + .05); K.box(mat('pool', { color: 0x3f8fb0, roughness: .1, metalness: .3 }), 8, .2, 4, w * .2, y0, d / 2 + 6); }
    if (p.type === 'worker') { for (let i = 0; i < 6; i++) K.box(steel, .1, 1, 1.6, -w / 2 + 3 + i * .7, y0, d / 2 + 2); K.box(mat('solar', { color: 0x1d2a3a, metalness: .7, roughness: .3 }), w * .7, .1, d * .5, 0, y0 + hgt + .9, -d * .1); } }
  else if (p.type === 'lodge') { K.box(sm, w, STOREY, d, 0, y0, 0); K.box(tm, w, hgt * .7 - STOREY, d, 0, y0 + STOREY, 0); K.gable(rm, w + 1.6, roofH, d + 1.6, 0, y0 + hgt * .7, 0);
    for (let f = 0; f < 2; f++) for (let x = -w / 2 + 2; x < w / 2 - 1; x += 3.5) K.box(WIN, 1.6, 1.5, .1, x + .8, y0 + 1 + f * STOREY, d / 2 + .06);
    K.box(sm, 1.8, roofH + 3, 1.8, w / 3, y0 + hgt * .7, 0); K.box(tm, 8, .3, 4, -w / 4, y0 + STOREY, d / 2 + 2); K.gable(rm, 5, 2, 4, -w / 4, y0 + STOREY * 2, d / 2 + 2, Math.PI / 2); }
  else if (p.type === 'shops') { K.box(wm, w, hgt, d, 0, y0, 0); K.box(WIN, w * .9, 2.6, .1, 0, y0 + .4, d / 2 + .06); for (let x = -w / 2 + 2; x < w / 2; x += 4) K.box(WIN, 2, 1.4, .1, x + 1, y0 + STOREY + 1, d / 2 + .06);
    K.box(mat('awn' + (seed % 3), { color: [0x2f5d50, 0x7a3b2a, 0x2c3e5a][seed % 3], roughness: .8 }), w, .2, 2.4, 0, y0 + 3.1, d / 2 + 1.2); K.box(rm, w + .6, .4, d + .6, 0, y0 + hgt, 0); K.box(trim, w + .6, .8, .2, 0, y0 + hgt - .4, d / 2 + .35);
    for (let i = 0; i < 3; i++) K.box(tm, 1.6, .5, .8, -w / 3 + i * 3, y0, d / 2 + 3); }
  else { // detached house: L-plan, deck, chimney; three roof forms
    K.box(wm, w, hgt + .4, d, 0, y0, 0); K.box(wm, w * .45, hgt + .4, d * .55, w * .3, y0, d * .55);
    if (roofV === 2) { K.add(skillionGeo(w + .8, roofH * .6, d + .8), rm, 0, y0 + hgt + .4, 0); K.add(skillionGeo(w * .45 + .6, roofH * .5, d * .55 + .6), rm, w * .3, y0 + hgt + .4, d * .55); }
    else { K.gable(rm, w + .8, roofH, d + .8, 0, y0 + hgt + .4, 0); K.gable(rm, d * .55 + .6, roofH * .8, w * .45 + .6, w * .3, y0 + hgt + .4, d * .55, Math.PI / 2); if (roofV === 1) K.gable(rm, d + .8, roofH * .9, w * .5, -w * .25, y0 + hgt + .4, 0, Math.PI / 2); }
    K.box(WIN, w * .5, 1.7, .1, -w * .15, y0 + .9, d / 2 + .06); K.box(WIN, 1.6, 1.4, .1, w * .3, y0 + 1, d * .825 + .06); K.box(trim, 1.1, 2.2, .12, w * .1, y0 + .4, d / 2 + .07);
    K.box(tm, w * .6, .25, 3.5, -w * .15, y0 + .2, d / 2 + 1.75); for (const x of [-w * .45, w * .15]) K.box(tm, .18, 1, .18, x, y0 + .45, d / 2 + 3.4);
    K.box(sm, 1, roofH + 2, 1, -w * .35, y0 + hgt, -d / 6); if (seed % 3 === 0) K.add(skillionGeo(5, .5, 5), steel, -w / 2 - 3.2, y0 + 2.6, 0); /* carport */ }
  // landscaping for everything finished: driveway, fence line, garden, a parked car
  const front = d / 2 + 2, big = w > 25;
  K.box(conc, big ? 6 : 3.2, .06, 9, big ? 0 : w / 2 - 2, y0 - .02, front + 4.5);
  if (!big) { for (let x = -w / 2 - 1; x <= w / 2 + 1; x += 2.4) K.box(fence, .12, 1, .12, x, y0, front + 8.6); K.box(fence, w + 2, .1, .06, 0, y0 + .8, front + 8.6); K.box(trim, .3, 1, .3, w / 2 - 4, y0, front + 8.4); }
  else { K.box(mat('asph', { color: 0x3b3d3e, roughness: .95 }), w * .7, .06, 8, -w * .1, y0 - .02, front + 8); for (let i = 0; i < Math.min(8, Math.floor(w / 5)); i++) { const cc = mat('car' + [0x2f4f6f, 0xb8b8b8, 0x7a2a22, 0xe8e4dc][(seed + i) % 4], { color: [0x2f4f6f, 0xb8b8b8, 0x7a2a22, 0xe8e4dc][(seed + i) % 4], metalness: .5, roughness: .4 }); if ((seed >> i) & 1) { K.box(cc, 1.8, 1.2, 4.2, -w * .4 + i * 2.9, y0, front + 8); K.box(glass, 1.6, .5, 2.2, -w * .4 + i * 2.9, y0 + 1.1, front + 7.8); } } }
  if (!big || p.type === 'lodge') { K.box(car, 1.8, 1.2, 4.2, big ? 0 : w / 2 - 2, y0, front + 4); K.box(glass, 1.6, .5, 2.2, big ? 0 : w / 2 - 2, y0 + 1.1, front + 3.8); }
  const gardenN = mit.apz ? 2 : 5; for (let i = 0; i < gardenN; i++) { const a = rnd(i + 2) * 6.28, r = (w / 2 + 3) * (0.8 + rnd(i + 5) * 0.3); K.ball(i % 2 ? leaf : leaf2, 1 + rnd(i) * .9, Math.cos(a) * r, y0 + .6, Math.sin(a) * r * (d / w) - 2, 0.8); }
  if (!mit.apz && seed % 2) K.cone(leaf, 2.2, 9, -w / 2 - 4, y0, -d / 2 - 2); // a garden tree close to the house (removed with defensible space)
  if (mit.tanks) { K.cyl(mat('tank', { color: 0x5b6d63, metalness: .3, roughness: .6 }), 1.3, 2.6, -w / 2 - 3, y0, -d / 4); K.cyl(mat('tank', { color: 0x5b6d63 }), 1.3, 2.6, -w / 2 - 3, y0, -d / 4 + 3); }
  if (mit.elevated) for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.box(conc, .5, .8, .5, x * (w / 2 - .4), y0 - .4, z * (d / 2 - .4));
  if (p.repairing || (dmg > 0.05 && dmg <= 0.6)) { K.box(steel, .12, hgt + 1, d + 2, w / 2 + 1.2, y0, 0); K.box(steel, .12, hgt + 1, d + 2, -w / 2 - 1.2, y0, 0); K.box(mat('tarp', { color: 0x2f5f9a, roughness: .7 }), w * .5, .1, d * .5, w * .1, y0 + hgt + roofH * .55, 0); }
  const grp = K.bake();
  if (dmg > 0.05) grp.traverse(o => { if (o.isMesh && o.material !== char && o.material !== WIN) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.55); } });
  if (dmg > 0.05) grp.traverse(o => { if (o.isMesh && o.material === WIN) o.material = glass; }); // nobody home
  return grp;
}
// small preview of a building type for the property catalogue (rendered once, cached as an image)
export function previewMesh(type, variant = 0) { return buildingMesh({ id: 11 + variant * 13, type, status: 'complete', progress: 1, devSlope: 3, mit: {}, std: 'std', dmg: 0 }); }

// Building sites for the title screen: work under way on three lots around the lake, seen in the distance from
// the camera gliding over the water. East Jindabyne Point gets a four-storey apartment block going up in concrete
// (columns, slabs, formwork on the top floor, scaffolding and a tower crane slewing loads up to it); the
// Mountainside estate a row of houses at every stage from a cleared pad to a slab, wall frames, roof trusses and
// a wrapped, roofed shell, with a truck-mounted crane lifting trusses and an excavator digging; Tyrolean Ridge two
// chalets in timber frame with a second, smaller tower crane. Delivery trucks run between the sites and the
// road. Crane warning lights blink at dusk. Only shown on the title screen, so it never confuses the game's own
// sites. Display only.
import * as THREE from 'three';
import * as T from '../geo/terrain.js';
import { estatePlan } from '../geo/estate.js';
import { makeRng, clamp } from '../core/util.js';
import { terrainY } from './estate.js';
import { ArchGeo, lin, shade } from './archgeo.js';
import { surfaceMaterial, roofMaterial, plainMaterial, SURF, ROOF } from './materials.js';
import { hasMeshy, meshyGeometry, meshyTexture } from './meshy.js';

const { CELL } = T;
const YELLOW = 0xe0a81c, TIMBER = 0xc9a878, CONC = 0x9c9a94, STEEL = 0x6f7478;

// many thin members (studs, lattice, scaffold tubes) as one instanced unit box each: from a to b, w thick
class Beams {
  constructor() { this.list = []; }
  add(a, b, w, hex, d = w) { this.list.push([a.clone(), b.clone(), w, d, hex]); }
  mesh(mat) {
    const g = new THREE.BoxGeometry(1, 1, 1), im = new THREE.InstancedMesh(g, mat, Math.max(1, this.list.length)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3(), C = new THREE.Color();
    this.list.forEach(([a, b, w, d, hex], i) => { D.subVectors(b, a); const L = D.length() || 1e-3; Q.setFromUnitVectors(Y, D.divideScalar(L)); V.addVectors(a, b).multiplyScalar(0.5); S.set(w, L, d); M.compose(V, Q, S); im.setMatrixAt(i, M); im.setColorAt(i, C.setHex(hex)); });
    im.count = this.list.length; im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); return im;
  }
}
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// a tower crane: lattice mast, slewing jib with trolley, hook and load, counter-jib with counterweights
function towerCrane(mast = 40, jib = 42, scale = 1) {
  const fixed = new Beams(), slew = new Beams(), w = 1.7 * scale, cw = 0.2 * scale, seg = 2.6;
  for (let y = 0; y < mast; y += seg) { const y1 = Math.min(mast, y + seg);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) fixed.add(v3(x * w / 2, y, z * w / 2), v3(x * w / 2, y1, z * w / 2), cw, YELLOW);
    for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) { fixed.add(v3(a[0] * w / 2, y1, a[1] * w / 2), v3(b[0] * w / 2, y1, b[1] * w / 2), cw * 0.6, YELLOW); fixed.add(v3(a[0] * w / 2, y, a[1] * w / 2), v3(b[0] * w / 2, y1, b[1] * w / 2), cw * 0.5, YELLOW); } }
  // slewing part, origin at the top of the mast
  const jw = 1.3 * scale, jh = 1.6 * scale;
  for (let x = -14 * scale; x < jib; x += seg) { const x1 = Math.min(jib, x + seg), t0 = Math.max(0, x / jib), t1 = Math.max(0, x1 / jib), h0 = x < 0 ? 0.3 : jh * (1 - 0.6 * t0), h1 = x < 0 ? 0.3 : jh * (1 - 0.6 * t1);
    for (const s of [-1, 1]) slew.add(v3(x, 0, s * jw / 2), v3(x1, 0, s * jw / 2), cw, YELLOW);
    if (x >= 0) { slew.add(v3(x, h0, 0), v3(x1, h1, 0), cw, YELLOW); for (const s of [-1, 1]) slew.add(v3(x, 0, s * jw / 2), v3(x1, h1, 0), cw * 0.5, YELLOW); }
    slew.add(v3(x1, 0, -jw / 2), v3(x1, 0, jw / 2), cw * 0.5, YELLOW); }
  // counter-jib walkway and counterweights, the cat head and its ties, the operator's cab
  const box = (x0, x1, y0, y1, z0, z1, hex) => { for (let k = 0; k < 1; k++) slew.add(v3((x0 + x1) / 2, y0, (z0 + z1) / 2), v3((x0 + x1) / 2, y1, (z0 + z1) / 2), x1 - x0, hex, z1 - z0); };
  box(-14 * scale, -10 * scale, -3.2 * scale, 0, -1.1 * scale, 1.1 * scale, CONC); box(-14 * scale, 0, -0.08, 0.08, -0.9 * scale, 0.9 * scale, 0x8a8f90);
  for (const s of [-1, 1]) slew.add(v3(0, 0, s * 0.8 * scale), v3(0, 7 * scale, 0), cw * 1.2, YELLOW);
  slew.add(v3(0, 7 * scale, 0), v3(jib * 0.72, jh * 0.6, 0), 0.05, 0x404040); slew.add(v3(0, 7 * scale, 0), v3(-13 * scale, 0.2, 0), 0.05, 0x404040);
  box(1.2 * scale, 3.4 * scale, -2.6 * scale, -0.1, 0.9 * scale, 2.8 * scale, 0xe8e4da);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: false, roughness: 0.55, metalness: 0.3 });
  const g = new THREE.Group(), head = new THREE.Group(); g.add(fixed.mesh(mat)); head.position.y = mast; head.add(slew.mesh(mat)); g.add(head);
  // trolley, hook block and its load on a cable
  const trolley = new THREE.Mesh(new THREE.BoxGeometry(1.4 * scale, 0.6, 1.4 * scale), new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.6 })); head.add(trolley);
  const cableG = new THREE.BufferGeometry(); cableG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); const cable = new THREE.LineSegments(cableG, new THREE.LineBasicMaterial({ color: 0x2c2c2c })); head.add(cable);
  const hook = new THREE.Group(); hook.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.4), new THREE.MeshStandardMaterial({ color: 0xd0a020 })));
  const load = new THREE.Mesh(new THREE.BoxGeometry(5 * scale, 0.9, 1.4), new THREE.MeshStandardMaterial({ color: TIMBER, roughness: 0.9 })); load.position.y = -3.2; hook.add(load);
  for (const s of [-1, 1]) { const lg = new THREE.BufferGeometry().setFromPoints([v3(0, 0, 0), v3(s * 2.2 * scale, -2.8, 0)]); hook.add(new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0x333333 }))); }
  head.add(hook); g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // warning lights at the jib tip and the top of the cat head
  const lampM = new THREE.MeshBasicMaterial({ color: 0xff2a10, transparent: true, opacity: 0, depthWrite: false, fog: false }), lamps = [];
  for (const p of [v3(jib, jh * 0.4 + 0.3, 0), v3(0, 7 * scale + 0.4, 0), v3(-14 * scale, 0.4, 0)]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.45 * scale + 0.25, 8, 6), lampM); l.position.copy(p); head.add(l); lamps.push(l); }
  return { g, head, trolley, cable, hook, load, lampM, mast, jib, t: Math.random() * 40 };
}
// animate a crane: slew between the pick-up and the drop, run the trolley in and out, lift and lower
function craneFrame(c, dt, night, time) {
  c.t += dt; const T0 = 44, k = (c.t % T0) / T0, ease = x => x * x * (3 - 2 * x);
  // 0-.15 lower at pick-up; .15-.3 lift; .3-.55 slew and trolley out; .55-.7 lower at drop; .7-.8 lift empty; .8-1 slew back
  const a0 = c.a0 ?? 0.3, a1 = c.a1 ?? 2.1, r0 = c.r0 ?? 14, r1 = c.r1 ?? 30, hi = 6, lo0 = c.lo0 ?? c.mast - 2, lo1 = c.lo1 ?? c.mast - 14;
  let ang, rad, drop, carry = k > 0.15 && k < 0.7;
  if (k < 0.15) { ang = a0; rad = r0; drop = lo0 * ease(k / 0.15) + hi * (1 - ease(k / 0.15)); }
  else if (k < 0.3) { ang = a0; rad = r0; drop = lo0 + (hi - lo0) * ease((k - 0.15) / 0.15); }
  else if (k < 0.55) { const e = ease((k - 0.3) / 0.25); ang = a0 + (a1 - a0) * e; rad = r0 + (r1 - r0) * e; drop = hi; }
  else if (k < 0.7) { ang = a1; rad = r1; drop = hi + (lo1 - hi) * ease((k - 0.55) / 0.15); }
  else if (k < 0.8) { ang = a1; rad = r1; drop = lo1 + (hi - lo1) * ease((k - 0.7) / 0.1); }
  else { const e = ease((k - 0.8) / 0.2); ang = a1 + (a0 - a1) * e; rad = r1 + (r0 - r1) * e; drop = hi; }
  c.head.rotation.y = ang; c.trolley.position.set(rad, -0.35, 0); c.hook.position.set(rad, -drop, 0); c.hook.rotation.z = Math.sin(time * 0.9) * 0.012; c.load.visible = carry;
  const p = c.cable.geometry.attributes.position; p.setXYZ(0, rad - 0.2, -0.6, 0); p.setXYZ(1, rad - 0.2, -drop + 0.4, 0); p.setXYZ(2, rad + 0.2, -0.6, 0); p.setXYZ(3, rad + 0.2, -drop + 0.4, 0); p.needsUpdate = true;
  c.lampM.opacity = night > 0.15 ? (Math.sin(time * 3.2) > 0.2 ? 1 : 0.15) * clamp(night * 1.6, 0, 1) : 0;
}

// a house in timber frame: slab, studded walls with window and door openings, plates, roof trusses
function houseFrame(B, x0, z0, w, d, y, stage, rot, rr) {
  const c = Math.cos(rot), s = Math.sin(rot), P = (x, yy, z) => v3(x0 + x * c - z * s, y + yy, z0 + x * s + z * c);
  if (stage < 1) return;
  const H = 2.7, sp = 0.6;
  const wall = (ax, az, bx, bz, openings) => { const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / sp);
    B.add(P(ax, 0.32, az), P(bx, 0.32, bz), 0.09, TIMBER, 0.045); B.add(P(ax, H, az), P(bx, H, bz), 0.09, TIMBER, 0.09);
    for (let k = 0; k <= n; k++) { const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, along = t * L; if (openings.some(([o0, o1]) => along > o0 && along < o1)) { B.add(P(x, 0.32, z), P(x, 0.9, z), 0.045, TIMBER, 0.09); continue; } B.add(P(x, 0.32, z), P(x, H, z), 0.045, TIMBER, 0.09); }
    for (const [o0, o1] of openings) { const tA = o0 / L, tB = o1 / L; B.add(P(ax + (bx - ax) * tA, 2.1, az + (bz - az) * tA), P(ax + (bx - ax) * tB, 2.1, az + (bz - az) * tB), 0.09, TIMBER, 0.2); } };
  if (stage >= 2) { wall(-w / 2, -d / 2, w / 2, -d / 2, [[2, 4], [6.5, 8.5], [w - 4, w - 2]]); wall(w / 2, -d / 2, w / 2, d / 2, [[3, 5]]); wall(w / 2, d / 2, -w / 2, d / 2, [[2, 3.2], [5, 9], [w - 4, w - 2.5]]); wall(-w / 2, d / 2, -w / 2, -d / 2, [[d / 2 - 1, d / 2 + 1]]);
    wall(-w / 2 + w * 0.42, -d / 2, -w / 2 + w * 0.42, d / 2, [[d / 2 - 0.5, d / 2 + 0.5]]); }
  if (stage >= 3) { const pitch = 0.42, hr = d / 2 * Math.tan(pitch); for (let x = -w / 2; x <= w / 2 + 1e-3; x += 0.9) { const o = 0.45; B.add(P(x, H, -d / 2 - o), P(x, H + hr, 0), 0.045, TIMBER, 0.14); B.add(P(x, H, d / 2 + o), P(x, H + hr, 0), 0.045, TIMBER, 0.14); B.add(P(x, H, -d / 2), P(x, H, d / 2), 0.045, TIMBER, 0.12);
      B.add(P(x, H, -d / 4), P(x, H + hr / 2, -d / 4), 0.04, TIMBER, 0.09); B.add(P(x, H, d / 4), P(x, H + hr / 2, d / 4), 0.04, TIMBER, 0.09); B.add(P(x, H, 0), P(x, H + hr, 0), 0.04, TIMBER, 0.09); }
    B.add(P(-w / 2, H + hr, 0), P(w / 2, H + hr, 0), 0.05, TIMBER, 0.2); }
  void rr;
}

export function buildConstruction(world) {
  const g = new THREE.Group(); g.name = 'construction'; g.visible = false; world.scene.add(g);
  const hY = (gx, gy) => terrainY(world, gx, gy), r = makeRng(4242).next, cranes = [], trucks = [], diggers = [];
  const mats = [surfaceMaterial(), roofMaterial(), plainMaterial()], beamMat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.05 });
  const dirtMat = new THREE.MeshStandardMaterial({ color: 0x7a6248, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 });
  const pad = (gx, gy, rx, rz, ang) => { const P = [], I = [], n = 12; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = (i / n - 0.5) * 2, v = (j / n - 0.5) * 2, lx = u * rx, lz = v * rz, c = Math.cos(ang), s = Math.sin(ang), x = gx + (lx * c - lz * s) / CELL, y = gy + (lx * s + lz * c) / CELL; P.push(T.gx2wx(x), hY(x, y) + 0.08, T.gy2wz(y)); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, dirtMat); m.receiveShadow = true; g.add(m); };
  const A = new ArchGeo(), R = new ArchGeo(), Pl = new ArchGeo(), B = new Beams();

  // ---- 1. East Jindabyne Point: a four-storey apartment block in concrete, with a tower crane
  { const gx = 333.5, gy = 331.5, ang = 0.35, y = hY(gx, gy), wx = T.gx2wx(gx), wz = T.gy2wz(gy), w = 34, d = 16, fl = 3.2, nF = 4;
    pad(gx, gy, 32, 22, ang); Pl.frame(wx, 0, wz, ang, 0); A.frame(wx, 0, wz, ang, 0);
    for (let f = 0; f <= nF; f++) { const yy = y + f * fl; if (f < nF) Pl.box(-w / 2, w / 2, yy, yy + 0.3, -d / 2, d / 2, lin(CONC), [0]); else Pl.box(-w / 2, 0, yy, yy + 0.3, -d / 2, d / 2, lin(0xb8b2a6), [0]); // top slab half poured; formwork on the rest
      if (f < nF) for (let i = 0; i <= 5; i++) for (let j = 0; j <= 2; j++) Pl.box(-w / 2 + i * w / 5 - 0.25, -w / 2 + i * w / 5 + 0.25, yy + 0.3, yy + fl, -d / 2 + j * d / 2 - 0.25, -d / 2 + j * d / 2 + 0.25, lin(0xa9a69e), [0], 'XxZz'); }
    // a lift and stair core, blockwork walls on the lower floors
    Pl.box(-3, 3, y, y + nF * fl + 2.4, -2.5, 2.5, lin(0xb0ada5), [0]);
    A.box(-w / 2, w / 2, y + 0.3, y + fl, -d / 2, -d / 2 + 0.2, lin(0xc8bfae), [SURF.render, 3, 0.4]); A.box(-w / 2, w / 2, y + 0.3 + fl, y + 2 * fl, -d / 2, -d / 2 + 0.2, lin(0xc8bfae), [SURF.render, 3, 0.4]);
    // formwork: plywood decking and props on the top floor's unpoured half
    const c = Math.cos(ang), s = Math.sin(ang), Wd = (lx, yy, lz) => v3(wx + lx * c - lz * s, yy, wz + lx * s + lz * c);
    for (let x = 0.6; x < w / 2; x += 1.8) for (let z = -d / 2 + 0.8; z < d / 2; z += 2.2) B.add(Wd(x, y + (nF - 1) * fl + 0.3, z), Wd(x, y + nF * fl, z), 0.08, 0x9aa0a2);
    Pl.box(0, w / 2, y + nF * fl, y + nF * fl + 0.12, -d / 2, d / 2, lin(0xb5793d), [0]);
    // scaffolding up the north face: standards, ledgers and planks
    for (let x = -w / 2; x <= w / 2 + 1e-3; x += 2.4) for (const zz of [d / 2 + 0.4, d / 2 + 1.6]) B.add(Wd(x, y, zz), Wd(x, y + nF * fl + 1.2, zz), 0.07, 0x8f9496);
    for (let f = 1; f <= nF; f++) for (const zz of [d / 2 + 0.4, d / 2 + 1.6]) { B.add(Wd(-w / 2, y + f * fl, zz), Wd(w / 2, y + f * fl, zz), 0.06, 0x8f9496); B.add(Wd(-w / 2, y + f * fl + 1, zz), Wd(w / 2, y + f * fl + 1, zz), 0.05, 0x8f9496); }
    for (let f = 1; f <= nF; f++) Pl.box(-w / 2, w / 2, y + f * fl - 0.05, y + f * fl + 0.02, d / 2 + 0.3, d / 2 + 1.7, lin(0x9a8a6a), [0]);
    // site sheds, a container and stacks of material
    for (const [lx, lz, sw, sd, hx] of [[-26, -12, 6, 3, 0xe8e4da], [-26, -7, 6, 3, 0xe8e4da], [-19, -14, 6, 2.4, 0x2f5a78], [22, -14, 5, 3, 0x8a8f90]]) Pl.box(lx - sw / 2, lx + sw / 2, hY(gx, gy) - 0.1, hY(gx, gy) + 2.6, lz - sd / 2, lz + sd / 2, lin(hx), [0]);
    for (let k = 0; k < 6; k++) Pl.box(14 + k * 2.2, 15.8 + k * 2.2, y - 0.1, y + 0.6 + (k % 3) * 0.3, -13, -11, lin(k % 2 ? TIMBER : 0x6f7478), [0]);
    const tc = towerCrane(44, 46, 1); tc.g.position.set(...Wd(-w / 2 - 5, y - 0.2, -2).toArray()); tc.g.rotation.y = -ang; tc.a0 = 0.4; tc.a1 = 2.2; tc.r0 = 12; tc.r1 = 34; tc.lo0 = 44 - 1.5; tc.lo1 = 44 - nF * fl - 2.2; g.add(tc.g); cranes.push(tc); }

  // ---- 2. the Mountainside estate: houses at every stage, a truck crane on trusses, an excavator
  { const lots = estatePlan().lots.filter(l => l.no >= 29 && l.no <= 36).slice(0, 6);
    lots.forEach((l, k) => { const stage = [0, 1, 2, 3, 4, 3][k % 6], y = hY(l.gx, l.gy) + 0.05, wx = T.gx2wx(l.gx), wz = T.gy2wz(l.gy), rot = -l.rot + Math.PI / 2, w = 15 + r() * 3, d = 10.5 + r() * 1.5;
      pad(l.gx, l.gy, 13, 12, rot);
      if (stage >= 1) { Pl.frame(wx, 0, wz, rot, 0); Pl.box(-w / 2, w / 2, y, y + 0.32, -d / 2, d / 2, lin(0xa8a59d), [0]); }
      houseFrame(B, wx, wz, w, d, y, Math.min(stage, 3), rot, r);
      if (stage >= 4) { A.frame(wx, 0, wz, rot, 0); A.box(-w / 2, w / 2, y + 0.32, y + 2.7, -d / 2, d / 2, lin(0xe6e8ea), [SURF.plain, 3, 0.2], 'XxZz'); R.frame(wx, 0, wz, rot, 0); R.roof('gable', 0, 0, w, d, y + 2.7, 0.42, 0.45, lin(0x8f9894), [ROOF.corrugated, 0, 0.3], lin(0xe6e8ea), [SURF.plain, 3, 0.2], lin(0x8f9894)); }
      if (stage === 0) diggers.push({ gx: l.gx, gy: l.gy, rot, t: r() * 10 });
      if (stage === 3 && !trucks.some(t => t.crane)) trucks.push({ crane: true, gx: l.gx + Math.cos(rot) * 0.4, gy: l.gy + Math.sin(rot) * 0.4, rot, t: 0 }); }); }

  // ---- 3. Tyrolean Ridge: two chalets in frame and a smaller tower crane
  { const gx = 304.5, gy = 363.5; pad(gx, gy, 30, 20, 0.9);
    for (const [ox, oy] of [[-0.35, -0.1], [0.4, 0.15]]) { const x = gx + ox, yv = gy + oy, y = hY(x, yv) + 0.05, wx = T.gx2wx(x), wz = T.gy2wz(yv); Pl.frame(wx, 0, wz, 0.9, 0); Pl.box(-7.5, 7.5, y, y + 0.35, -5.5, 5.5, lin(0xa8a59d), [0]);
      houseFrame(B, wx, wz, 15, 11, y, 3, 0.9, r); houseFrame(B, wx, wz, 15, 11, y + 2.8, 2, 0.9, r); }
    const y = hY(gx, gy), tc = towerCrane(30, 32, 0.8); tc.g.position.set(T.gx2wx(gx) + 14, y - 0.2, T.gy2wz(gy) - 6); tc.a0 = 2.6; tc.a1 = 4.4; tc.r0 = 10; tc.r1 = 22; tc.lo0 = 28.5; tc.lo1 = 22; tc.t = 17; g.add(tc.g); cranes.push(tc); }

  for (const [geo, mi] of [[A, 0], [R, 1], [Pl, 2]]) { const gg = geo.geometry(); if (!gg) continue; const m = new THREE.Mesh(gg, mats[mi]); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  if (B.list.length) g.add(B.mesh(beamMat));

  // ---- vehicles: an excavator per cleared pad, a truck crane, and delivery trucks on the roads near the sites
  const yellowM = new THREE.MeshStandardMaterial({ color: 0xe0a81c, roughness: 0.6, metalness: 0.2 }), darkM = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.8 });
  for (const dg of diggers) { const e = new THREE.Group(), body = new THREE.Group(); e.add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 4), darkM)).position.y = 0.45; body.position.y = 0.9; e.add(body);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 3.2), yellowM); cab.position.set(0, 0.7, -0.4); body.add(cab); const cw = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1, 1), yellowM); cw.position.set(0, 0.5, -2.2); body.add(cw);
    const boom = new THREE.Group(); boom.position.set(0.6, 1.0, 1.1); body.add(boom); const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 4.4), yellowM); b1.position.z = 2.2; boom.add(b1);
    const stick = new THREE.Group(); stick.position.z = 4.3; boom.add(stick); const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.4, 3), yellowM); b2.position.z = 1.5; stick.add(b2); const bucket = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.8), darkM); bucket.position.z = 3; stick.add(bucket);
    e.position.set(T.gx2wx(dg.gx), hY(dg.gx, dg.gy), T.gy2wz(dg.gy)); e.rotation.y = -dg.rot; Object.assign(dg, { e, body, boom, stick }); e.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.add(e);
    const spoil = new THREE.Mesh(new THREE.ConeGeometry(4, 2.2, 9), new THREE.MeshStandardMaterial({ color: 0x6e5840, roughness: 1, flatShading: true })); spoil.position.set(e.position.x + 7, e.position.y + 0.6, e.position.z + 3); g.add(spoil); }
  for (const tk of trucks.filter(t => t.crane)) { const e = new THREE.Group(); const hasT = hasMeshy('truck'); if (hasT) e.add(new THREE.Mesh(meshyGeometry('truck', 0), new THREE.MeshStandardMaterial({ map: meshyTexture('truck'), roughness: 0.5 })));
    const boom = new THREE.Group(); boom.position.set(0, 2.8, -1.5); const bm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 14), yellowM); bm.position.z = 7; boom.add(bm); boom.rotation.x = -0.75; e.add(boom);
    const wx = T.gx2wx(tk.gx), wz = T.gy2wz(tk.gy); e.position.set(wx + 9, hY(tk.gx, tk.gy), wz + 6); e.rotation.y = -tk.rot; Object.assign(tk, { e, boom }); e.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.add(e); }
  // delivery trucks: out and back along the road nearest each site
  const roadRun = (gx, gy) => { let best = null; for (const rd of T.ROADS) { if (rd.k > 5) continue; const p = rd.p; for (let k = 0; k + 1 < p.length; k += 2) { const d = Math.hypot(p[k] - gx, p[k + 1] - gy); if (!best || d < best.d) best = { d, rd, k }; } }
    if (!best) return null; const p = best.rd.p, pts = []; for (let k = Math.max(0, best.k - 24); k <= Math.min(p.length - 2, best.k + 24); k += 2) pts.push([p[k], p[k + 1]]); return pts.length > 1 ? pts : null; };
  const truckGeo = hasMeshy('truck') ? meshyGeometry('truck', 0) : new THREE.BoxGeometry(2.4, 3, 7).translate(0, 1.5, 0), truckMat = hasMeshy('truck') ? new THREE.MeshStandardMaterial({ map: meshyTexture('truck'), roughness: 0.5 }) : yellowM;
  for (const [gx, gy] of [[335, 330], [219, 419], [304, 364]]) { const pts = roadRun(gx, gy); if (!pts) continue; const L = []; let tot = 0; for (let k = 0; k + 1 < pts.length; k++) { const d = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]) * CELL; L.push(d); tot += d; }
    const m = new THREE.Mesh(truckGeo, truckMat); m.castShadow = true; g.add(m); trucks.push({ m, pts, L, tot, s: r() * tot, dir: 1, wait: 0 }); }

  let time = 0;
  return { group: g, cranes, trucks, diggers,
    setVisible(v) { g.visible = v; },
    update(dt, night) { if (!g.visible) return; time += dt;
      for (const c of cranes) craneFrame(c, dt, night, time);
      for (const dg of diggers) { dg.t += dt; const k = (dg.t % 14) / 14, sw = Math.sin(k * 6.283); dg.body.rotation.y = sw > 0 ? sw * 1.3 : 0; dg.boom.rotation.x = 0.35 - 0.35 * Math.sin(k * 12.566); dg.stick.rotation.x = 0.6 + 0.5 * Math.sin(k * 12.566 + 1); }
      for (const tk of trucks) { if (tk.crane) { tk.t += dt; tk.boom.rotation.x = -0.65 - 0.15 * Math.sin(tk.t * 0.2); tk.boom.rotation.y = Math.sin(tk.t * 0.13) * 0.6; continue; }
        if (tk.wait > 0) { tk.wait -= dt; continue; } tk.s += tk.dir * dt * 9; if (tk.s > tk.tot || tk.s < 0) { tk.s = clamp(tk.s, 0, tk.tot); tk.dir = -tk.dir; tk.wait = 6; }
        let s = tk.s, k = 0; while (k < tk.L.length - 1 && s > tk.L[k]) { s -= tk.L[k]; k++; } const a = tk.pts[k], b = tk.pts[k + 1], t = clamp(s / tk.L[k], 0, 1), gx = a[0] + (b[0] - a[0]) * t, gy = a[1] + (b[1] - a[1]) * t;
        const dx = (b[0] - a[0]) * tk.dir, dy = (b[1] - a[1]) * tk.dir, L = Math.hypot(dx, dy) || 1, side = 2 / CELL; // drive on the left
        const px = gx + dy / L * side, py = gy - dx / L * side; tk.m.position.set(T.gx2wx(px), hY(px, py) + 0.05, T.gy2wz(py)); tk.m.rotation.y = Math.atan2(dx, dy); }
    } };
}

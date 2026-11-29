// The existing town, built in detail from the real OpenStreetMap / Overture building footprints. Each footprint
// becomes a building with the right kind of form for what it is (house, holiday apartments, shops, school,
// church, shed or farm building), sat properly on the slope with a subfloor or retaining base, real roof shapes
// (hip, gable, skillion, flat with parapet) with eaves, fascia and gutters, cladding, windows and doors drawn
// by the procedural materials, and the clutter of a lived-in alpine town: decks facing downhill to the lake,
// flues and chimneys, solar panels on the north-facing roof, rainwater tanks, carports and garages, fences
// where there is room, driveways with parked cars (many with roof racks), shopfront awnings, balconies,
// rooftop plant and street lights. All of it is display only and seeded per building, so it never changes
// between sessions. Walls and roofs draw at every distance; the small clutter only near the camera.
import * as THREE from 'three';
import * as T from '../geo/terrain.js';
import { clamp, makeRng } from '../core/util.js';
import { ArchGeo, lin, shade } from './archgeo.js';
import { surfaceMaterial, roofMaterial, plainMaterial, SURF, ROOF } from './materials.js';
import { carGeometries, lightGeometry, CAR_COLOURS } from './cars.js';
import { groundMask, ROAD_W } from './groundmask.js';

const { W, H, CELL } = T;
const COLORBOND = [0x323233, 0x4b4c46, 0x6d6c6e, 0xe4e2d5, 0xbdbfba, 0x888b8a, 0x6c5b4f, 0x364152, 0x304c3c, 0x5e1d0e, 0xcabfa4, 0xb1ada3, 0x3c3d3f, 0x2a2b2d];
const TILES = [0x9a4b32, 0x3b3d3f, 0x6a4a3a, 0x7d3a2a];
const CLAD = [0xe9e4d8, 0xd8d0c0, 0xc9c2b4, 0x9ea3a0, 0x5f6a6e, 0x3a3f42, 0x8c7b66, 0xb8ad97, 0xf1efe8, 0x6b7c86];
const BRICK = [0x9b5a3c, 0xb07a55, 0x7d4a35, 0xc9b49a, 0xa2694c];
const TIMBER = [0x8a6440, 0x6e5034, 0xa47b52, 0x5a4330];
const RENDER = [0xe8e2d4, 0xd6cdb9, 0xc4c0b6, 0xa9a59b, 0xe2d6bf];
const TRIMS = [0xf0efe9, 0x2f3133, 0x3c3d3f, 0xe4e2d5];
const SHED = new Set(['shed', 'garage', 'farm', 'hangar', 'industrial', 'service', 'toilets']), OPEN = new Set(['roof', 'shelter', 'parking']);
const BIG = new Set(['commercial', 'retail', 'hotel', 'apartments', 'dormitory', 'school', 'college', 'civic', 'public', 'sports_hall', 'library', 'fire_station', 'church']);

export function buildTown(world) {
  const q = world.q, wy = world.wy, mask = groundMask(), detailK = q === 'low' ? 0.45 : q === 'high' ? 1 : 0.75;
  // walls and roofs merge into 64-cell (1.9 km) tiles, drawn at every distance; the small clutter into 32-cell tiles
  // that only draw near the camera
  const tiles = new Map(), cores = new Map();
  const tile = gx => { const k = ((gx[0] / 32) | 0) + ',' + ((gx[1] / 32) | 0), k2 = ((gx[0] / 64) | 0) + ',' + ((gx[1] / 64) | 0); let c = cores.get(k2); if (!c) cores.set(k2, c = [new ArchGeo(), new ArchGeo(), new ArchGeo()]);
    let t = tiles.get(k); if (!t) tiles.set(k, t = { core: c, det: [new ArchGeo(), new ArchGeo(), new ArchGeo()], cx: (((gx[0] / 32) | 0) + .5) * 32, cy: (((gx[1] / 32) | 0) + .5) * 32 }); return t; };
  const cars = [], tanks = [], garden = [], lights = [];
  const list = T.BUILDINGS.filter(b => b[2] * b[3] >= 25);
  list.forEach((b, k) => {
    const r = makeRng(1000 + k * 7919).next, pick = a => a[(r() * a.length) | 0];
    let [gx, gy, l1, l2, ang, cls, ht] = b; let w = l1, d = l2; if (l2 > l1) { w = l2; d = l1; ang += Math.PI / 2; }
    const c = Math.cos(ang), s = Math.sin(ang), area = w * d;
    // local (x, z) metres -> grid
    const toG = (x, z) => [gx + (x * c - z * s) / CELL, gy + (x * s + z * c) / CELL];
    const groundAt = (x, z) => { const [a, bq] = toG(x, z); return wy(T.elevAt(a, bq)); };
    const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [0, 0]].map(([x, z]) => groundAt(x, z));
    const gMin = Math.min(...corners), gMax = Math.max(...corners);
    // which long side faces downhill (that is where the deck and the view are)
    const downZ = (groundAt(0, d / 2 + 4) < groundAt(0, -d / 2 - 4)) ? 1 : -1;
    const isShed = SHED.has(cls) || area < 30, isOpen = OPEN.has(cls), isBig = !isShed && !isOpen && (BIG.has(cls) || area > 420);
    const storeys = isShed || isOpen ? 1 : ht > 3 ? clamp(Math.round(ht / 3.1), 1, 5) : area > 650 ? 2 + (r() < 0.4 ? 1 : 0) : area > 420 ? 2 : r() < 0.3 ? 2 : 1;
    const sH = isBig ? 3.3 : isShed ? 3.6 : 2.85, wallH = storeys * sH;
    const fy = gMax + (isShed ? 0.15 : 0.45), base = gMin - 0.4;
    const t = tile([gx, gy]), [cS, cR, cP] = t.core, [dS, dR, dP] = t.det, ox = T.gx2wx(gx), oz = T.gy2wz(gy);
    for (const g of [...t.core, ...t.det]) g.frame(ox, fy, oz, ang, 0);
    const seed = r();
    // ---- materials for this building
    let wallSt, wallC; const u = r();
    if (isShed) { wallSt = SURF.corrugated; wallC = lin(pick(COLORBOND)); }
    else if (cls === 'church') { wallSt = r() < 0.5 ? SURF.stone : SURF.brick; wallC = lin(wallSt === SURF.stone ? 0xb9b0a0 : pick(BRICK)); }
    else if (isBig) { const v = cls === 'retail' || cls === 'commercial' ? SURF.shop : cls === 'school' || cls === 'college' || cls === 'library' || cls === 'civic' ? SURF.brick : u < 0.5 ? SURF.render : u < 0.8 ? SURF.weather : SURF.timber; wallSt = v; wallC = lin(v === SURF.brick ? pick(BRICK) : v === SURF.timber ? pick(TIMBER) : v === SURF.weather ? pick(CLAD) : pick(RENDER)); }
    else { wallSt = u < 0.45 ? SURF.weather : u < 0.7 ? SURF.brick : u < 0.82 ? SURF.render : SURF.timber; wallC = lin(wallSt === SURF.brick ? pick(BRICK) : wallSt === SURF.timber ? pick(TIMBER) : wallSt === SURF.render ? pick(RENDER) : pick(CLAD)); }
    const tile_ = !isShed && r() < 0.18, roofC = lin(tile_ ? pick(TILES) : pick(COLORBOND)), roofSt = tile_ ? ROOF.tile : ROOF.corrugated, trimC = lin(r() < 0.6 ? pick(TRIMS) : (tile_ ? 0xf0efe9 : COLORBOND[(r() * 3) | 0]));
    const wf = [wallSt, sH, seed], rf = [roofSt, 3, seed];
    // ---- base: subfloor down to the lowest ground under the footprint
    if (fy - base > 0.3) { const bs = isShed ? SURF.render : fy - gMin > 1.6 && r() < 0.5 ? SURF.lattice : r() < 0.5 ? SURF.brick : SURF.stone; const bc = bs === SURF.lattice ? lin(0x4a3a2c) : bs === SURF.brick ? shade(lin(pick(BRICK)), 0.85) : lin(0x8d877c);
      cS.box(-w / 2 + 0.05, w / 2 - 0.05, base - fy, 0, -d / 2 + 0.05, d / 2 - 0.05, bc, [bs, 3, seed], 'XxZz'); }
    // ---- open shelters and carports: posts and a roof
    if (isOpen) { for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cP.post(x * (w / 2 - 0.2), z * (d / 2 - 0.2), base - fy, 2.6, 0.08, lin(0x55585c));
      cR.roof('skillion', 0, 0, w, d, 2.6, 0.07, 0.2, roofC, [ROOF.corrugated, 3, seed], trimC, [0], trimC); return; }
    // ---- the main body. Houses over ~100 m2 often get an L-plan: a front wing on one end
    const lplan = !isShed && !isBig && area > 100 && r() < 0.5, roofKind = isShed ? 'gable' : isBig ? (r() < 0.45 ? 'flat' : r() < 0.6 ? 'hip' : 'gable') : (w < 17 && r() < 0.16 ? 'skillion' : r() < 0.46 ? 'hip' : 'gable');
    const pitch = roofKind === 'skillion' ? 0.14 + r() * 0.08 : isShed ? 0.22 + r() * 0.1 : isBig ? 0.26 + r() * 0.12 : 0.4 + r() * 0.2; // alpine houses shed snow: steeper roofs
    const ov = isBig ? 0.45 : isShed ? 0.3 : 0.55;
    const parts = lplan ? (() => { const dm = d * (0.58 + r() * 0.08), wx = w * (0.38 + r() * 0.14), end = r() < 0.5 ? -1 : 1; return [[0, -downZ * (d - dm) / 2, w, dm], [end * (w - wx) / 2, downZ * dm / 2, wx, d - dm + 0.01]]; })() : [[0, 0, w, d]];
    let ridgeTop = wallH, mainRidge = null;
    parts.forEach(([px, pz, pw, pd], pi) => {
      cS.box(px - pw / 2, px + pw / 2, 0, wallH, pz - pd / 2, pz + pd / 2, wallC, wf, 'XxZz');
      // a wing's roof runs the other way, so its ridge meets the main roof
      const along = pw >= pd;
      if (along) { ridgeTop = Math.max(ridgeTop, cR.roof(roofKind, px, pz, pw, pd, wallH, pitch, ov, roofC, rf, wallC, wf, trimC)); if (pi === 0) mainRidge = { px, pz, pw, pd, axis: 'x' }; }
      else { // rotate the frame 90 degrees for this part
        for (const g of t.core) g.frame(ox, fy, oz, ang + Math.PI / 2, 0); const cR2 = cR;
        const y2 = cR2.roof(roofKind === 'skillion' ? 'gable' : roofKind, pz, -px, pd, pw, wallH, pitch, ov, roofC, rf, wallC, wf, trimC); ridgeTop = Math.max(ridgeTop, y2);
        for (const g of t.core) g.frame(ox, fy, oz, ang, 0); }
    });
    const ridgeY = (pd) => wallH + (pd / 2) * Math.tan(pitch);
    // ---- big buildings: awnings, balconies, rooftop plant
    if (isBig) {
      if (wallSt === SURF.shop) { cP.box(-w / 2, w / 2, 3.0, 3.18, d / 2, d / 2 + 2.6, lin(0x2f3133), [0], 'XxZzYy'); for (let x = -w / 2 + 0.3; x <= w / 2; x += 4.5) dP.post(x, d / 2 + 2.45, 0, 3.0, 0.07, lin(0x2f3133));
        if (r() < 0.6) cP.box(-w * 0.3, w * 0.3, wallH + 0.2, wallH + 1.4, d / 2 - 0.05, d / 2 + 0.1, lin(pick([0x2c3e5a, 0x7a2a22, 0x2f5d50, 0xe4e2d5])), [0], 'Z'); }
      if ((cls === 'hotel' || cls === 'apartments' || cls === 'dormitory' || (wallSt !== SURF.shop && wallSt !== SURF.brick)) && storeys >= 2) {
        const bz = downZ * d / 2, glassB = r() < 0.5; for (let f = 1; f < storeys; f++) { const y = f * sH; for (let x = -w / 2 + 1; x < w / 2 - 3; x += 4.2) {
          dP.box(x, x + 3.6, y - 0.18, y, Math.min(bz, bz + downZ * 1.6), Math.max(bz, bz + downZ * 1.6), lin(0xb7b2a8), [0], 'XxZzYy');
          if (glassB) { const zz = bz + downZ * 1.6; dS.quad([[x, y, zz], [x + 3.6, y, zz], [x + 3.6, y + 1.0, zz], [x, y + 1.0, zz]], [0, 0, downZ], [[0, 0], [3.6, 0], [3.6, 1], [0, 1]], lin(0x7f9aa8), [SURF.glass, 3, seed, 0]); }
          else { dP.rail(x, bz + downZ * 1.6, x + 3.6, bz + downZ * 1.6, y + 1.0, 0.04, lin(0x2f3133)); for (let xx = x; xx <= x + 3.6; xx += 0.9) dP.post(xx, bz + downZ * 1.58, y, y + 1.0, 0.025, lin(0x2f3133)); } } } }
      if (roofKind === 'flat') { const n = 1 + ((r() * 3) | 0); for (let i = 0; i < n; i++) { const x = (r() - 0.5) * w * 0.6, z = (r() - 0.5) * d * 0.5; dP.box(x - 1, x + 1, wallH + 0.25, wallH + 1.3, z - 0.7, z + 0.7, lin(0x9ea2a4), [0]); } }
      if (cls === 'church') { const x = w / 2 - 2; cS.box(x - 1.6, x + 1.6, 0, wallH + 4, -1.6, 1.6, wallC, wf, 'XxZz'); cR.roof('hip', x, 0, 3.2, 3.2, wallH + 4, 1.2, 0.2, roofC, rf, wallC, wf, trimC); }
      // car park beside commercial buildings, where the ground is free
      if (wallSt === SURF.shop || cls === 'hotel' || cls === 'school') { const zc = -downZ * (d / 2 + 7); let ok = true; for (let x = -w / 2; x <= w / 2 && ok; x += 4) { const [a, bq] = toG(x, zc); if (mask.at(a, bq) & 2) ok = false; }
        if (ok) { const y = groundAt(0, zc) - fy + 0.08; cP.quad([[-w / 2, y, zc - 6], [w / 2, y, zc - 6], [w / 2, y, zc + 6], [-w / 2, y, zc + 6]].map(p => p), [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], lin(0x3a3b3c), [0]);
          for (let x = -w / 2 + 1.4; x < w / 2 - 1; x += 2.7) { dP.box(x - 0.05, x + 0.05, y + 0.01, y + 0.02, zc - 5.5, zc - 0.5, lin(0xdedede), [0], 'Y'); if (r() < 0.55 * detailK) cars.push([toG(x + 1.35, zc - 3), ang + (r() < 0.5 ? 0 : Math.PI), r()]); } } }
      return;
    }
    // ---- sheds and farm buildings: a roller door on the long side
    if (isShed) { const dw = Math.min(w * 0.5, 4.2); cS.quad([[-dw / 2, 0, d / 2 + 0.04], [dw / 2, 0, d / 2 + 0.04], [dw / 2, Math.min(wallH - 0.4, 3.2), d / 2 + 0.04], [-dw / 2, Math.min(wallH - 0.4, 3.2), d / 2 + 0.04]], [0, 0, 1], [[0, 0], [dw, 0], [dw, 3.2], [0, 3.2]], shade(lin(pick(COLORBOND)), 1.05), [SURF.garage, 3, seed]);
      if (cls === 'farm' && r() < 0.5) tanks.push([toG(-w / 2 - 2.2, 0), fy - 0.1, 1.8 + r() * 0.6, 2.4, pick(COLORBOND)]); return; }
    // ---- houses: flue or chimney
    const md = mainRidge ? mainRidge.pd : d;
    if (r() < 0.6) { const x = (r() - 0.5) * w * 0.5, z = (r() - 0.5) * md * 0.3; const top = ridgeY(md) + 0.9;
      if (r() < 0.75) { cP.cyl(x, z, wallH, top, 0.13, lin(0x9a9ea2), [0], 6, false); cP.cyl(x, z, top, top + 0.22, 0.24, lin(0x5d6064), [0], 6, true); }
      else { const xx = (r() < 0.5 ? -1 : 1) * (w / 2 - 0.5); cP.box(xx - 0.45, xx + 0.45, base - fy, top, -0.45, 0.45, shade(lin(pick(BRICK)), 0.9), [SURF.brick, 3, seed], 'XxZzY'); } }
    // ---- solar panels on the roof plane that faces north (world -z is north)
    if (r() < 0.38 && roofKind !== 'skillion' && mainRidge) { const sgn = c > 0 ? -1 : 1, tp = Math.tan(pitch), hdm = md / 2 + ov, zc = mainRidge.pz + sgn * hdm * 0.5, yc = wallH - ov * tp + (hdm * 0.5) * tp + 0.08, cols = Math.max(2, Math.min(8, Math.floor(w * 0.6 / 1.0))), rows = md > 9 ? 2 : 1;
      cP.slab(mainRidge.px, yc, zc, cols * 0.5, rows * 0.83, 0.05, sgn > 0 ? -Math.atan(tp) : Math.atan(tp), lin(0x1a2230), [SURF.solar, 3, seed]); }
    // ---- deck on the downhill side, at floor level, with posts down to the ground and a balustrade
    if (r() < 0.7 * (0.6 + 0.4 * detailK)) { const dw = w * (0.45 + r() * 0.4), dd = 2.4 + r() * 1.2, x0 = (r() - 0.5) * (w - dw), z0 = downZ * d / 2, z1 = z0 + downZ * dd, za = Math.min(z0, z1), zb = Math.max(z0, z1), tim = lin(pick([0x7a5a3c, 0x8e6b48, 0x5c4532, 0x9b9a96]));
      dP.box(x0 - dw / 2, x0 + dw / 2, -0.12, 0.05, za, zb, tim, [SURF.timber, 3, seed], 'XxZzYy');
      const gD = groundAt(x0, z1) - fy; for (const xx of [x0 - dw / 2 + 0.2, x0, x0 + dw / 2 - 0.2]) dP.post(xx, z1 - downZ * 0.2, gD - 0.3, -0.12, 0.09, tim);
      if (r() < 0.45) { const zz = z1 - downZ * 0.05; dS.quad([[x0 - dw / 2, 0.05, zz], [x0 + dw / 2, 0.05, zz], [x0 + dw / 2, 1.05, zz], [x0 - dw / 2, 1.05, zz]], [0, 0, downZ], [[0, 0], [dw, 0], [dw, 1], [0, 1]], lin(0x8fa6b2), [SURF.glass, 3, seed, 0]); dP.rail(x0 - dw / 2, zz, x0 + dw / 2, zz, 1.07, 0.03, lin(0x2f3133)); }
      else { const rc = r() < 0.5 ? tim : lin(0xeeeeea); dP.rail(x0 - dw / 2, z1, x0 + dw / 2, z1, 1.0, 0.04, rc); dP.rail(x0 - dw / 2, z1, x0 + dw / 2, z1, 0.5, 0.025, rc); for (let xx = x0 - dw / 2; xx <= x0 + dw / 2 + 0.01; xx += 1.2) dP.post(xx, z1, 0.05, 1.0, 0.04, rc); }
      if (r() < 0.35) { const yR = Math.min(wallH, sH) - 0.05; for (const xx of [x0 - dw / 2 + 0.1, x0 + dw / 2 - 0.1]) dP.post(xx, z1 - downZ * 0.15, 0.05, yR, 0.06, tim);
        for (const g of t.det) g.frame(ox, fy, oz, ang + (downZ > 0 ? 0 : Math.PI), 0); dR.roof('skillion', downZ > 0 ? x0 : -x0, d / 2 + dd / 2, dw, dd, yR, 0.08, 0.2, roofC, [ROOF.corrugated, 3, seed], trimC, [0], trimC); for (const g of t.det) g.frame(ox, fy, oz, ang, 0); } }
    // ---- garage or carport at one end, a driveway out to the uphill side, a parked car
    const upZ = -downZ, end = r() < 0.5 ? -1 : 1;
    if (area > 110 && r() < 0.4) { const gw = 5.2, gxm = end * (w / 2 - gw / 2 - 0.3), zz = upZ * (d / 2 + 0.04); cS.quad([[gxm - 2.4, 0, zz], [gxm + 2.4, 0, zz], [gxm + 2.4, 2.2, zz], [gxm - 2.4, 2.2, zz]].map(p => upZ > 0 ? p : [p[0], p[1], p[2]]), [0, 0, upZ], [[0, 0], [4.8, 0], [4.8, 2.2], [0, 2.2]], lin(pick([0xe4e2d5, 0x3c3d3f, 0x888b8a, 0x8a6440])), [SURF.garage, 3, seed]); }
    else if (r() < 0.25 && w < 22) { const x = end * (w / 2 + 1.7); for (const [px, pz] of [[x - 1.6, -2.6], [x + 1.6, -2.6], [x - 1.6, 2.6], [x + 1.6, 2.6]]) dP.post(px, pz, groundAt(x, 0) - fy, 2.5, 0.06, trimC); dR.roof('skillion', x, 0, 3.6, 6, 2.5, 0.06, 0.15, roofC, [ROOF.corrugated, 3, seed], trimC, [0], trimC); }
    const dx = end * (w / 2 - 2.8), dz0 = upZ * (d / 2), dz1 = upZ * (d / 2 + 7.5); let drive = true; for (let zz = d / 2 + 2; zz <= d / 2 + 7.5; zz += 1.5) { const [a, bq] = toG(dx, upZ * zz); if (mask.at(a, bq) & 2 && !(Math.abs(zz) < d / 2 + 2.1)) drive = false; }
    if (drive) { const g0 = groundAt(dx, dz0) - fy + 0.06, g1 = groundAt(dx, dz1) - fy + 0.06, za = Math.min(dz0, dz1), zb = Math.max(dz0, dz1);
      const P = (x, z) => [x, z === dz0 ? g0 : g1, z]; cP.quad(upZ > 0 ? [P(dx - 1.6, dz0), P(dx + 1.6, dz0), P(dx + 1.6, dz1), P(dx - 1.6, dz1)] : [P(dx + 1.6, dz0), P(dx - 1.6, dz0), P(dx - 1.6, dz1), P(dx + 1.6, dz1)], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], lin(0xa8a49b), [0]);
      if (r() < 0.62 * detailK) cars.push([toG(dx, upZ * (d / 2 + 4.2)), ang + (upZ > 0 ? Math.PI : 0) + (r() - 0.5) * 0.1, r()]);
      if (r() < 0.5 * detailK) { for (let i = 0; i < 2; i++) { const bx = dx + (end > 0 ? -2.2 : 2.2) + i * 0.7 * -end, bz = upZ * (d / 2 + 7); dP.box(bx - 0.3, bx + 0.3, groundAt(bx, bz) - fy, groundAt(bx, bz) - fy + 1.05, bz - 0.35, bz + 0.35, lin(i ? 0x2f5f2f : 0x3a3d40), [0], 'XxZz'); dP.box(bx - 0.33, bx + 0.33, groundAt(bx, bz) - fy + 1.05, groundAt(bx, bz) - fy + 1.12, bz - 0.4, bz + 0.38, lin(i ? 0xd8c21c : 0xb8262a), [0]); } } }
    // ---- rainwater tank on a short end
    if (r() < 0.28) tanks.push([toG(-end * (w / 2 + 1.6), (r() - 0.5) * d * 0.5), Math.min(...[groundAt(-end * (w / 2 + 1.6), 0)]), 1.2 + r() * 0.5, 2 + r() * 0.4, pick(COLORBOND)]);
    // ---- back fence where there is room, garden trees and shrubs
    if (r() < 0.55) { const off = 4 + r() * 3, fc = r() < 0.55 ? [SURF.paling, lin(pick([0x8a6440, 0x6e5034, 0x9a7a58]))] : [SURF.colorbond, lin(pick(COLORBOND))], fh = 1.6 + r() * 0.2;
      const runs = [[[-w / 2 - off, -downZ * (d / 2 + off)], [w / 2 + off, -downZ * (d / 2 + off)]], [[-w / 2 - off, -downZ * (d / 2 + off)], [-w / 2 - off, downZ * (d / 2 + off * 0.3)]], [[w / 2 + off, -downZ * (d / 2 + off)], [w / 2 + off, downZ * (d / 2 + off * 0.3)]]];
      for (const [[ax, az], [bx, bz]] of runs) { const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 2.4); let run = null;
        const flush = () => { if (!run || run.length < 2) { run = null; return; } const [p0, p1] = [run[0], run[run.length - 1]]; const nx = -(p1[2] - p0[2]), nz = p1[0] - p0[0], nl = Math.hypot(nx, nz) || 1, Ld = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
          dS.quad([[p0[0], p0[1], p0[2]], [p1[0], p1[1], p1[2]], [p1[0], p1[1] + fh, p1[2]], [p0[0], p0[1] + fh, p0[2]]], [nx / nl, 0, nz / nl], [[0, 0], [Ld, 0], [Ld, fh], [0, fh]], fc[1], [fc[0], 3, seed, 0]);
          for (let i = 0; i < run.length; i += 2) dP.post(run[i][0], run[i][2], run[i][1] - 0.1, run[i][1] + fh + 0.05, 0.05, shade(fc[1], 0.8)); run = null; };
        for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, [a, bq] = toG(x, z), m = mask.at(a, bq);
          if (m) { flush(); continue; } (run = run || []).push([x, groundAt(x, z) - fy - 0.05, z]); } flush(); } }
    const nG = Math.round((1 + r() * 3) * detailK); for (let i = 0; i < nG; i++) { const a = r() * 6.283, rr = Math.max(w, d) / 2 + 3 + r() * 5, x = Math.cos(a) * rr, z = Math.sin(a) * rr, [a2, b2] = toG(x, z); if (!mask.at(a2, b2)) garden.push([a2, b2, r() < 0.45 ? 3 : 2, r()]); }
  });
  // ---- bake tiles into meshes
  const mats = [surfaceMaterial(), roofMaterial(), plainMaterial()], group = new THREE.Group(), tileList = [];
  for (const c of cores.values()) c.forEach((g, i) => { const geo = g.geometry(); if (!geo) return; const m = new THREE.Mesh(geo, mats[i]); m.castShadow = q !== 'low'; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); });
  for (const t of tiles.values()) { const entry = { cx: T.gx2wx(t.cx), cz: T.gy2wz(t.cy), core: [], det: [] };
    t.det.forEach((g, i) => { const geo = g.geometry(); if (!geo) return; const m = new THREE.Mesh(geo, mats[i]); m.castShadow = q === 'high'; m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; group.add(m); entry.det.push(m); });
    tileList.push(entry); }
  world.scene.add(group);
  // ---- instanced: parked cars, rainwater tanks
  const cg = carGeometries(), carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.55 }), carMeshes = cg.map((g, i) => { const n = cars.filter(cr => kindOf(cr[2]) === i).length; const m = new THREE.InstancedMesh(g, carMat, Math.max(1, n)); m.count = 0; m.castShadow = q === 'high'; m.receiveShadow = true; group.add(m); return m; });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  for (const [[a, bq], yaw, h] of cars) { const kk = kindOf(h), m = carMeshes[kk]; V.set(T.gx2wx(a), wy(T.elevAt(a, bq)) + 0.02, T.gy2wz(bq)); Q.setFromAxisAngle(up, -yaw + Math.PI / 2 * 0); M.compose(V, Q, S); m.setMatrixAt(m.count, M); col.setHex(CAR_COLOURS[(h * 997 | 0) % CAR_COLOURS.length]); m.setColorAt(m.count, col); m.count++; }
  carMeshes.forEach(m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); });
  const tankG = new ArchGeo(); tankG.frame(0, 0, 0, 0, 0); for (const [[a, bq], y0, rr, hh, hex] of tanks) { tankG.frame(T.gx2wx(a), 0, T.gy2wz(bq), 0, 0); const y = wy(T.elevAt(a, bq)) - 0.1; tankG.cyl(0, 0, y, y + hh, rr, lin(hex), [SURF.corrugated, 3, 0.5], 12, true); }
  const tg = tankG.geometry(); if (tg) { const m = new THREE.Mesh(tg, mats[0]); m.castShadow = q !== 'low'; m.receiveShadow = true; group.add(m); }
  // ---- street lights along town streets: every ~40 m, alternating sides, only where there are houses nearby
  const poleG = new ArchGeo(), headPts = []; let side = 1;
  for (const rd of T.ROADS) { if (rd.k > 5 || rd.k < 2) continue; const p = rd.p; let acc = 0;
    for (let k2 = 0; k2 + 3 < p.length; k2 += 2) { const x0 = p[k2], y0 = p[k2 + 1], x1 = p[k2 + 2], y1 = p[k2 + 3], L = Math.hypot(x1 - x0, y1 - y0) * CELL; if (!L) continue; const ux = (x1 - x0) * CELL / L, uy = (y1 - y0) * CELL / L;
      for (let sd = (40 - acc); sd < L; sd += 40) { const fx = x0 + (x1 - x0) * sd / L, fyy = y0 + (y1 - y0) * sd / L; let near = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) near += T.bcount[T.idx(fx + dx, fyy + dy)] || 0;
        if (near < 4) continue; side = -side; const off = ((ROAD_W[rd.k] || 6) / 2 + 1.2) / CELL, px = fx - uy * off * side, py = fyy + ux * off * side; if (mask.at(px, py) & 2) continue;
        const gy0 = wy(T.elevAt(px, py)), wx0 = T.gx2wx(px), wz0 = T.gy2wz(py), armA = Math.atan2(-ux * side, uy * side);
        poleG.frame(wx0, 0, wz0, armA, 0); poleG.cyl(0, 0, gy0 - 0.3, gy0 + 7.2, 0.09, lin(0x8a8d90), [0], 6, false);
        poleG.box(-0.05, 1.6, gy0 + 7.0, gy0 + 7.12, -0.05, 0.05, lin(0x8a8d90), [0], 'XxZzYy'); poleG.box(1.2, 1.9, gy0 + 6.86, gy0 + 7.04, -0.16, 0.16, lin(0x55585c), [0], 'XxZzYy');
        headPts.push([wx0 + Math.cos(armA) * 1.55, gy0 + 6.84, wz0 + Math.sin(armA) * 1.55]); }
      acc = (acc + L) % 40; } }
  const pg = poleG.geometry(); if (pg) { const m = new THREE.Mesh(pg, mats[2]); m.castShadow = q === 'high'; m.receiveShadow = true; group.add(m); }
  // lamp heads glow at night; a soft pool of light on the road under each
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false }), lampG = new THREE.SphereGeometry(0.28, 8, 6);
  const lamps = new THREE.InstancedMesh(lampG, lampMat, Math.max(1, headPts.length));
  const pool = makePoolTexture(), poolMat = new THREE.MeshBasicMaterial({ map: pool, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffc98a, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), poolG = new THREE.PlaneGeometry(22, 22); poolG.rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(poolG, poolMat, Math.max(1, headPts.length));
  headPts.forEach(([x, y, z], i) => { V.set(x, y, z); M.makeTranslation(V.x, V.y, V.z); lamps.setMatrixAt(i, M); const g2x = T.wx2gx(x), g2y = T.wz2gy(z); M.makeTranslation(x, wy(T.elevAt(g2x, g2y)) + 0.35, z); pools.setMatrixAt(i, M); });
  lamps.count = pools.count = headPts.length; lamps.computeBoundingSphere(); pools.computeBoundingSphere(); pools.renderOrder = 3; group.add(lamps); group.add(pools);
  return {
    group, tiles: tileList, cars: carMeshes, garden, lamps, pools, count: list.length, nCars: cars.length, nLights: headPts.length,
    update(cam, night, detailR) { for (const e of tileList) { const dd = Math.hypot(e.cx - cam.x, e.cz - cam.z), on = dd < detailR + 700; e.det.forEach(m => m.visible = on); }
      lampMat.opacity = clamp(night * 1.4, 0, 1); poolMat.opacity = clamp(night * 0.55, 0, 0.55); lamps.visible = pools.visible = night > 0.02; carMeshes.forEach(m => m.visible = Math.hypot(cam.x - world.controls.target.x, cam.z - world.controls.target.z) < 9000 && cam.y - world.controls.target.y < 7000); }
  };
}
const kindOf = h => h < 0.5 ? 0 : h < 0.82 ? 1 : h < 0.97 ? 2 : 3;
function makePoolTexture() { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.4, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); }

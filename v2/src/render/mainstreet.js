// Jindabyne's main street, drawn on the real Snowy River Avenue and Thredbo Terrace (layout in
// geo/towncentre.js): a wide carriageway with a centre line, parallel parking with marked bays and parked cars,
// stone kerbs, paved footpaths running to the shopfronts, continuous shop awnings with painted fascias and
// shop signs, street trees in grates, benches, bollards, banner poles with the street lights, zebra crossings,
// and a paved town square with a shelter. Display only.
import * as THREE from 'three';
import * as T from '../geo/terrain.js';
import { townCentre, MS } from '../geo/towncentre.js';
import { ArchGeo, lin, shade } from './archgeo.js';
import { plainMaterial } from './materials.js';
import { CarSet, CAR_COLOURS } from './cars.js';
import { makeRng } from '../core/util.js';
import { terrainY } from './estate.js';

const { CELL } = T;
// fictional shop names for the signs
const SHOPS = ['Snowline Bakery', 'Alpine Outfitters', 'Lakeside Café', 'Range Pharmacy', 'Powder Ski & Board', 'Tussock Books', 'High Country Butcher', 'Snowgum Gallery',
  'Summit Coffee', 'Newsagency', 'Mountain Real Estate', 'Bluebird Florist', 'Corner Store', 'Ridge Bike Hire', 'Granite Hardware', 'Pizza & Pasta', 'Trout & Tackle', 'Op Shop',
  'Thai Kitchen', 'Bottle Shop', 'Hair & Beauty', 'Medical Centre', 'Gelato Bar', 'Boot Fitting'];
const FASCIA = [0x2c3e5a, 0x7a2a22, 0x2f5d50, 0x3b3d3f, 0x8a5a2b, 0x5b4a6e, 0x1f4e6b, 0x6b2f3a, 0x445a2a, 0x2e2e2e];
const kindOf = h => h < 0.5 ? 0 : h < 0.82 ? 1 : h < 0.97 ? 2 : 3;

function paverTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d'), r = makeRng(77).next;
  c.fillStyle = '#7b756c'; c.fillRect(0, 0, 256, 256);
  // stretcher-bond clay and concrete pavers, 0.4 x 0.2 m (256 px = 1.6 m)
  for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { const ox = x * 64 + (y % 2) * 32, v = 0.82 + r() * 0.3, warm = r() < 0.35;
    const R = (warm ? 168 : 176) * v, G = (warm ? 150 : 170) * v, B = (warm ? 128 : 160) * v; c.fillStyle = `rgb(${R | 0},${G | 0},${B | 0})`; c.fillRect(ox + 2, y * 32 + 2, 60, 28); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function signAtlas() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; const c = cv.getContext('2d');
  SHOPS.forEach((n, i) => { const x = (i % 2) * 512, y = ((i / 2) | 0) * 84; c.fillStyle = '#' + FASCIA[i % FASCIA.length].toString(16).padStart(6, '0'); c.fillRect(x, y, 512, 84);
    c.fillStyle = i % 3 === 1 ? '#f3d58a' : '#f4efe4'; c.font = `600 ${n.length > 16 ? 40 : 46}px Georgia, 'Times New Roman', serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, x + 256, y + 44); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildMainStreet(world) {
  const P = townCentre(), group = new THREE.Group(), wy = world.wy, q = world.q, hY = (x, y) => terrainY(world, x, y);
  // the carriageway sits just above the old road ribbon (which it replaces) and the terrain
  const roadY = (x, y) => Math.max(hY(x, y) + 0.3, wy(T.elevAt(x, y)) + 1.32);
  const off = (p, o) => [p.x - p.dy * o / CELL, p.y + p.dx * o / CELL];
  // ---- carriageway on the shared road material
  const rp = [], rc = [], ri = [], ra = []; let rv = 0; const asphalt = new THREE.Color(0x4a4845);
  // paving (textured), kerbs and line marking (vertex colour)
  const pp = [], pu = [], pi = []; let pv = 0; const kp = [], kc = [], ki = []; let kv = 0;
  const quadK = (a, b, c, d, col) => { for (const v of [a, b, c, d]) { kp.push(...v); kc.push(...col); } ki.push(kv, kv + 1, kv + 2, kv, kv + 2, kv + 3); kv += 4; };
  const W3 = (gx, gy, y) => [T.gx2wx(gx), y, T.gy2wz(gy)];
  const kerbC = lin(0x9d988f), kerbTop = lin(0xb9b4aa), white = lin(0xe9e7e1), edgeC = lin(0x6f6a62);
  for (const s of P.streets) { const n = s.pts.length;
    s.pts.forEach((p, k) => { for (const sd of [-1, 1]) { const [x, y] = off(p, MS.kerb * sd); rp.push(T.gx2wx(x), roadY(x, y), T.gy2wz(y)); rc.push(asphalt.r, asphalt.g, asphalt.b); ra.push(sd, p.along, 4); }
      if (k) { const o = rv + (k - 1) * 2; ri.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
      // each side: kerb face, kerb top, paving out to the shopfront, and a drop to the ground at its far edge
      p.kY = [-1, 1].map(sd => { const [x, y] = off(p, MS.kerb * sd); return roadY(x, y); }); });
    rv += n * 2;
    for (const [si, sd] of [[0, -1], [1, 1]]) {
      for (let k = 1; k < n; k++) { const a = s.pts[k - 1], b = s.pts[k];
        const A0 = off(a, MS.kerb * sd), B0 = off(b, MS.kerb * sd), A1 = off(a, (MS.kerb + 0.3) * sd), B1 = off(b, (MS.kerb + 0.3) * sd);
        const ya = a.kY[si], yb = b.kY[si], h = 0.16;
        const face = sd > 0 ? [W3(...A0, ya), W3(...A0, ya + h), W3(...B0, yb + h), W3(...B0, yb)] : [W3(...B0, yb), W3(...B0, yb + h), W3(...A0, ya + h), W3(...A0, ya)];
        quadK(...face, kerbC); quadK(...(sd > 0 ? [W3(...A0, ya + h), W3(...A1, ya + h), W3(...B1, yb + h), W3(...B0, yb + h)] : [W3(...B0, yb + h), W3(...B1, yb + h), W3(...A1, ya + h), W3(...A0, ya + h)]), kerbTop);
        // paving: flat across from the kerb, never under the ground
        const ra_ = a.reach[si], rb = b.reach[si], A2 = off(a, ra_ * sd), B2 = off(b, rb * sd);
        const ypa = Math.max(ya + h, hY(...A2) + 0.12), ypb = Math.max(yb + h, hY(...B2) + 0.12);
        const v = [W3(...A1, ya + h), W3(...A2, ypa), W3(...B2, ypb), W3(...B1, yb + h)], uvs = [[a.along, MS.kerb + 0.3], [a.along, ra_], [b.along, rb], [b.along, MS.kerb + 0.3]];
        const ord = sd > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0]; for (const j of ord) { pp.push(...v[j]); pu.push(uvs[j][0] / 1.6, uvs[j][1] / 1.6 * sd); } pi.push(pv, pv + 1, pv + 2, pv, pv + 2, pv + 3); pv += 4;
        const ga = hY(...A2) - 0.3, gb = hY(...B2) - 0.3; if (ypa - ga > 0.35 || ypb - gb > 0.35) quadK(...(sd > 0 ? [W3(...A2, ga), W3(...B2, gb), W3(...B2, ypb), W3(...A2, ypa)] : [W3(...B2, gb), W3(...A2, ga), W3(...A2, ypa), W3(...B2, ypb)]), edgeC);
        // parking lane line along the bays
        const L0 = off(a, (MS.carH + 0.05) * sd), L1 = off(b, (MS.carH + 0.05) * sd), L2 = off(b, (MS.carH + 0.17) * sd), L3 = off(a, (MS.carH + 0.17) * sd);
        const yl = (pt) => roadY(...pt) + 0.03; quadK(...(sd > 0 ? [W3(...L0, yl(L0)), W3(...L3, yl(L3)), W3(...L2, yl(L2)), W3(...L1, yl(L1))] : [W3(...L1, yl(L1)), W3(...L2, yl(L2)), W3(...L3, yl(L3)), W3(...L0, yl(L0))]), white);
      } }
  }
  // bay end marks (short ticks across the parking lane)
  for (const b of P.bays) for (const e of [-3.1, 3.1]) { const cx = b.gx + b.dx * e / CELL, cy = b.gy + b.dy * e / CELL, nx = -b.dy * b.sd, ny = b.dx * b.sd;
    const pts = [[-0.08, -1.1], [0.08, -1.1], [0.08, 1.1], [-0.08, 1.1]].map(([u, v]) => { const gx = cx + (b.dx * u + nx * v) / CELL, gy = cy + (b.dy * u + ny * v) / CELL; return W3(gx, gy, roadY(gx, gy) + 0.03); });
    quadK(...(b.sd > 0 ? pts : [pts[3], pts[2], pts[1], pts[0]]), white); }
  // zebra crossings: white bars along the traffic, across the full carriageway
  for (const c of P.crossings) for (let o = -MS.kerb + 0.6; o < MS.kerb - 0.4; o += 1.1) { const nx = -c.dy, ny = c.dx;
    const pts = [[-1.6, o], [1.6, o], [1.6, o + 0.55], [-1.6, o + 0.55]].map(([u, v]) => { const gx = c.gx + (c.dx * u + nx * v) / CELL, gy = c.gy + (c.dy * u + ny * v) / CELL; return W3(gx, gy, roadY(gx, gy) + 0.035); });
    quadK(pts[0], pts[3], pts[2], pts[1], white); }
  const road = new THREE.BufferGeometry(); road.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); road.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); road.setAttribute('rd', new THREE.Float32BufferAttribute(ra, 3)); road.setIndex(ri); road.computeVertexNormals();
  const rm = new THREE.Mesh(road, world.roads.material); rm.receiveShadow = true; group.add(rm);
  const pav = new THREE.BufferGeometry(); pav.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pav.setAttribute('uv', new THREE.Float32BufferAttribute(pu, 2)); pav.setIndex(pi); pav.computeVertexNormals();
  const pm = new THREE.Mesh(pav, new THREE.MeshStandardMaterial({ map: paverTexture(), roughness: 0.88, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); pm.receiveShadow = true; group.add(pm);
  const kg = new THREE.BufferGeometry(); kg.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3)); kg.setAttribute('color', new THREE.Float32BufferAttribute(kc, 3)); kg.setIndex(ki); kg.computeVertexNormals();
  const km = new THREE.Mesh(kg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); km.receiveShadow = true; group.add(km);

  // ---- street furniture, awnings and signs
  const G = new ArchGeo(), r = makeRng(5150).next, heads = [], signs = [];
  const pavY = (gx, gy, s, p, si) => Math.max(p.kY[si] + 0.16, hY(gx, gy) + 0.12);
  for (const s of P.streets) for (const [si, sd] of [[0, -1], [1, 1]]) {
    // shopfront runs: where a building comes to the paving, a cantilevered awning with a fascia, split into shops
    let run = null; const runs = [];
    s.pts.forEach((p, k) => { const front = p.reach[si] < MS.path - 0.6; if (front && !run) runs.push(run = { k0: k, k1: k }); else if (front) run.k1 = k; else run = null; });
    for (const rn of runs) { if (rn.k1 - rn.k0 < 3) continue;
      let k = rn.k0; while (k < rn.k1) { const len = 3 + ((r() * 3) | 0), k2 = Math.min(rn.k1, k + len), shop = (r() * SHOPS.length) | 0, fc = lin(FASCIA[shop % FASCIA.length]);
        for (let j = k; j < k2; j++) { const a = s.pts[j], b = s.pts[j + 1], dA = a.reach[si] - 0.15, dB = b.reach[si] - 0.15, depth = 2.8;
          const A = off(a, dA * sd), B = off(b, dB * sd), A2 = off(a, (dA - depth) * sd), B2 = off(b, (dB - depth) * sd);
          const ya = pavY(...A, s, a, si) + 3.1, yb = pavY(...B, s, b, si) + 3.1, yy = Math.max(ya, yb);
          // awning slab, its fascia, and a soffit
          G.frame(0, 0, 0, 0, 0);
          const v = [W3(...A, yy), W3(...B, yy), W3(...B2, yy), W3(...A2, yy)]; G.quad(sd > 0 ? v : [v[1], v[0], v[3], v[2]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], lin(0x3b3d3f), [0]);
          G.quad(sd > 0 ? [v[3], v[2], v[1], v[0]] : [v[2], v[3], v[0], v[1]], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], lin(0xd8d3c6), [0]);
          const f = [W3(...A2, yy - 0.42), W3(...B2, yy - 0.42), W3(...B2, yy + 0.08), W3(...A2, yy + 0.08)]; G.quad(sd < 0 ? f : [f[1], f[0], f[3], f[2]], [a.dy * sd, 0, -a.dx * sd], [[0, 0], [1, 0], [1, 1], [0, 1]], fc, [0]);
          const sh = shade(fc, 0.75), e1 = W3(...A2, yy - 0.42), e2 = W3(...A2, yy + 0.08);
          if (j === k) G.quad(sd > 0 ? [W3(...A, yy - 0.42), e1, e2, W3(...A, yy + 0.08)] : [e1, W3(...A, yy - 0.42), W3(...A, yy + 0.08), e2], [-a.dx, 0, -a.dy], [[0, 0], [1, 0], [1, 1], [0, 1]], sh, [0]); }
        // the shop's sign board on the wall above the awning
        const a = s.pts[k], b = s.pts[k2], m = s.pts[(k + k2) >> 1], dM = Math.min(a.reach[si], m.reach[si], b.reach[si]) - 0.12;
        signs.push({ a: off(a, dM * sd), b: off(b, dM * sd), y: pavY(...off(m, dM * sd), s, m, si) + 3.45, shop, sd });
        k = k2; } }
    // street lights with banners on the kerb every 28 m, alternating colours
    let side = 0; for (let a = 10; a < s.len - 6; a += 28) { const p = s.pts[Math.max(0, s.pts.findIndex(q => q.along >= a))]; if (P.mouths.some(([x, y]) => Math.hypot(x - p.x, y - p.y) * CELL < 8)) continue;
      const [gx, gy] = off(p, (MS.kerb + 0.55) * sd), y0 = pavY(gx, gy, s, p, si), ang = Math.atan2(-p.dx * sd, p.dy * sd); side++; // the arm reaches over the road
      const wx = T.gx2wx(gx), wz = T.gy2wz(gy); G.frame(wx, 0, wz, ang, 0); G.cyl(0, 0, y0 - 0.2, y0 + 7.4, 0.085, lin(0x2f3133), [0], 8, false);
      G.box(-0.05, 1.5, y0 + 7.2, y0 + 7.3, -0.05, 0.05, lin(0x2f3133), [0], 'XxZzYy'); G.box(1.15, 1.75, y0 + 7.05, y0 + 7.22, -0.15, 0.15, lin(0x2f3133), [0], 'XxZzYy');
      heads.push([wx + Math.cos(ang) * 1.45, y0 + 7.0, wz + Math.sin(ang) * 1.45]);
      // two banners on arms, facing along the street
      const bc = [lin(0x1f4e79), lin(0xe8e4d8), lin(0x2f6b4f)][side % 3]; G.box(-0.04, 0.75, y0 + 5.7, y0 + 5.76, -0.03, 0.03, lin(0x2f3133), [0], 'XxZzYy'); G.box(-0.04, 0.75, y0 + 3.9, y0 + 3.96, -0.03, 0.03, lin(0x2f3133), [0], 'XxZzYy');
      G.box(0.1, 0.72, y0 + 3.95, y0 + 5.7, -0.012, 0.012, bc, [0], 'XxZzY'); G.box(0.1, 0.72, y0 + 4.5, y0 + 4.85, -0.016, 0.016, lin(0xf2c14e), [0], 'Zz'); }
  }
  // tree grates, benches and bollards
  for (const [gx, gy] of P.trees) { const y = hY(gx, gy); G.frame(T.gx2wx(gx), 0, T.gy2wz(gy), 0, 0); const yt = Math.max(y + 0.3, wy(T.elevAt(gx, gy)) + 1.48); G.box(-0.8, 0.8, yt - 0.3, yt + 0.03, -0.8, 0.8, lin(0x2a2826), [0], 'XxZzY'); }
  for (const b of P.benches) { const y = Math.max(hY(b.gx, b.gy) + 0.12, wy(T.elevAt(b.gx, b.gy)) + 1.48); G.frame(T.gx2wx(b.gx), 0, T.gy2wz(b.gy), b.ang, 0);
    for (const x of [-0.75, 0.75]) G.box(x - 0.04, x + 0.04, y, y + 0.45, -0.22, 0.22, lin(0x2f3133), [0]);
    G.box(-0.95, 0.95, y + 0.42, y + 0.47, -0.24, 0.24, lin(0x8a6440), [0]); const z0 = 0.22 * b.sd, z1 = 0.27 * b.sd; G.box(-0.95, 0.95, y + 0.55, y + 0.85, Math.min(z0, z1), Math.max(z0, z1), lin(0x7a5636), [0]); } // back rest on the side away from the road
  // ---- a paved town square with a timber shelter, beside the main street where the ground is free
  const sq = findSquare(P, hY); if (sq) { const { gx, gy, ang, size } = sq, y = sq.y;
    const c = Math.cos(ang), s = Math.sin(ang), toG = (lx, lz) => [gx + (lx * c - lz * s) / CELL, gy + (lx * s + lz * c) / CELL], h2 = size / 2;
    const vv = [[-h2, -h2], [h2, -h2], [h2, h2], [-h2, h2]].map(([x, z]) => W3(...toG(x, z), y));
    const sqG = new THREE.BufferGeometry(); sqG.setAttribute('position', new THREE.Float32BufferAttribute(vv.flat(), 3)); sqG.setAttribute('uv', new THREE.Float32BufferAttribute([-h2, -h2, h2, -h2, h2, h2, -h2, h2].map(v => v / 1.6), 2));
    sqG.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); sqG.setIndex([0, 3, 2, 0, 2, 1]);
    const sqM = new THREE.Mesh(sqG, pm.material); sqM.receiveShadow = true; group.add(sqM);
    // edging and a plinth on the low side, so the square sits level on the slope
    G.frame(T.gx2wx(gx), 0, T.gy2wz(gy), ang, 0); G.box(-h2, h2, Math.min(...vv.map(v => hY(T.wx2gx(v[0]), T.wz2gy(v[2])))) - 0.4, y - 0.02, -h2, h2, lin(0x8b8478), [0], 'XxZz');
    // shelter: four timber posts, a steel skillion roof
    for (const [x, z] of [[-3.5, -2.5], [3.5, -2.5], [-3.5, 2.5], [3.5, 2.5]]) G.box(x - 0.13, x + 0.13, y, y + 3.2 + (z > 0 ? 0.4 : 0), z - 0.13, z + 0.13, lin(0x6e5034), [0]);
    G.box(-4.4, 4.4, y + 3.3, y + 3.45, -3.4, 3.4, lin(0x3a3f42), [0]); G.box(-4.5, 4.5, y + 3.18, y + 3.3, -3.5, -3.3, lin(0x2f3133), [0]);
    for (const [x, z] of [[-6.5, -6.5], [6.5, -6.5], [-6.5, 6.5], [6.5, 6.5]]) { const [tx, ty] = toG(x, z); world.town?.garden.push([tx, ty, 3, 0.55]); G.frame(T.gx2wx(tx), 0, T.gy2wz(ty), 0, 0); G.box(-0.9, 0.9, y - 0.3, y + 0.45, -0.9, 0.9, lin(0x8b8478), [0]); }
    P.square = sq; }
  const g = G.geometry(); if (g) { const pm2 = plainMaterial(); pm2.side = THREE.DoubleSide; const m = new THREE.Mesh(g, pm2); m.castShadow = q !== 'low'; m.receiveShadow = true; group.add(m); }
  // shop signs: one textured mesh from the atlas
  const sp = [], su = [], si2 = []; let sv = 0; const rows = Math.ceil(SHOPS.length / 2);
  for (const sg of signs) { const [ax, ay] = sg.a, [bx, by] = sg.b, len = Math.hypot(bx - ax, by - ay) * CELL; if (len < 3) continue; const sh = Math.min(len - 1, 6.5) / len / 2, mx = (ax + bx) / 2, my = (ay + by) / 2;
    const A = [mx + (ax - mx) * sh * 2, my + (ay - my) * sh * 2], B = [mx + (bx - mx) * sh * 2, my + (by - my) * sh * 2];
    const u0 = (sg.shop % 2) * 0.5, v0 = 1 - (((sg.shop / 2) | 0) * 84) / 1024, v1 = v0 - 84 / 1024, y0 = sg.y, y1 = sg.y + 0.75;
    const verts = sg.sd > 0 ? [[B, y0, u0, v1], [A, y0, u0 + 0.5, v1], [A, y1, u0 + 0.5, v0], [B, y1, u0, v0]] : [[A, y0, u0, v1], [B, y0, u0 + 0.5, v1], [B, y1, u0 + 0.5, v0], [A, y1, u0, v0]];
    for (const [pt, yy, u, v] of verts) { sp.push(...W3(...pt, yy)); su.push(u, v); } si2.push(sv, sv + 1, sv + 2, sv, sv + 2, sv + 3); sv += 4; }
  void rows;
  if (sv) { const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sgeo.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); sgeo.setIndex(si2); sgeo.computeVertexNormals();
    const tex = signAtlas(); const sm = new THREE.Mesh(sgeo, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0x000000, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); group.add(sm); group.userData.signMat = sm.material; }
  // parked cars in the bays, on the street surface
  const caps = [0, 0, 0, 0]; for (const c of P.cars) caps[kindOf(c[2])]++;
  const cars = new CarSet(group, caps, { shadow: q === 'high', near: q === 'low' ? 200 : 320 }); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  for (const [[a, b], yaw, h] of P.cars) { V.set(T.gx2wx(a), roadY(a, b) + 0.02, T.gy2wz(b)); Q.setFromAxisAngle(up, -yaw); M.compose(V, Q, S1); col.setHex(CAR_COLOURS[(h * 997 | 0) % CAR_COLOURS.length]); cars.add(kindOf(h), M, col); }
  // lamp heads glow with the town's
  const lm = world.town?.lamps?.material; if (lm && heads.length) { const im = new THREE.InstancedMesh(world.town.lamps.geometry, lm, heads.length), M2 = new THREE.Matrix4(); heads.forEach(([x, y, z], i) => { M2.makeTranslation(x, y, z); im.setMatrixAt(i, M2); }); im.computeBoundingSphere(); group.add(im); }
  world.town?.garden.push(...P.trees); // street trees grow with the town's garden trees (trees.js)
  world.scene.add(group);
  return { group, cars, nCars: P.cars.length, nShops: signs.length,
    // once the grass and the estate exist: keep grass and stray trees off the street, the paving and the square
    settle() { const e = world.estate; for (const s of P.streets) s.pts.forEach((p, k) => { world.grass?.block?.(p.x, p.y, Math.max(...p.reach)); if (k % 3 === 0) e?.clearAt(p.x, p.y, MS.kerb - 0.4); });
      if (P.square) { world.grass?.block?.(P.square.gx, P.square.gy, P.square.size * 0.75); e?.clearAt(P.square.gx, P.square.gy, 4.5); } world.grass?.refreshMask?.(); },
    update(cam, night) { const show = Math.hypot(cam.x - world.controls.target.x, cam.z - world.controls.target.z) < 6000 && cam.y - world.controls.target.y < 5000; cars.setVisible(show); if (show) cars.maybeSync(cam);
      const sm = group.userData.signMat; if (sm) sm.emissive.setScalar(night * 0.5); } };
}

// the flattest building-free 24 m square that touches the main street's paving
function findSquare(P, hY) {
  let best = null; const size = 22;
  for (const s of P.streets) for (const [si, sd] of [[0, -1], [1, 1]]) for (let k = 4; k < s.pts.length - 4; k += 2) { const p = s.pts[k]; if (p.reach[si] < MS.path - 0.2) continue;
    const o = (MS.path + size / 2 - 0.5) / CELL, gx = p.x - p.dy * o * sd, gy = p.y + p.dx * o * sd, ang = Math.atan2(p.dy, p.dx);
    let ok = true, hs = []; for (let u = -size / 2; u <= size / 2 && ok; u += 2) for (let v = -size / 2; v <= size / 2 && ok; v += 2) { const x = gx + (u * p.dx - v * p.dy) / CELL, y = gy + (u * p.dy + v * p.dx) / CELL;
      if (blocked(x, y)) ok = false; hs.push(hY(x, y)); }
    if (!ok) continue; const lo = Math.min(...hs), hi = Math.max(...hs), score = hi - lo + Math.hypot(gx - 268.6, gy - 402.6) * 0.05;
    if (hi - lo < 3.5 && (!best || score < best.score)) best = { gx, gy, ang, size, y: hi + 0.15, score }; }
  return best;
}
function blocked(gx, gy) {
  for (const b of T.BUILDINGS) { const dx = (gx - b[0]) * CELL, dy = (gy - b[1]) * CELL; if (Math.abs(dx) > 60 || Math.abs(dy) > 60) continue; const c = Math.cos(b[4]), s = Math.sin(b[4]), u = dx * c + dy * s, v = -dx * s + dy * c; if (Math.abs(u) <= b[2] / 2 + 1.5 && Math.abs(v) <= b[3] / 2 + 1.5) return true; }
  for (const rd of T.ROADS) { const p = rd.p; for (let k = 0; k + 3 < p.length; k += 2) { const ax = p[k], ay = p[k + 1], bx = p[k + 2], by = p[k + 3], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((gx - ax) * dx + (gy - ay) * dy) / L)); if (Math.hypot(gx - ax - dx * t, gy - ay - dy * t) * CELL < 5) return true; } }
  return false;
}

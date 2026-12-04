// The Mountainside estate on the ground: once Harry owns a stage, its streets go in (sealed, with kerb and gutter,
// concrete footpaths and street lights), its lots are cut as level pads with survey pegs, and an entry wall with
// the estate's name stands at the Barry Way junction. Built lots get a driveway and boundary fences; the houses
// themselves are the player's properties (buildings.js). Everything follows the plan in geo/estate.js, which
// the simulation also uses, so a house always sits on its lot. Display only.
import * as THREE from 'three';
import * as T from '../geo/terrain.js';
import { estatePlan, STAGE1, STAGE2 } from '../geo/estate.js';
import { ArchGeo, lin, shade } from './archgeo.js';
import { plainMaterial } from './materials.js';

const { W, H, CELL } = T;
const STREET_W = { spine: 8, street: 7 }, PATH_W = 1.5, KERB = 0.15;

// ground height exactly on the terrain mesh's triangles (the same split as THREE.PlaneGeometry)
export function terrainY(w, gx, gy) {
  const p = w.tGeo.attributes.position, step = w.q === 'low' ? 2 : 1, tw = w.tW, th = w.tH;
  const fx0 = (gx - 0.5) / step, fy0 = (gy - 0.5) / step, cx = Math.max(0, Math.min(tw - 2, Math.floor(fx0))), cy = Math.max(0, Math.min(th - 2, Math.floor(fy0))), fx = fx0 - cx, fy = fy0 - cy;
  const Y = (x, y) => p.getY(y * tw + x), ha = Y(cx, cy), hb = Y(cx, cy + 1), hc = Y(cx + 1, cy + 1), hd = Y(cx + 1, cy);
  return fx + fy < 1 ? ha + (hd - ha) * fx + (hb - ha) * fy : hc + (hb - hc) * (1 - fx) + (hd - hc) * (1 - fy);
}

export class Estate {
  constructor(world) {
    this.world = world; this.plan = estatePlan(); this.key = ''; this.group = new THREE.Group(); world.scene.add(this.group);
    this.cleared = new Map();
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.arch = plainMaterial();
  }
  hY(gx, gy) { return terrainY(this.world, gx, gy); }
  // which parts are built: stage 1 when its site is owned, the rest when stages 2 to 4 are
  sync(S) {
    const s1 = !!S.sites?.[STAGE1.id]?.owned, s2 = !!S.sites?.[STAGE2.id]?.owned;
    const built = new Set(), busy = new Set();
    if (s1 || s2) for (const l of this.plan.lots) for (const p of S.props) if ((p.owner === 'player' || p.projId) && Math.abs(p.gx - l.gx) < 0.3 && Math.abs(p.gy - l.gy) < 0.3) { (p.status === 'construction' ? busy : built).add(l.no); break; }
    const key = `${s1}|${s2}|${[...built].join(',')}|${[...busy].join(',')}`; if (key === this.key) return; this.key = key;
    this.clear(); if (!s1 && !s2) return;
    const lots = this.plan.lots.filter(l => (l.site === STAGE1.id && s1) || (l.site === STAGE2.id && s2));
    const names = new Set(lots.map(l => l.street));
    // stage 1 alone: the spine only as far as its last lot, plus the side streets that serve it
    const s1x = Math.min(...this.plan.lots.filter(l => l.site === STAGE1.id).map(l => l.fx)) - 0.5;
    const streets = this.plan.streets.filter(s => s.kind === 'spine' || names.has(s.name)).map(s => s.kind === 'spine' && !s2 ? { ...s, pts: s.pts.filter(p => p[0] >= s1x) } : s).filter(s => s.pts.length > 1);
    this.build(streets, lots, built, busy);
  }
  clear() { for (const o of [...this.group.children]) { this.group.remove(o); if (o !== this.lampMesh) o.geometry?.dispose(); } this.lampMesh = null; }
  build(streets, lots, built, busy) {
    const w = this.world, hY = (x, y) => this.hY(x, y);
    // ---- streets: sealed carriageway on the shared road material (centre line on the spine, gutters on both)
    const rp = [], rc = [], ri = [], ra = []; let rv = 0; const asphalt = new THREE.Color(0x4f4d49);
    const sp = [], sc = [], si = []; let sv = 0;
    const strip = (pts, a0, a1, y0, y1, col, vary) => { // a quad strip offset a0..a1 m from a centre line, heights above ground y0/y1
      const n = pts.length; for (let k = 0; k < n; k++) { const [x, y, dx, dy] = pts[k];
        for (const [a, yy] of [[a0, y0], [a1, y1]]) { const px = x - dy * a / CELL, py = y + dx * a / CELL; sp.push(T.gx2wx(px), hY(px, py) + yy, T.gy2wz(py)); const v = vary ? 0.93 + 0.14 * Math.abs(Math.sin(px * 91.7 + py * 37.3)) : 1; sc.push(col[0] * v, col[1] * v, col[2] * v); }
        if (k) { const o = sv + (k - 1) * 2; si.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
      sv += n * 2; };
    const conc = lin(0xb4afa4), kerbC = lin(0xa7a296), lights = new ArchGeo(), heads = [];
    for (const s of streets) {
      const dense = []; for (let k = 0; k + 1 < s.pts.length; k++) { const [x0, y0] = s.pts[k], [x1, y1] = s.pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * CELL / 4)); for (let j = 0; j < n; j++) dense.push([x0 + (x1 - x0) * j / n, y0 + (y1 - y0) * j / n]); }
      dense.push(s.pts[s.pts.length - 1]);
      // a turning head at the end of each side street
      const pts = dense.map((p, k) => { const a = dense[Math.max(0, k - 1)], b = dense[Math.min(dense.length - 1, k + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0], p[1], (b[0] - a[0]) / L, (b[1] - a[1]) / L]; });
      const hw = STREET_W[s.kind] / 2, kind = s.kind === 'spine' ? 4 : 5; let along = 0;
      pts.forEach(([x, y, dx, dy], k) => { if (k) along += Math.hypot(x - pts[k - 1][0], y - pts[k - 1][1]) * CELL;
        for (const sd of [-1, 1]) { const px = x - dy * hw * sd / CELL, py = y + dx * hw * sd / CELL; rp.push(T.gx2wx(px), hY(px, py) + 0.3, T.gy2wz(py)); rc.push(asphalt.r, asphalt.g, asphalt.b); ra.push(sd, along, kind); }
        if (k) { const o = rv + (k - 1) * 2; ri.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } });
      rv += pts.length * 2;
      for (const sd of [-1, 1]) { // kerb face, then the footpath, then a strip of nature strip edge
        strip(pts, sd * hw, sd * hw, 0.3, 0.3 + KERB, kerbC, false);
        strip(pts, sd * hw, sd * (hw + 0.25), 0.3 + KERB, 0.3 + KERB, kerbC, false);
        strip(pts, sd * (hw + 1.2), sd * (hw + 1.2 + PATH_W), 0.3 + KERB * 0.6, 0.3 + KERB * 0.6, conc, true); }
      // street lights every ~45 m, alternating sides, on the nature strip
      let side = 1, next = 18, run = 0;
      for (let k = 1; k < pts.length; k++) { run += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]) * CELL; if (run < next) continue; next += 45; side = -side;
        const [x, y, dx, dy] = pts[k], off = (hw + 0.7) / CELL, px = x - dy * off * side, py = y + dx * off * side, g0 = hY(px, py), wx = T.gx2wx(px), wz = T.gy2wz(py);
        const A = Math.atan2(-dx * side, dy * side); // the arm reaches out over the road
        lights.frame(wx, 0, wz, A, 0); lights.cyl(0, 0, g0 - 0.3, g0 + 6.5, 0.08, lin(0x8a8d90), [0], 6, false);
        lights.box(-0.05, 1.4, g0 + 6.3, g0 + 6.42, -0.05, 0.05, lin(0x8a8d90), [0], 'XxZzYy'); lights.box(1.05, 1.7, g0 + 6.18, g0 + 6.34, -0.14, 0.14, lin(0x55585c), [0], 'XxZzYy');
        heads.push([wx + Math.cos(A) * 1.4, g0 + 6.15, wz + Math.sin(A) * 1.4]); }
      this.clearAlong(dense, hw + 6);
    }
    if (rv) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); g.setAttribute('rd', new THREE.Float32BufferAttribute(ra, 3)); g.setIndex(ri); g.computeVertexNormals();
      const m = new THREE.Mesh(g, w.roads.material); m.receiveShadow = true; this.group.add(m); }
    // ---- lots: a level pad of scraped earth with survey pegs while empty; driveway, fences and lawn once built
    const pad = lin(0x8d775c), padDark = lin(0x6f5c47), lawn = lin(0x5f7038), drive = lin(0xa9a498), deco = new ArchGeo();
    const pp = [], pc = [], pi = []; let pv = 0;
    const patch = (cx, cy, ang, x0, x1, z0, z1, yOff, col, nx, nz, vary) => { // a ground-hugging rectangle in a lot's frame (metres)
      const c = Math.cos(ang), s = Math.sin(ang);
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const lx = x0 + (x1 - x0) * i / nx, lz = z0 + (z1 - z0) * j / nz, gx = cx + (lx * c + lz * s) / CELL, gy = cy + (-lx * s + lz * c) / CELL;
        pp.push(T.gx2wx(gx), hY(gx, gy) + yOff, T.gy2wz(gy)); const v = vary ? 0.85 + 0.3 * Math.abs(Math.sin(gx * 53.1 + gy * 71.7) * Math.cos(gx * 17.3 - gy * 29.9)) : 1; pc.push(col[0] * v, col[1] * v, col[2] * v); }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const o = pv + j * (nx + 1) + i; pi.push(o, o + nx + 1, o + 1, o + 1, o + nx + 1, o + nx + 2); }
      pv += (nx + 1) * (nz + 1); };
    for (const l of lots) {
      // lot frame: z runs from the street (front boundary at z = -9) to the back (z = +11); x along the frontage
      const ang = l.rot, isBuilt = built.has(l.no), isBusy = busy.has(l.no), cx = l.gx, cy = l.gy, fw = 10.5;
      const toG = (lx, lz) => { const c = Math.cos(ang), s = Math.sin(ang); return [cx + (lx * c + lz * s) / CELL, cy + (-lx * s + lz * c) / CELL]; };
      if (!isBuilt && !isBusy) { patch(cx, cy, ang, -fw + 1, fw - 1, -7.5, 9.5, 0.12, pad, 5, 5, true); patch(cx, cy, ang, -fw + 0.2, fw - 0.2, -8.4, 10.4, 0.06, padDark, 5, 5, true);
        for (const [px, pz] of [[-fw, -9], [fw, -9], [-fw, 11], [fw, 11]]) { const [gx, gy] = toG(px, pz), g0 = hY(gx, gy); deco.frame(T.gx2wx(gx), 0, T.gy2wz(gy), 0, 0); deco.post(0, 0, g0 - 0.1, g0 + 0.75, 0.035, lin(0xd9c9a4)); deco.box(-0.045, 0.045, g0 + 0.62, g0 + 0.78, -0.045, 0.045, lin(0xe8417c), [0], 'XxZzY'); } }
      else { if (isBusy) patch(cx, cy, ang, -fw - 1.2, fw + 1.2, -9.6, 11.6, 0.07, lin(0x6a4a33), 7, 7, true); /* a lot being built on: churned, darker earth out past the pegs */
        patch(cx, cy, ang, -2.2 + 4.5, 2.2 + 4.5, -13.2, -6, 0.32, drive, 1, 3, true);
        if (isBuilt) { patch(cx, cy, ang, -fw + 0.3, fw - 0.3, -8.8, 10.8, 0.05, lawn, 4, 4, true);
          // paling fences on the sides and back
          const fc = lin([0x6b5a48, 0x7a6a58, 0x55606a][l.no % 3]);
          for (const [a, b] of [[[-fw, -3], [-fw, 11]], [[-fw, 11], [fw, 11]], [[fw, 11], [fw, -3]]]) { const [g1x, g1y] = toG(...a), [g2x, g2y] = toG(...b), n = Math.max(1, Math.round(Math.hypot(g2x - g1x, g2y - g1y) * CELL / 2.4));
            for (let k = 0; k < n; k++) { const ux = g1x + (g2x - g1x) * (k + 0.5) / n, uy = g1y + (g2y - g1y) * (k + 0.5) / n, g0 = hY(ux, uy), ex = (g2x - g1x) * CELL / n, ez = (g2y - g1y) * CELL / n, A = Math.atan2(ez, ex), L = Math.hypot(ex, ez);
              deco.frame(T.gx2wx(ux), 0, T.gy2wz(uy), A, 0); deco.box(-L / 2, L / 2, g0 - 0.2, g0 + 1.75, -0.03, 0.03, fc, [0], 'XxZzY'); } }
          // letterbox at the front
          const [lbx, lby] = toG(1.6, -8.6), g0 = hY(lbx, lby); deco.frame(T.gx2wx(lbx), 0, T.gy2wz(lby), -ang, 0); deco.post(0, 0, g0 - 0.1, g0 + 1, 0.04, lin(0x4b4b4b)); deco.box(-0.2, 0.2, g0 + 0.95, g0 + 1.25, -0.15, 0.15, lin(0xb8402e), [0], 'XxZzY'); } }
      this.clearAt(cx, cy, 17);
    }
    if (pv) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3)); g.setIndex(pi); g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; this.group.add(m); }
    if (sv) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3)); g.setIndex(si); g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; this.group.add(m); }
    this.entrySign(deco);
    for (const ag of [lights, deco]) { const g = ag.geometry(); if (g) { const m = new THREE.Mesh(g, this.arch); m.castShadow = w.q === 'high'; m.receiveShadow = true; this.group.add(m); } }
    // lamp heads glow at night (the town's lamp material, so they switch on with the rest)
    const lm = w.town?.lamps?.material; if (lm && heads.length) { const im = new THREE.InstancedMesh(w.town.lamps.geometry, lm, heads.length), M = new THREE.Matrix4(); heads.forEach(([x, y, z], i) => { M.makeTranslation(x, y, z); im.setMatrixAt(i, M); }); im.computeBoundingSphere(); this.group.add(im); this.lampMesh = im; }
    this.group.add(this.signMesh);
    w.grass?.refreshMask?.();
  }
  // the estate's entry wall at Barry Way: dry-stone wall with the name on a timber board
  entrySign(g) {
    const P = this.plan, s = P.streets[0].pts, [x0, y0] = s[0], [x1, y1] = s[3], L = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / L, dy = (y1 - y0) / L;
    const off = 13 / CELL, px = x0 + dx * 0.55 - dy * off, py = y0 + dy * 0.55 + dx * off, g0 = this.hY(px, py), wx = T.gx2wx(px), wz = T.gy2wz(py);
    const A = Math.atan2(dx, -dy); // the wall stands across the verge, its board facing Barry Way
    const stone = lin(0x8b8478), cap = lin(0x6f695f), timber = lin(0x6b4a30);
    g.frame(wx, 0, wz, A, 0);
    g.box(-4.2, 4.2, g0 - 0.4, g0 + 1.5, -0.35, 0.35, stone); g.box(-4.4, 4.4, g0 + 1.5, g0 + 1.65, -0.42, 0.42, cap);
    g.box(-4.9, -4.2, g0 - 0.4, g0 + 2.0, -0.42, 0.42, shade(stone, 0.92)); g.box(4.2, 4.9, g0 - 0.4, g0 + 2.0, -0.42, 0.42, shade(stone, 0.92));
    g.box(-3.3, 3.3, g0 + 0.45, g0 + 1.3, 0.35, 0.42, timber);
    // the lettering, on its own small textured plane
    if (!this.signTex) { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64; const c = cv.getContext('2d'); c.fillStyle = '#5a3d27'; c.fillRect(0, 0, 512, 64);
      c.fillStyle = '#efe6d2'; c.font = '600 40px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('M O U N T A I N S I D E', 256, 34); this.signTex = new THREE.CanvasTexture(cv); this.signTex.colorSpace = THREE.SRGBColorSpace; this.signTex.anisotropy = 4; }
    const pg = new THREE.PlaneGeometry(6.4, 0.8); const m = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: this.signTex, roughness: 0.8 }));
    m.position.set(wx - 0.43 * dx, g0 + 0.875, wz - 0.43 * dy); m.rotation.y = Math.atan2(-dx, -dy); this.signMesh = m;
    this.signAt = { wx, wz, y: g0 };
  }
  clearAt(gx, gy, r) { const k = `${gx.toFixed(2)},${gy.toFixed(2)},${r}`; if (this.cleared.has(k)) return; this.cleared.set(k, [gx, gy, r]); this.apply(gx, gy, r); }
  // paddock trees arrive with the imagery, after the first sync: clear them again where the estate is built
  reapply() { for (const a of this.cleared.values()) this.apply(...a); this.world.grass?.refreshMask?.(); }
  apply(gx, gy, r) { const w = this.world, x = T.gx2wx(gx), z = T.gy2wz(gy);
    w.forest?.clearAround(x, z, r); w.paddockTrees?.clearAround(x, z, r); w.rocks?.clearAround(x, z, r); w.grass?.block?.(gx, gy, r); }
  clearAlong(pts, r) { for (let k = 0; k < pts.length; k += 2) this.clearAt(pts[k][0], pts[k][1], r); }
}

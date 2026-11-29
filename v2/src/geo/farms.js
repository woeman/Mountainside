// The farms around Jindabyne: grazing properties and a few mixed farms on the open, gentle pasture country of the
// Monaro (east and south-east of the lake, along the Barry Way and the Thredbo valley), where the satellite image
// shows paddocks. Worked out from the terrain, land cover and roads: a holding sits on a block of open, gentle
// grassland away from the town and the game's development sites, its homestead yard near a road, and its land is
// cut into fenced paddocks on a slightly irregular grid turned to line up with the road. Each paddock is a crop
// (wheat, barley, oats, canola, lucerne, fallow or cut hay) or a grazing paddock with cattle or sheep. The farms
// and their names are the game's own; the layout is deterministic so every run looks the same. Display only:
// the simulation never reads it.
import * as T from './terrain.js';
import { SITES } from '../sim/catalog.js';
import { makeRng, clamp } from '../core/util.js';

const { W, H } = T;
export const CROPS = ['pasture', 'wheat', 'barley', 'oats', 'canola', 'lucerne', 'fallow', 'hay', 'stubble'];
export const CROP_ID = Object.fromEntries(CROPS.map((c, i) => [c, i]));
const NAMES = ['Glenroy', 'Wollondibby', 'Bundara', 'Merrigang', 'Coolamatong', 'Boloco', 'Kara Creek', 'Ingebyra', 'Woodbine', 'Rocky Plain', 'Bilbo Flat', 'Myack', 'Carinya', 'Tara Downs', 'Gungarlin', 'Snowy Vale', 'Hill Station', 'Paupong', 'Grosses Plain', 'Beloka', 'Numbla', 'Avonside Park', 'Mowamba', 'Willow Bend'];

let PLAN = null;
const segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, t = clamp(((px - ax) * dx + (py - ay) * dy) / L, 0, 1); return Math.hypot(px - ax - dx * t, py - ay - dy * t); };

// open gentle pasture, not in town, not on a road, a building or a game site
function makeGood() {
  const N = W * H, ok = new Uint8Array(N), dense = new Uint16Array(N);
  // buildings within ~250 m: town and village blocks are not farmland
  const R = 8; for (const b of T.BUILDINGS) { const x0 = b[0] | 0, y0 = b[1] | 0; for (let y = Math.max(0, y0 - R); y <= Math.min(H - 1, y0 + R); y++) for (let x = Math.max(0, x0 - R); x <= Math.min(W - 1, x0 + R); x++) dense[y * W + x]++; }
  const siteD = (x, y) => { let m = 1e9; for (const s of SITES) m = Math.min(m, Math.hypot(x - s.x, y - s.y) - s.r); return m; };
  const towns = T.PLACES.filter(p => ['Jindabyne', 'East Jindabyne', 'Tyrolean', 'Kalkite'].includes(p.n));
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { const i = y * W + x, l = T.lc[i];
    if (T.water[i] || !(l === 30 || l === 40) || T.slope[i] > 12 || T.treef[i] > 5 || T.bcount[i] || dense[i] > 6) continue;
    if (T.dlake[i] < 6 || T.elev[i] > 1250) continue;
    if (towns.some(p => Math.hypot(x - p.x, y - p.y) < (p.n === 'Jindabyne' ? 62 : 30))) continue;
    if (siteD(x, y) < 5) continue;
    ok[i] = 1; }
  return ok;
}

// rasterise the roads at 30 m so paddocks keep clear of them (the 10 m mask is too fine to test quickly here)
function roadCells() { const m = new Uint8Array(W * H);
  for (const r of T.ROADS) { const p = r.p; for (let k = 0; k + 3 < p.length; k += 2) { const L = Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]), n = Math.max(1, Math.ceil(L / 0.4));
    for (let j = 0; j <= n; j++) { const x = p[k] + (p[k + 2] - p[k]) * j / n, y = p[k + 1] + (p[k + 3] - p[k + 1]) * j / n; if (T.inb(x, y) && r.k <= 5) m[T.idx(x, y)] = r.k; } } }
  return m; }

function nearestRoad(x, y, maxD, kinds) { let best = null;
  for (const r of T.ROADS) { if (!kinds.includes(r.k)) continue; const p = r.p;
    for (let k = 0; k + 3 < p.length; k += 2) { if (Math.abs(p[k] - x) > maxD + 30 && Math.abs(p[k + 2] - x) > maxD + 30) continue; const d = segDist(x, y, p[k], p[k + 1], p[k + 2], p[k + 3]);
      if (d < maxD && (!best || d < best.d)) { const dx = p[k + 2] - p[k], dy = p[k + 3] - p[k + 1], L = dx * dx + dy * dy || 1, t = clamp(((x - p[k]) * dx + (y - p[k + 1]) * dy) / L, 0, 1); best = { d, ang: Math.atan2(dy, dx), x: p[k] + dx * t, y: p[k + 1] + dy * t, road: r }; } } }
  return best; }

export function farmPlan() {
  if (PLAN) return PLAN;
  const ok = makeGood(), rc = roadCells(), r = makeRng(5150).next;
  const good = (x, y) => T.inb(x, y) && ok[T.idx(x, y)] === 1 && !rc[T.idx(x, y)];
  // open-country score in 6-cell blocks, smoothed over ~1 km
  const B = 6, bw = Math.ceil(W / B), bh = Math.ceil(H / B), sc = new Float32Array(bw * bh);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ok[y * W + x]) sc[((y / B) | 0) * bw + ((x / B) | 0)] += 1 / (B * B);
  const sm = new Float32Array(bw * bh); for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { let s = 0, n = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const X = bx + dx, Y = by + dy; if (X < 0 || Y < 0 || X >= bw || Y >= bh) continue; s += sc[Y * bw + X]; n++; } sm[by * bw + bx] = s / n; }
  const order = [...sm.keys()].filter(k => sm[k] > 0.5).sort((a, b) => sm[b] - sm[a]);
  const farms = [];
  for (const k of order) { if (farms.length >= 24) break;
    const cx = (k % bw + 0.5) * B, cy = (((k / bw) | 0) + 0.5) * B; if (farms.some(f => Math.hypot(f.cx - cx, f.cy - cy) < 62)) continue;
    // the homestead yard: on good flat ground 3-6 cells off the nearest road, else in the middle
    const rd = nearestRoad(cx, cy, 45, [2, 3, 4, 5, 6]); const ang = rd ? rd.ang : r() * Math.PI;
    let yard = null;
    if (rd) { const nx = -Math.sin(rd.ang), ny = Math.cos(rd.ang), side = Math.sign((cx - rd.x) * nx + (cy - rd.y) * ny) || 1;
      for (const off of [4, 5, 6, 3.5, 7, 8]) { const x = rd.x + nx * side * off, y = rd.y + ny * side * off; let fine = true; for (let dy = -2; dy <= 2 && fine; dy++) for (let dx = -2; dx <= 2 && fine; dx++) if (!ok[T.idx(x + dx, y + dy)] || T.slope[T.idx(x + dx, y + dy)] > 7) fine = false; if (fine) { yard = { gx: x, gy: y, rx: rd.x, ry: rd.y }; break; } } }
    if (!yard) { let fine = true; for (let dy = -2; dy <= 2 && fine; dy++) for (let dx = -2; dx <= 2 && fine; dx++) if (!good(cx + dx, cy + dy)) fine = false; if (!fine) continue; yard = { gx: cx, gy: cy, rx: null, ry: null }; }
    farms.push({ id: 'farm' + farms.length, cx, cy, ang, yard, score: sm[k] }); }
  // paddocks: a jittered grid turned to the road, centred on the yard
  for (const [fi, f] of farms.entries()) {
    const ca = Math.cos(f.ang), sa = Math.sin(f.ang), su = (300 + r() * 140) / 30, sv = (240 + r() * 120) / 30, Rf = 30 + r() * 14, nu = Math.ceil(Rf / su) + 1, nv = Math.ceil(Rf / sv) + 1;
    const jit = new Map(), corner = (i, j) => { const key = i + ',' + j; if (!jit.has(key)) jit.set(key, [(r() - 0.5) * su * 0.22, (r() - 0.5) * sv * 0.22]); const [ju, jv] = jit.get(key), u = i * su + ju, v = j * sv + jv; return [f.yard.gx + u * ca - v * sa, f.yard.gy + u * sa + v * ca]; };
    const kind = f.kind = fi % 4 === 1 ? 'sheep' : fi % 4 === 3 ? 'mixed' : fi % 4 === 0 ? 'cattle' : 'cropping';
    f.name = NAMES[fi % NAMES.length]; f.paddocks = [];
    for (let i = -nu; i < nu; i++) for (let j = -nv; j < nv; j++) {
      const q = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)], mx = (q[0][0] + q[2][0]) / 2, my = (q[0][1] + q[2][1]) / 2;
      if (Math.hypot(mx - f.yard.gx, my - f.yard.gy) > Rf) continue;
      if (farms.some(o => o !== f && Math.hypot(mx - o.yard.gx, my - o.yard.gy) < Math.hypot(mx - f.yard.gx, my - f.yard.gy))) continue; // nearer another farm: theirs
      // keep the paddock if (nearly) all of it is good ground; else try it smaller, pulled in towards its middle
      let poly = null; for (const s of [1, 0.84, 0.68]) { const p = q.map(([x, y]) => [mx + (x - mx) * s, my + (y - my) * s]); let n = 0, bad = 0;
        for (let a = 0; a <= 6; a++) for (let b = 0; b <= 6; b++) { const u = a / 6, v = b / 6, x = (1 - v) * ((1 - u) * p[0][0] + u * p[1][0]) + v * ((1 - u) * p[3][0] + u * p[2][0]), y = (1 - v) * ((1 - u) * p[0][1] + u * p[1][1]) + v * ((1 - u) * p[3][1] + u * p[2][1]); n++; if (!good(x, y)) bad++; }
        if (bad / n <= 0.1) { poly = p; poly.shrunk = s < 1; break; } }
      if (!poly) continue;
      const area = Math.abs((poly[1][0] - poly[0][0]) * (poly[3][1] - poly[0][1]) - (poly[3][0] - poly[0][0]) * (poly[1][1] - poly[0][1])) * 900; // m^2 (approx.)
      f.paddocks.push({ i, j, poly, cx: mx, cy: my, area, shared: !poly.shrunk, dYard: Math.hypot(mx - f.yard.gx, my - f.yard.gy) }); }
    if (f.paddocks.length < 6) { f.drop = true; continue; }
    // what each paddock is: crops on the flattest ground nearest the yard on cropping and mixed farms, a hay
    // paddock or two everywhere, grazing for the rest
    const cropShare = { cropping: 0.6, mixed: 0.38, cattle: 0.16, sheep: 0.12 }[kind];
    const byFlat = [...f.paddocks].sort((a, b) => (T.slope[T.idx(a.cx, a.cy)] + a.dYard * 0.08) - (T.slope[T.idx(b.cx, b.cy)] + b.dYard * 0.08));
    const nCrop = Math.round(f.paddocks.length * cropShare), cropList = ['wheat', 'barley', 'canola', 'oats', 'lucerne', 'fallow', 'wheat', 'stubble', 'canola', 'barley'];
    byFlat.forEach((p, k) => { p.crop = k < nCrop ? cropList[(k + fi) % cropList.length] : k === nCrop || (k === nCrop + 3 && f.paddocks.length > 9) ? 'hay' : 'pasture'; p.rowAng = f.ang + (r() < 0.3 ? Math.PI / 2 : 0) + (r() - 0.5) * 0.05; p.seed = r(); });
    for (const p of f.paddocks) if (p.crop === 'pasture') { const sheepK = kind === 'sheep' ? 0.85 : kind === 'cattle' ? 0.12 : 0.45; const u = r(); p.stock = u < sheepK ? 'sheep' : u < sheepK + (1 - sheepK) * 0.82 ? 'cattle' : null; if (p.dYard < 6 && r() < 0.4) p.stock = null; }
    // a farm dam in a few grazing paddocks, in the lowest gentle spot
    for (const p of f.paddocks) if (p.crop === 'pasture' && r() < 0.42) { let best = null; for (let a = 1; a < 6; a++) for (let b = 1; b < 6; b++) { const u = a / 6, v = b / 6, P = p.poly, x = (1 - v) * ((1 - u) * P[0][0] + u * P[1][0]) + v * ((1 - u) * P[3][0] + u * P[2][0]), y = (1 - v) * ((1 - u) * P[0][1] + u * P[1][1]) + v * ((1 - u) * P[3][1] + u * P[2][1]); const i = T.idx(x, y); if (T.slope[i] > 5) continue; const e = T.elevAt(x, y); if (!best || e < best.e) best = { x, y, e }; } if (best) p.dam = { gx: best.x, gy: best.y, r: 14 + r() * 14 }; }
    // a windmill and trough in a couple of grazing paddocks without a dam
    for (const p of f.paddocks) if (p.crop === 'pasture' && !p.dam && r() < 0.3) p.windmill = { gx: p.cx + (r() - 0.5) * 3, gy: p.cy + (r() - 0.5) * 3 };
  }
  const kept = farms.filter(f => !f.drop);
  // fences: every paddock edge once (neighbours on the grid share their corners, so their edges match exactly)
  for (const f of kept) { const seen = new Set(); f.fences = [];
    for (const p of f.paddocks) for (let e = 0; e < 4; e++) { const a = p.poly[e], b = p.poly[(e + 1) % 4], key = [a, b].map(v => v[0].toFixed(2) + ':' + v[1].toFixed(2)).sort().join('|'); if (seen.has(key)) continue; seen.add(key); f.fences.push([a, b]); } }
  PLAN = { farms: kept };
  return PLAN;
}

// which paddock (if any) a map point is in, for tests and the debug view
export function paddockAt(gx, gy) { for (const f of farmPlan().farms) { if (Math.abs(gx - f.yard.gx) > 60 || Math.abs(gy - f.yard.gy) > 60) continue; for (const p of f.paddocks) if (inQuad(p.poly, gx, gy)) return { farm: f, paddock: p }; } return null; }
export function inQuad(q, x, y) { let s = 0; for (let k = 0; k < 4; k++) { const [ax, ay] = q[k], [bx, by] = q[(k + 1) % 4], c = (bx - ax) * (y - ay) - (by - ay) * (x - ax); if (c === 0) continue; if (s === 0) s = Math.sign(c); else if (Math.sign(c) !== s) return false; } return true; }

// a 30 m raster of the farms: 0 outside, 1 + crop index inside a paddock (1 = grazing), YARD round a homestead.
// Trees, rocks and wild herds use it to keep out of the crops and the yards.
export const YARD = 200;
let CELLS = null;
export function farmCells() {
  if (CELLS) return CELLS; const m = new Uint8Array(W * H);
  for (const f of farmPlan().farms) { for (const p of f.paddocks) { const xs = p.poly.map(v => v[0]), ys = p.poly.map(v => v[1]), v = 1 + CROP_ID[p.crop];
      for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) if (T.inb(x, y) && inQuad(p.poly, x + 0.5, y + 0.5)) m[y * W + x] = v; }
    const { gx, gy } = f.yard; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (dx * dx + dy * dy <= 17 && T.inb(gx + dx, gy + dy)) m[T.idx(gx + dx, gy + dy)] = YARD; }
  CELLS = m; return m;
}
export const farmAt = (gx, gy) => T.inb(gx, gy) ? farmCells()[T.idx(gx, gy)] : 0;

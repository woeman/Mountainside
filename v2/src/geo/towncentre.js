// Jindabyne's town centre and main shopping street, laid out on the real streets: Snowy River Avenue (the shops
// and the Nuggets Crossing centre) and the top of Thredbo Terrace down to Kosciuszko Road. The street is
// widened to a proper main street: a carriageway with parallel parking both sides, kerbs, and wide paved
// footpaths that run right up to the shopfronts, with street trees in the paving. This module works out the
// geometry once (deterministic, display only) so the town builder can park cars in the bays and plant the trees,
// and the main-street renderer can lay the paving, kerbs, line marking, crossings, benches and banners.
import * as T from './terrain.js';
import { makeRng } from '../core/util.js';

const { CELL } = T;
export const CENTRE = { x: 268.6, y: 402.6, name: 'Town centre' };
// carriageway half width, parking lane, kerb line and the widest footpath (metres from the centre line)
export const MS = { carH: 3.4, park: 2.4, kerb: 5.8, path: 10.5 };
const STREETS = [
  { name: 'Snowy River Avenue', pts: [[265.1, 402.2], [266.7, 401.8], [270.4, 401.8]] },
  { name: 'Thredbo Terrace', pts: [[270.4, 402.15], [270.4, 403.1], [270.8, 404.7], [271.7, 406.4], [272.6, 407.3], [273.7, 408.1]] },
];

function inBuilding(gx, gy, pad = 0) {
  for (const b of T.BUILDINGS) { const dx = (gx - b[0]) * CELL, dy = (gy - b[1]) * CELL; if (Math.abs(dx) > 60 || Math.abs(dy) > 60) continue;
    const c = Math.cos(b[4]), s = Math.sin(b[4]), u = dx * c + dy * s, v = -dx * s + dy * c; if (Math.abs(u) <= b[2] / 2 + pad && Math.abs(v) <= b[3] / 2 + pad) return true; }
  return false;
}
function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)); return Math.hypot(px - ax - dx * t, py - ay - dy * t); }

// is a point (grid) within m metres of the main street's centre line?
export function nearMain(gx, gy, m) { for (const s of STREETS) for (let i = 0; i + 1 < s.pts.length; i++) if (segDist(gx, gy, ...s.pts[i], ...s.pts[i + 1]) * CELL < m) return true; return false; }
let PLAN = null;
export function townCentre() {
  if (PLAN) return PLAN;
  const r = makeRng(4021).next, streets = [], bays = [], trees = [], cars = [], benches = [], crossings = [];
  // other streets meeting the main street: no parking or trees across their mouths
  const others = T.ROADS.filter(rd => !STREETS.some(s => s.name === rd.n)), mouths = [];
  for (const s of STREETS) for (const rd of others) { const p = rd.p; for (let k = 0; k < p.length; k += 2) { let m = 1e9; for (let i = 0; i + 1 < s.pts.length; i++) m = Math.min(m, segDist(p[k], p[k + 1], ...s.pts[i], ...s.pts[i + 1])); if (m * CELL < 9) mouths.push([p[k], p[k + 1]]); } }
  const nearMouth = (gx, gy, d) => mouths.some(([x, y]) => Math.hypot(x - gx, y - gy) * CELL < d);
  for (const s of STREETS) {
    // samples every 2 m with tangent and, each side, how far the paving can run before it meets a building
    const dense = []; for (let i = 0; i + 1 < s.pts.length; i++) { const [x0, y0] = s.pts[i], [x1, y1] = s.pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * CELL / 2)); for (let j = 0; j < n; j++) dense.push([x0 + (x1 - x0) * j / n, y0 + (y1 - y0) * j / n]); }
    dense.push(s.pts[s.pts.length - 1]);
    let along = 0;
    const pts = dense.map((p, k) => { const a = dense[Math.max(0, k - 1)], b = dense[Math.min(dense.length - 1, k + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L;
      if (k) along += Math.hypot(p[0] - dense[k - 1][0], p[1] - dense[k - 1][1]) * CELL;
      const reach = [-1, 1].map(sd => { let o = MS.kerb + 0.5; for (; o <= MS.path; o += 0.5) if (inBuilding(p[0] - dy * o * sd / CELL, p[1] + dx * o * sd / CELL)) break; return Math.max(MS.kerb + 0.4, o - 0.3); });
      return { x: p[0], y: p[1], dx, dy, along, reach }; });
    const len = along; streets.push({ name: s.name, pts, len });
    // a zebra crossing at the middle of each street
    const xa = len * 0.5; { const k = pts.findIndex(p => p.along >= xa), p = pts[Math.max(0, k)]; crossings.push({ gx: p.x, gy: p.y, dx: p.dx, dy: p.dy }); }
    // parallel parking bays, 6.2 m long, both sides, clear of side streets and the crossing; about three in four taken
    for (const sd of [-1, 1]) for (let a = 9; a + 6.2 < len - 8; a += 6.2) { const m = a + 3.1, k = pts.findIndex(p => p.along >= m), p = pts[Math.max(0, k)]; if (Math.abs(m - xa) < 7) continue;
      const o = (MS.carH + MS.park / 2) / CELL, gx = p.x - p.dy * o * sd, gy = p.y + p.dx * o * sd; if (nearMouth(gx, gy, 11)) continue;
      bays.push({ gx, gy, a: m, sd, dx: p.dx, dy: p.dy, street: s.name });
      if (r() < 0.76) cars.push([[gx, gy], Math.atan2(-p.dx, p.dy) + (sd > 0 ? Math.PI : 0) + (r() - 0.5) * 0.04, r()]); }
    // street trees in the paving just behind the kerb, every 14 m, staggered side to side; benches between them
    for (const sd of [-1, 1]) for (let a = 7 + (sd > 0 ? 7 : 0); a < len - 6; a += 14) { const k = pts.findIndex(p => p.along >= a), p = pts[Math.max(0, k)];
      if (p.reach[(sd + 1) / 2] < MS.kerb + 2.5) continue; const o = (MS.kerb + 1.3) / CELL, gx = p.x - p.dy * o * sd, gy = p.y + p.dx * o * sd;
      if (nearMouth(gx, gy, 9) || inBuilding(gx, gy, 2)) continue; trees.push([gx, gy, 3, 0.22 + r() * 0.2]);
      const ob = (MS.kerb + 1.4) / CELL, kb = pts.findIndex(q => q.along >= a + 5), q = pts[Math.max(0, kb)];
      if (q.reach[(sd + 1) / 2] > MS.kerb + 3 && r() < 0.7 && !nearMouth(q.x, q.y, 9)) benches.push({ gx: q.x - q.dy * ob * sd, gy: q.y + q.dx * ob * sd, ang: Math.atan2(q.dy, q.dx), sd }); }
  }
  PLAN = { streets, bays, trees, cars, benches, crossings, mouths };
  return PLAN;
}

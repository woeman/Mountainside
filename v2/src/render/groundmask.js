// A fine (10 m) raster of where roads and existing buildings are, so trees, rocks and garden details are never
// placed on a road or through a house. Built once from the same OpenStreetMap roads and footprints the map uses.
import * as T from '../geo/terrain.js';

const SUB = 3; // 30 m cells / 3 = 10 m
export const ROAD_W = { 1: 9, 2: 8, 3: 7, 4: 6, 5: 4, 6: 3.2 };
let MASK = null;
export function groundMask() {
  if (MASK) return MASK;
  const w = T.W * SUB, h = T.H * SUB, m = new Uint8Array(w * h);
  const mark = (fx, fy, v) => { const x = fx | 0, y = fy | 0; if (x >= 0 && y >= 0 && x < w && y < h) m[y * w + x] |= v; };
  // roads: stamp a disc of the road's half width plus a 3 m verge every few metres along each polyline
  for (const r of T.ROADS) { const hw = ((ROAD_W[r.k] || 4) / 2 + 3) / 10, p = r.p;
    for (let k = 0; k + 3 < p.length; k += 2) { const x0 = p[k] * SUB, y0 = p[k + 1] * SUB, x1 = p[k + 2] * SUB, y1 = p[k + 3] * SUB, L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(L / 0.4));
      for (let j = 0; j <= n; j++) { const x = x0 + (x1 - x0) * j / n, y = y0 + (y1 - y0) * j / n, R = Math.ceil(hw);
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= hw * hw + 0.5) mark(x + dx, y + dy, 1); } } }
  // buildings: their rotated footprint plus 2 m
  for (const b of T.BUILDINGS) { const [gx, gy, l1, l2, ang] = b, c = Math.cos(ang), s = Math.sin(ang), a = (l1 / 2 + 2) / 10, bb = (l2 / 2 + 2) / 10, R = Math.ceil(Math.hypot(a, bb));
    const cx = gx * SUB, cy = gy * SUB; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const u = dx * c + dy * s, v = -dx * s + dy * c; if (Math.abs(u) <= a && Math.abs(v) <= bb) mark(cx + dx, cy + dy, 2); } }
  MASK = { w, h, m, sub: SUB, at: (gx, gy) => { const x = (gx * SUB) | 0, y = (gy * SUB) | 0; return x >= 0 && y >= 0 && x < w && y < h ? m[y * w + x] : 0; } };
  return MASK;
}

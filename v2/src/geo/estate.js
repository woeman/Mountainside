// The Mountainside estate plan: streets and about 75 house lots on the slope west of Barry Way, beside Snowy
// Mountains Grammar School, where the real Mountainside estate is (50 Barry Way). Worked out from the terrain the
// way a subdivision is laid out here: a spine road (Mountainside Drive) climbs west from Barry Way up the
// east-facing slope to the plateau, and residential streets branch off it north and south, running along the
// contours with a gentle curve, so they stay flat and every lot looks downhill to the lake; lots line both sides
// of every street. The layout is the game's own (the real estate's lot plan is not public); it is
// deterministic, so the simulation (where houses go) and the renderer (streets, kerbs, lot pads) agree exactly.
import * as T from './terrain.js';

export const STAGE1 = { id: 'harrys-hill', x: 222, y: 418, r: 3.2, lots: 8 };
export const STAGE2 = { id: 'mountainside-2', x: 213, y: 420.5, r: 5, lots: 67 };
const ENTRY = { x: 233.05, y: 419.2 };            // the junction on Barry Way
const CROSS = [224.6, 220.4, 216.4, 212.4, 208.6];  // where the side streets leave the spine (grid x)
const NAMES = ['Mountainside Drive', 'Snowgum Crescent', 'Lakeview Rise', 'Main Range Way', 'Ridgeline Place', 'Tussock Close'];

let PLAN = null;
const inEstate = (x, y) => Math.hypot(x - STAGE1.x, y - STAGE1.y) <= STAGE1.r + 1.4 || Math.hypot(x - STAGE2.x, y - STAGE2.y) <= STAGE2.r + 1.4;
function nearBuilding(x, y, d) { for (const b of T.BUILDINGS) if (Math.abs(b[0] - x) < d + 1 && Math.abs(b[1] - y) < d + 1 && Math.hypot(b[0] - x, b[1] - y) < d) return true; return false; }
function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)); return Math.hypot(px - ax - dx * t, py - ay - dy * t); }
const lineDist = (pts, x, y) => { let m = 1e9; for (let i = 0; i + 1 < pts.length; i++) m = Math.min(m, segDist(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])); return m; };

export function estatePlan() {
  if (PLAN) return PLAN;
  const streets = [];
  // the spine: from Barry Way west up the slope, a gentle S-curve
  const spine = []; for (let x = ENTRY.x; x >= CROSS[CROSS.length - 1] - 0.01; x -= 0.5) spine.push([x, ENTRY.y + Math.sin((ENTRY.x - x) * 0.22) * 0.55 + (ENTRY.x - x) * 0.04]);
  streets.push({ name: NAMES[0], pts: spine, kind: 'spine' });
  const spineY = x => { let b = spine[0]; for (const p of spine) if (Math.abs(p[0] - x) < Math.abs(b[0] - x)) b = p; return b[1]; };
  // side streets north and south of the spine, bowed slightly so they read as laid out, not ruled
  CROSS.forEach((x0, k) => { const y0 = spineY(x0), pts = []; const n0 = k === 0 ? 2.6 : 3.6, s0 = k === 0 ? 3.2 : 3.6;
    for (let t = -n0; t <= s0 + 1e-6; t += 0.4) { const x = x0 + 0.55 * Math.sin(t * 0.55 + k) - 0.05 * t * t, y = y0 + t; if (inEstate(x, y) && !nearBuilding(x, y, 0.8)) pts.push([x, y]); else if (pts.length && t > 0) break; else if (t < 0) pts.length = 0; }
    if (pts.length > 4) streets.push({ name: NAMES[k + 1], pts, kind: 'street' }); });
  // lots both sides of each street (the spine too, west of the school), ~22 m frontage, ~20 m back from the centre line
  const cand = [];
  for (const s of streets) { let acc = 0.36;
    for (let i = 0; i + 1 < s.pts.length; i++) { const [ax, ay] = s.pts[i], [bx, by] = s.pts[i + 1], L = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / L, ny = (bx - ax) / L;
      for (let t = acc; t < L; t += 0.74) { const px = ax + (bx - ax) * t / L, py = ay + (by - ay) * t / L;
        if (s.kind === 'spine' && px > 229.5) continue;
        for (const side of [-1, 1]) { const lx = px + nx * side * 0.68, ly = py + ny * side * 0.68; cand.push({ gx: lx, gy: ly, rot: Math.atan2(lx - px, ly - py), street: s.name, fx: px, fy: py }); } }
      acc = (acc - L) % 0.74; if (acc < 0) acc += 0.74; } }
  const lots = [];
  for (const c of cand) {
    if (!inEstate(c.gx, c.gy) || !T.inb(c.gx, c.gy)) continue; const i = T.idx(c.gx, c.gy); if (T.water[i] || T.slope[i] > 22) continue;
    if (nearBuilding(c.gx, c.gy, 0.75)) continue;
    if (streets.some(s => lineDist(s.pts, c.gx, c.gy) < 0.5)) continue;           // clear of every road
    if (lots.some(l => Math.hypot(l.gx - c.gx, l.gy - c.gy) < 0.68)) continue;      // no overlapping lots
    lots.push(c); }
  // stage 1: the eight lots nearest the Barry Way entrance; then the next 67 for the later stages
  lots.forEach(l => { l.dE = Math.hypot(l.gx - ENTRY.x, l.gy - ENTRY.y); }); lots.sort((a, b) => a.dE - b.dE);
  const s1 = lots.filter(l => Math.hypot(l.gx - STAGE1.x, l.gy - STAGE1.y) <= STAGE1.r + 0.6).slice(0, STAGE1.lots);
  const rest = lots.filter(l => !s1.includes(l)).slice(0, STAGE2.lots);
  s1.forEach((l, k) => { l.site = STAGE1.id; l.no = k + 1; }); rest.forEach((l, k) => { l.site = STAGE2.id; l.no = STAGE1.lots + k + 1; });
  PLAN = { streets, lots: [...s1, ...rest], entry: ENTRY };
  return PLAN;
}
export const estateLots = siteId => estatePlan().lots.filter(l => l.site === siteId);

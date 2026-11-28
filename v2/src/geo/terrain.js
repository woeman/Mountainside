// Terrain and geography layer. Everything here is derived from genuine public data
// (Copernicus GLO-30 DEM, ESA WorldCover 2021, Overture Maps / OpenStreetMap), resampled
// to a 30 m grid in GDA94 / MGA zone 55. Grid row 0 is the northern edge.
import * as G from '../data/geo.js';
import { b64ToBytes, clamp } from '../core/util.js';

export const META = G.META;
export const W = G.META.W, H = G.META.H, CELL = G.META.cell, N = W * H;
export const LAKE = G.META.lakeLevel;
export const ROADS = G.ROADS, BUILDINGS = G.BUILDINGS, PLACES = G.PLACES, RIVERS = G.RIVERS;

const u16 = new Uint16Array(b64ToBytes(G.ELEV_B64).buffer);
export const elev = new Float32Array(N);
for (let i = 0; i < N; i++) elev[i] = 700 + u16[i] / 50;
export const lc = b64ToBytes(G.LC_B64);          // ESA WorldCover class code
export const treef = b64ToBytes(G.TREEF_B64);    // 0..9 of 10 m sub-pixels that are tree cover
export const water = b64ToBytes(G.WATER_B64);    // 1 = Lake Jindabyne (DEM water surface + OSM polygon)
const saccB = b64ToBytes(G.SACC_B64), handB = b64ToBytes(G.HAND_B64), accB = b64ToBytes(G.ACC_B64), droadB = b64ToBytes(G.DROAD_B64), viewB = b64ToBytes(G.VIEW_B64), tpiB = b64ToBytes(G.TPI_B64);
export const sacc = new Float32Array(N), hand = new Float32Array(N), acc = new Float32Array(N), droad = new Float32Array(N), view = new Float32Array(N), tpi = new Float32Array(N);
for (let i = 0; i < N; i++) {
  hand[i] = handB[i] / 4;                 // height above nearest drainage line, m (capped 63.75)
  acc[i] = Math.pow(2, accB[i] / 12);     // upstream contributing cells (D8)
  sacc[i] = Math.pow(2, saccB[i] / 12);   // contributing cells of the drainage line this cell drains to
  droad[i] = droadB[i] * 20;              // distance to nearest sealed/residential road, m
  view[i] = viewB[i] / 16;                // share of 16 bearings with a line of sight to the lake (≤5.3 km)
  tpi[i] = (tpiB[i] - 128) / 2;           // elevation relative to ~630 m neighbourhood mean, m
}
export const slope = new Float32Array(N), aspect = new Float32Array(N);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x;
  const xl = elev[y * W + Math.max(0, x - 1)], xr = elev[y * W + Math.min(W - 1, x + 1)];
  const yu = elev[Math.max(0, y - 1) * W + x], yd = elev[Math.min(H - 1, y + 1) * W + x];
  const dzdx = (xr - xl) / (2 * CELL), dzdy = (yd - yu) / (2 * CELL); // +y is south
  slope[i] = Math.atan(Math.hypot(dzdx, dzdy)) * 57.2958;
  // aspect: compass bearing the slope faces (downhill direction)
  aspect[i] = (Math.atan2(-dzdx, dzdy) * 57.2958 + 180 + 360) % 360;
}
// distance to lake shore (m), two-pass chamfer
export const dlake = new Float32Array(N).fill(1e9);
for (let i = 0; i < N; i++) if (water[i]) dlake[i] = 0;
const c1 = CELL, c2 = CELL * 1.4142;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let d = dlake[i];
  if (x > 0) d = Math.min(d, dlake[i - 1] + c1); if (y > 0) { d = Math.min(d, dlake[i - W] + c1); if (x > 0) d = Math.min(d, dlake[i - W - 1] + c2); if (x < W - 1) d = Math.min(d, dlake[i - W + 1] + c2); } dlake[i] = d; }
for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let d = dlake[i];
  if (x < W - 1) d = Math.min(d, dlake[i + 1] + c1); if (y < H - 1) { d = Math.min(d, dlake[i + W] + c1); if (x < W - 1) d = Math.min(d, dlake[i + W + 1] + c2); if (x > 0) d = Math.min(d, dlake[i + W - 1] + c2); } dlake[i] = d; }

// Existing buildings (Overture Maps footprints) rasterised to a count grid
export const bcount = new Uint8Array(N);
for (const b of BUILDINGS) { const i = (b[1] | 0) * W + (b[0] | 0); if (bcount[i] < 255) bcount[i]++; }

export const TOWN = (() => { const p = PLACES.find(p => p.n === 'Jindabyne'); return { x: p.x, y: p.y }; })();
export const idx = (x, y) => (clamp(y | 0, 0, H - 1)) * W + clamp(x | 0, 0, W - 1);
export const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
// world (three.js) coordinates: metres, X east, Z south, Y up; origin at grid centre
export const gx2wx = gx => (gx - W / 2) * CELL, gy2wz = gy => (gy - H / 2) * CELL;
export const wx2gx = wx => wx / CELL + W / 2, wz2gy = wz => wz / CELL + H / 2;
export function elevAt(gx, gy) { // bilinear on cell centres
  const x = clamp(gx - .5, 0, W - 1.001), y = clamp(gy - .5, 0, H - 1.001), x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * W + x0;
  return elev[i] * (1 - fx) * (1 - fy) + elev[i + 1] * fx * (1 - fy) + elev[i + W] * (1 - fx) * fy + elev[i + W + 1] * fx * fy;
}
export const LC_NAME = { 10: 'Eucalypt forest / woodland', 20: 'Shrubland', 30: 'Grassland', 40: 'Cropland / pasture', 50: 'Built-up', 60: 'Bare rock / soil', 70: 'Snow and ice', 80: 'Water', 90: 'Wetland', 95: 'Mangrove', 100: 'Moss / alpine herbfield' };
// relative bushfire fuel load by land cover (simulated weighting, not a fuel survey)
export const FUEL = { 10: 1.0, 20: 0.8, 30: 0.45, 40: 0.25, 50: 0.05, 60: 0.02, 70: 0, 80: 0, 90: 0.15, 95: 0.3, 100: 0.3 };
export const fuelAt = i => water[i] ? 0 : (FUEL[lc[i]] ?? .3) * 0.7 + treef[i] / 9 * 0.3;
export const compass = a => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(a / 22.5) % 16];

// Cells within a circular site footprint
export function siteCells(site) { const out = []; const r = site.r;
  for (let y = Math.floor(site.y - r); y <= Math.ceil(site.y + r); y++) for (let x = Math.floor(site.x - r); x <= Math.ceil(site.x + r); x++)
    if (inb(x, y) && Math.hypot(x + .5 - site.x, y + .5 - site.y) <= r) out.push(y * W + x);
  return out;
}

// Physical site assessment from genuine terrain data (values are real measurements of the
// DEM/land-cover; interpretations such as 'construction difficulty' are game estimates).
export function analyseSite(site) {
  const cells = siteCells(site); let n = 0, se = 0, ss = 0, smax = 0, sv = 0, st = 0, sx = 0, sy = 0, sh = 1e9, sa = 0, wat = 0, bl = 0, stp = 0, tpiS = 0, accMax = 0;
  let emin = 1e9, emax = -1e9;
  for (const i of cells) { if (water[i]) { wat++; continue; } n++; se += elev[i]; ss += slope[i]; smax = Math.max(smax, slope[i]); sv += view[i]; st += treef[i] / 9;
    sx += Math.sin(aspect[i] / 57.3) * slope[i]; sy += Math.cos(aspect[i] / 57.3) * slope[i]; sh = Math.min(sh, hand[i]); sa = Math.max(sa, 0); bl += bcount[i]; if (slope[i] > 18) stp++; tpiS += tpi[i]; accMax = Math.max(accMax, acc[i]);
    emin = Math.min(emin, elev[i]); emax = Math.max(emax, elev[i]); }
  n = Math.max(n, 1);
  const ci = idx(site.x, site.y);
  const area = cells.length * CELL * CELL * (1 - wat / Math.max(1, cells.length));
  const dTown = Math.hypot(site.x - TOWN.x, site.y - TOWN.y) * CELL;
  const lcCounts = {}; for (const i of cells) lcCounts[lc[i]] = (lcCounts[lc[i]] || 0) + 1;
  const domLc = +Object.entries(lcCounts).sort((a, b) => b[1] - a[1])[0][0];
  let dr = 1e9; for (const i of cells) dr = Math.min(dr, droad[i]);
  return {
    cells, area, elev: se / n, elevMin: emin, elevMax: emax, aboveLake: se / n - LAKE, slope: ss / n, slopeMax: smax, steepShare: stp / n,
    aspect: (Math.atan2(sx, sy) * 57.3 + 360) % 360, view: sv / n, tree: st / n, hand: sh, accMax, tpi: tpiS / n,
    dRoad: dr, dTown, dLake: dlake[ci], lc: domLc, lcName: LC_NAME[domLc] || 'Mixed', existing: bl, waterShare: wat / Math.max(1, cells.length),
  };
}

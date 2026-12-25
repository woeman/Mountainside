// Natural hazard engine. Pure functions: no DOM, no imports of the big geo module, so the
// catastrophe worker can run it with arrays passed in by message.
// IMPORTANT: every hazard here is an illustrative game model built on real terrain. None of it
// is a bushfire attack level assessment, flood study or geotechnical report.
import { makeRng, gauss, clamp } from '../core/util.js';

export const PERILS = ['fire', 'rain', 'hail', 'wind'];
export const PERIL_NAME = { fire: 'Bushfire', rain: 'Flood and landslip (heavy rain)', hail: 'Hailstorm', wind: 'Severe wind / alpine storm' };
// The Australian Fire Danger Rating System (in use since 1 September 2022) has four levels.
export const FDR = ['Moderate', 'High', 'Extreme', 'Catastrophic'];
// base annual rates for the whole map (events per year), before ENSO and climate adjustment
export const BASE = { fire: 0.32, rain: 1.1, hail: 0.4, wind: 0.55 };
export const FIRE_CLASS_P = [0.46, 0.3, 0.16, 0.08];
export const ENSO = {
  nino: { name: 'El Niño', fire: 1.55, fireShift: 0.55, rain: 0.65, hail: 0.9, wind: 1.0, w: 0.25 },
  neutral: { name: 'Neutral', fire: 1.0, fireShift: 0, rain: 1.0, hail: 1.0, wind: 1.0, w: 0.5 },
  nina: { name: 'La Niña', fire: 0.6, fireShift: -0.45, rain: 1.5, hail: 1.2, wind: 1.05, w: 0.25 },
};
// seasonal share of each peril by month (Jan..Dec), sums to 1
export const SEASON = {
  fire: [.24, .18, .1, .02, 0, 0, 0, 0, .01, .05, .15, .25],
  rain: [.07, .07, .07, .06, .07, .1, .11, .11, .1, .09, .08, .07],
  hail: [.17, .12, .06, .03, .01, 0, 0, .01, .04, .14, .2, .22],
  wind: [.04, .03, .05, .07, .1, .14, .16, .15, .11, .07, .04, .04],
};

// ---- geo context -----------------------------------------------------------------------
export const CF = 3; // fire grid = 90 m
export function makeGeo(T) {
  const { W, H, CELL } = T, CW = Math.ceil(W / CF), CH = Math.ceil(H / CF), CN = CW * CH;
  const fuel = new Float32Array(CN), speed = new Float32Array(CN), inten = new Float32Array(CN), cel = new Float32Array(CN), road = new Uint8Array(CN), wet = new Uint8Array(CN);
  const SPD = { 10: 1, 20: 1.2, 30: 1.45, 40: 1.2, 50: .3, 60: .05, 70: 0, 80: 0, 90: .2, 95: .3, 100: .6 };
  const INT = { 10: 1, 20: .7, 30: .22, 40: .18, 50: .2, 60: 0, 70: 0, 80: 0, 90: .1, 95: .3, 100: .3 };
  const cnt = new Float32Array(CN);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, k = ((y / CF) | 0) * CW + ((x / CF) | 0), l = T.lc[i];
    cnt[k]++; cel[k] += T.elev[i];
    if (T.water[i]) { wet[k]++; continue; }
    const tf = T.treef[i] / 9;
    speed[k] += (SPD[l] ?? .5); inten[k] += (INT[l] ?? .3) * (0.7 + 0.3 * tf + (l === 10 ? 0 : 0.4 * tf)); fuel[k] += 1;
    if (T.droad[i] < 15) road[k] = 1;
  }
  for (let k = 0; k < CN; k++) { const n = cnt[k] || 1; cel[k] /= n; const land = fuel[k];
    speed[k] = land ? speed[k] / land * (land / n) : 0; inten[k] = land ? inten[k] / land : 0; if (wet[k] > n * .5) { speed[k] = 0; inten[k] = 0; } fuel[k] = speed[k] > 0 ? 1 : 0; }
  return { ...T, CW, CH, CN, cspeed: speed, cint: inten, celev: cel, croad: road };
}
const ck = (g, gx, gy) => clamp((gy / CF) | 0, 0, g.CH - 1) * g.CW + clamp((gx / CF) | 0, 0, g.CW - 1);

// ---- bushfire footprints ---------------------------------------------------------------
class Heap { constructor() { this.a = []; } push(p, v) { const a = this.a; a.push([p, v]); let i = a.length - 1; while (i) { const j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; [a[i], a[j]] = [a[j], a[i]]; i = j; } }
  pop() { const a = this.a, t = a[0], l = a.pop(); if (a.length) { a[0] = l; let i = 0; for (;;) { const L = 2 * i + 1, R = L + 1; let m = i; if (L < a.length && a[L][0] < a[m][0]) m = L; if (R < a.length && a[R][0] < a[m][0]) m = R; if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } } return t; }
  get size() { return this.a.length; } }
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export function simulateFire(g, ig, c, windFrom, hours, r) {
  const ros = [0.13, 0.26, 0.38, 0.6][c] * 1000 / (g.CELL * CF); // coarse cells / hour on flat forest
  const spreadDir = (windFrom + 180) * Math.PI / 180, wx = Math.sin(spreadDir), wy = -Math.cos(spreadDir);
  const kW = [1.0, 1.3, 1.7, 2.1][c];
  const t = new Map([[ig, 0]]), hp = new Heap(); hp.push(0, ig);
  const cs = g.CELL * CF;
  while (hp.size) {
    const [tt, k] = hp.pop(); if (tt > (t.get(k) ?? 1e9)) continue; if (tt > hours) break;
    const x = k % g.CW, y = (k / g.CW) | 0;
    for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= g.CW || ny >= g.CH) continue;
      const j = ny * g.CW + nx, sp = g.cspeed[j]; if (sp <= 0) continue;
      const d = Math.hypot(dx, dy), cosA = (dx * wx + dy * wy) / d;
      const up = Math.atan2(g.celev[j] - g.celev[k], d * cs) * 57.3;
      const slopeF = clamp(Math.exp(0.069 * up), 0.35, 4);
      const windF = Math.exp(kW * cosA) / Math.exp(kW * 0.3);
      const roadF = g.croad[j] ? (c < 2 ? 0.3 : c < 3 ? 0.55 : 0.8) : 1;
      const rate = ros * sp * slopeF * windF * roadF * (0.8 + 0.4 * r());
      const nt = tt + d / Math.max(rate, 1e-3);
      if (nt < (t.get(j) ?? 1e9) && nt <= hours) { t.set(j, nt); hp.push(nt, j); }
    }
  }
  // exposure field: burnt cells at their intensity, plus ember attack decaying over 2 cells
  const ex = new Map();
  const put = (j, v) => { if (v > (ex.get(j) || 0)) ex.set(j, v); };
  const cI = [0.55, 0.75, 1.0, 1.25][c];
  for (const [k] of t) { const x = k % g.CW, y = (k / g.CW) | 0, v = g.cint[k] * cI;
    put(k, v); for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= g.CW || ny >= g.CH) continue;
      const dd = Math.max(Math.abs(dx), Math.abs(dy)); put(ny * g.CW + nx, v * (dd === 1 ? 0.42 : 0.16) * (c >= 2 ? 1.3 : 1)); } }
  const n = ex.size, cells = new Int32Array(n), I = new Float32Array(n), arr = new Uint8Array(n); let p = 0;
  for (const [k, v] of ex) { cells[p] = k; I[p] = v; arr[p] = Math.min(255, Math.round((t.get(k) ?? hours + 1) * 10)); p++; }
  return { cells, I, arr, burnt: t.size, areaHa: t.size * cs * cs / 1e4 };
}

export function genLibrary(g, seed, onProgress) {
  const r = makeRng(seed * 7919 + 13).next;
  // ignition weights: fuel, plus people (roads) and lightning (ridges)
  const wts = new Float32Array(g.CN); let ws = 0;
  for (let k = 0; k < g.CN; k++) { if (g.cspeed[k] <= 0) continue; wts[k] = g.cint[k] * (g.croad[k] ? 1.5 : 1) + 0.05; ws += wts[k]; }
  const pickIg = () => { let u = r() * ws; for (let k = 0; k < g.CN; k++) { u -= wts[k]; if (u <= 0) return k; } return 0; };
  const fires = []; const PER = 100;
  for (let c = 0; c < 4; c++) for (let n = 0; n < PER; n++) {
    const ig = pickIg(), windFrom = 285 + gauss(r) * 28, hours = [[1, 3], [1.5, 5], [2, 7], [3, 9.5]][c].reduce((a, b) => a + (b - a) * r());
    const f = simulateFire(g, ig, c, windFrom, hours, r);
    fires.push({ p: 'fire', c, ig, windFrom, hours, ...f });
    if (onProgress && n % 20 === 0) onProgress((c * PER + n) / (4 * PER));
  }
  // heavy-rain events: severity s (1 = roughly a 1-in-1 heavy rain day, 3+ = extreme)
  const rains = []; for (let n = 0; n < 80; n++) { const u = (n + r()) / 80; rains.push({ p: 'rain', s: 0.5 + 0.6 * Math.pow(-Math.log(1 - u * 0.995), 1.1), mm: 0 }); }
  for (const e of rains) e.mm = Math.round(55 + 48 * e.s);
  // hail swaths
  const hails = []; for (let n = 0; n < 160; n++) { const z = Math.min(9, 1.5 + 1.2 * -Math.log(1 - r() * 0.999)), th = (40 + gauss(r) * 25) * Math.PI / 180;
    hails.push({ p: 'hail', z, cx: r() * g.W, cy: r() * g.H, th, w: (1.2 + 1.8 * r() + 0.25 * z) * 1000 / g.CELL }); }
  // wind
  const winds = []; for (let n = 0; n < 50; n++) { const u = (n + r()) / 50; winds.push({ p: 'wind', g: 90 + 18 * -Math.log(1 - u * 0.995), from: 270 + gauss(r) * 30 }); }
  return { fires, rains, hails, winds };
}

// ---- per-object hazard descriptors ------------------------------------------------------
// obj: {gx, gy, V, vul:{fire,hail,flood,slip,floor,brig}} ; returns static hazard info
export function siteHaz(g, gx, gy, devSlope) {
  const i = clamp(gy | 0, 0, g.H - 1) * g.W + clamp(gx | 0, 0, g.W - 1);
  const area = (g.sacc ? g.sacc[i] : g.acc[i]) * g.CELL * g.CELL / 1e6; // km2 upstream of the drainage line
  const elevAbove = g.elev[i] - g.LAKE;
  const lakeInf = g.dlake[i] < 500 && Math.abs(elevAbove - g.hand[i]) < 1.0;
  const sl = devSlope ?? g.slope[i];
  // landslip susceptibility proxy: gradient, convergent drainage, relief; not geology
  const susc = 1 / (1 + Math.exp(-(sl - 18) / 2.6)) * (1 + 0.5 * clamp(Math.log10(g.acc[i] + 1) / 3, 0, 1)) * (g.tpi[i] < -5 ? 1.25 : 1);
  const windEx = clamp(1 + 0.008 * Math.max(0, g.tpi[i]) + Math.max(0, g.elev[i] - 950) / 4000, 0.9, 1.25);
  return { i, k: ck(g, gx, gy), area, hand: g.hand[i], elevAbove, lakeInf, susc, windEx, dTownM: g.dTown ? g.dTown(gx, gy) : 3000 };
}
const floodStage = (s, area) => (0.15 + 0.45 * s) * Math.pow(Math.max(area, 0.05), 0.3) - 0.8;
export const lakeRise = s => Math.max(0, (s - 2.4) * 1.1);
export function floodDepth(h, s) { // water depth above ground at the building, m
  const d1 = h.lakeInf ? lakeRise(s) - h.elevAbove : floodStage(s, h.area) - h.hand;
  return Math.max(0, d1);
}
// damage ratios (share of building replacement cost) for one event, given vulnerability v
export function drFire(I, v) { if (I <= 0.02) return 0; return clamp(0.62 * (1 - Math.exp(-1.7 * I)) * v.fire * v.brig, 0, 1); }
export function drFlood(depth, v) { const d = depth - (v.floor ?? 0.3); return d <= 0 ? 0 : Math.min(0.65, 0.1 + 0.2 * d) * (v.flood ?? 1); }
export function drSlip(h, s, v) { return h.susc < 0.03 ? 0 : clamp(h.susc * 0.02 * s * s * (v.slip ?? 1), 0, 0.5); }
export function drHail(z, v) { return z <= 2.5 ? 0 : Math.min(0.3, 0.006 * Math.pow(z - 2.2, 1.7)) * (v.hail ?? 1); }
export function drWind(gk, h, v) { const x = gk * h.windEx - 115; return x <= 0 ? 0 : Math.min(0.3, 0.0000012 * Math.pow(x, 2.4)) * (v.wind ?? 1); }
export const inSwath = (e, gx, gy) => { const nx = -Math.sin(e.th), ny = Math.cos(e.th); return Math.abs((gx - e.cx) * nx + (gy - e.cy) * ny) <= e.w / 2; };

// Annual event rates for one year, given ENSO weights and climate factor
export function rates(ensoW, climate) {
  const out = { fire: 0, rain: 0, hail: 0, wind: 0, fireCls: [0, 0, 0, 0] };
  for (const [k, w] of Object.entries(ensoW)) { const e = ENSO[k];
    const fc = FIRE_CLASS_P.map((p, c) => p * Math.exp((e.fireShift + 0.35 * (climate.fire - 1)) * (c - 1.5)));
    const s = fc.reduce((a, b) => a + b, 0); const lf = BASE.fire * e.fire * climate.fire;
    fc.forEach((v, c) => out.fireCls[c] += w * lf * v / s); out.fire += w * lf;
    out.rain += w * BASE.rain * e.rain * climate.rain; out.hail += w * BASE.hail * e.hail * climate.hail; out.wind += w * BASE.wind * e.wind * climate.wind; }
  return out;
}

// Event loss for one object (gross ground-up loss in $), and the policy-paid share.
export function objLoss(lib, h, o, e) {
  let dr = 0;
  if (e.p === 'fire') { const I = e._map ? (e._map.get(h.k) || 0) : 0; dr = drFire(I, o.vul); }
  else if (e.p === 'rain') dr = Math.min(1, drFlood(floodDepth(h, e.s), o.vul) + drSlip(h, e.s, o.vul));
  else if (e.p === 'hail') dr = inSwath(e, o.gx, o.gy) ? drHail(e.z, o.vul) : 0;
  else if (e.p === 'wind') dr = drWind(e.g, h, o.vul);
  return dr * o.V;
}
export const paid = (L, X, lim) => Math.min(lim, Math.max(0, L - X));
export function ensureMaps(lib) { for (const f of lib.fires) if (!f._map) { const m = new Map(); for (let p = 0; p < f.cells.length; p++) m.set(f.cells[p], f.I[p]); f._map = m; } }

// Expected annual loss for one object, by peril, using library events at the given rates.
export function objEAL(lib, R, h, o, X = 0, lim = Infinity) {
  ensureMaps(lib); const out = { fire: 0, rain: 0, hail: 0, wind: 0, total: 0, gross: 0 };
  if (!lib._byCls) lib._byCls = [0, 1, 2, 3].map(c => lib.fires.filter(f => f.c === c));
  for (let c = 0; c < 4; c++) { const ev = lib._byCls[c], w = R.fireCls[c] / ev.length;
    for (const f of ev) { const I = f._map.get(h.k); if (!I) continue; const L = drFire(I, o.vul) * o.V; out.fire += w * paid(L, X, lim); out.gross += w * L; } }
  for (const [p, list] of [['rain', lib.rains], ['hail', lib.hails], ['wind', lib.winds]]) { const w = R[p] / list.length;
    for (const e of list) { const L = objLoss(lib, h, o, e); if (L > 0) { out[p] += w * paid(L, X, lim); out.gross += w * L; } } }
  out.total = out.fire + out.rain + out.hail + out.wind; return out;
}
// attritional (non-catastrophe) claims: house fire, escape of water, theft, storm damage
export function attritional(o, h, X) {
  const brig = h.dTownM < 4000 ? 0.75 : h.dTownM < 12000 ? 1 : 1.35;
  const houseFire = 0.0011 * brig * Math.max(0, o.V * 0.55 - X);
  const minor = 0.045 * Math.max(0, 9000 - X) * (o.V / 7e5) ** 0.3;
  return houseFire + minor;
}

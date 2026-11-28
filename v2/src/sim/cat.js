// Catastrophe model: event loss tables, Monte Carlo years, exceedance curves and the
// reinsurance tower. Pure functions (used in the worker and in tests).
import { makeRng, poisson } from '../core/util.js';
import { drFire, floodDepth, drFlood, drSlip, drHail, inSwath, drWind, paid } from './hazard.js';

// objs: [{k (fire cell), gx, gy, V, vul, X, lim, excl:{rain?:1}, h (siteHaz)}]
export function buildELT(lib, objs) {
  const byCell = new Map(); for (const o of objs) { let a = byCell.get(o.h.k); if (!a) byCell.set(o.h.k, a = []); a.push(o); }
  const fire = new Float64Array(lib.fires.length);
  lib.fires.forEach((f, n) => { let L = 0; for (let p = 0; p < f.cells.length; p++) { const a = byCell.get(f.cells[p]); if (!a) continue; for (const o of a) L += paid(drFire(f.I[p], o.vul) * o.V, o.X, o.lim); } fire[n] = L; });
  const rain = new Float64Array(lib.rains.length), hail = new Float64Array(lib.hails.length), wind = new Float64Array(lib.winds.length);
  lib.rains.forEach((e, n) => { let L = 0; for (const o of objs) { if (o.excl && o.excl.rain) continue; const dr = Math.min(1, drFlood(floodDepth(o.h, e.s), o.vul) + (o.excl && o.excl.slip ? 0 : drSlip(o.h, e.s, o.vul))); if (dr > 0) L += paid(dr * o.V, o.X, o.lim); } rain[n] = L; });
  lib.hails.forEach((e, n) => { let L = 0; for (const o of objs) if (inSwath(e, o.gx, o.gy)) { const dr = drHail(e.z, o.vul); if (dr > 0) L += paid(dr * o.V, o.X, o.lim); } hail[n] = L; });
  lib.winds.forEach((e, n) => { let L = 0; for (const o of objs) { const dr = drWind(e.g, o.h, o.vul); if (dr > 0) L += paid(dr * o.V, o.X, o.lim); } wind[n] = L; });
  let tiv = 0; for (const o of objs) tiv += Math.min(o.V, o.lim); return { fire, rain, hail, wind, tiv, n: objs.length, fireCls: lib.fires.map(f => f.c) };
}

// Simulate Y years. R = annual rates (from hazard.rates). Returns per-year arrays.
export function simulate(elt, R, Y, seed) {
  const r = makeRng(seed).next, byCls = [[], [], [], []]; elt.fireCls.forEach((c, i) => byCls[c].push(i));
  const agg = new Float64Array(Y), occ = new Float64Array(Y), evs = [];
  for (let y = 0; y < Y; y++) { const list = [];
    for (let c = 0; c < 4; c++) { const n = poisson(R.fireCls[c], r); for (let j = 0; j < n; j++) { const id = byCls[c][(r() * byCls[c].length) | 0]; list.push(['fire', id, elt.fire[id], c]); } }
    for (const p of ['rain', 'hail', 'wind']) { const n = poisson(R[p], r), arr = elt[p]; for (let j = 0; j < n; j++) { const id = (r() * arr.length) | 0; list.push([p, id, arr[id], 0]); } }
    let a = 0, m = 0; for (const e of list) { a += e[2]; if (e[2] > m) m = e[2]; } agg[y] = a; occ[y] = m; evs.push(list); }
  return { Y, agg, occ, evs };
}
export const RPS = [2, 5, 10, 25, 50, 100, 200, 250, 500];
export function quantile(sorted, q) { if (!sorted.length) return 0; const k = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length))); return sorted[k]; }
export function curves(sim) {
  const a = Float64Array.from(sim.agg).sort(), o = Float64Array.from(sim.occ).sort();
  const aal = sim.agg.reduce((s, v) => s + v, 0) / sim.Y;
  const rp = {}, rpA = {}; for (const T of RPS) { rp[T] = quantile(o, 1 - 1 / T); rpA[T] = quantile(a, 1 - 1 / T); }
  // convergence check: 1-in-200 OEP from each half of the sample
  const h = sim.Y >> 1, h1 = Float64Array.from(sim.occ.slice(0, h)).sort(), h2 = Float64Array.from(sim.occ.slice(h)).sort();
  const tvar = (() => { const k = Math.floor(0.995 * sim.Y); let s = 0, n = 0; for (let i = k; i < a.length; i++) { s += a[i]; n++; } return n ? s / n : 0; })();
  return { aal, rp, rpA, conv: [quantile(h1, .995), quantile(h2, .995)], tvar995: tvar, maxYear: a[a.length - 1] };
}

// Tower: {R: retention, layers:[{lim, reinst}], bond:{lim, minCls:3, minHa}}
// Each layer responds per occurrence above its attachment; reinst = number of reinstatements.
export function recoverYear(list, tw, fires) {
  let rec = 0, net = 0, gross = 0; const uses = tw.layers.map(l => 1 + (l.reinst ?? 1)); const by = tw.layers.map(() => 0); let bond = 0, bondUsed = 0;
  const sorted = list.slice();
  for (const e of sorted) { const L = e[2]; gross += L; let att = tw.R, got = 0;
    tw.layers.forEach((l, i) => { if (l.lim > 0 && uses[i] > 0) { const x = Math.min(Math.max(L - att, 0), l.lim); if (x > 0) { uses[i]--; got += x; by[i] += x; } } att += l.lim; });
    if (tw.bond && tw.bond.lim && !bondUsed && e[0] === 'fire' && e[3] >= (tw.bond.minCls ?? 3) && (!fires || fires[e[1]].areaHa >= (tw.bond.minHa || 0))) { bond = tw.bond.lim; bondUsed = 1; }
    rec += got; net += L - got; }
  return { rec, net: net - bond, gross, by, bond };
}
export function towerStats(sim, tw, fires) {
  const nets = new Float64Array(sim.Y), byS = tw.layers.map(() => 0); let rec = 0, bond = 0, bondHits = 0, exhaust = tw.layers.map(() => 0);
  for (let y = 0; y < sim.Y; y++) { const o = recoverYear(sim.evs[y], tw, fires); nets[y] = o.net; rec += o.rec; bond += o.bond; if (o.bond) bondHits++;
    o.by.forEach((v, i) => { byS[i] += v; if (v >= tw.layers[i].lim * (1 + (tw.layers[i].reinst ?? 1)) - 1) exhaust[i]++; }); }
  const sorted = Float64Array.from(nets).sort();
  return { expRec: rec / sim.Y, expLayer: byS.map(v => v / sim.Y), expBond: bond / sim.Y, bondP: bondHits / sim.Y, exhaustP: exhaust.map(v => v / sim.Y),
    expNet: nets.reduce((a, b) => a + b, 0) / sim.Y, net995: quantile(sorted, 0.995), net99: quantile(sorted, 0.99), netsSorted: sorted };
}
// Layer pricing: expected loss x market multiplier x load, plus a minimum rate on line.
// V2 balance change (28 Nov 2026): the reinsurer's margin is lower than V1's, which left the Mutual paying
// about 77% of its premium for reinsurance and losing money every average year. V1 used loads of
// 1.2 + 0.15 x layer and minimum rates on line of [2.0%, 1.1%, 0.7%, 0.5%]; the V1 values are kept in V1_REINS.
export const REINS = { load: i => 1.1 + 0.1 * i, minRol: [0.012, 0.006, 0.004, 0.003] };
export const V1_REINS = { load: i => 1.2 + 0.15 * i, minRol: [0.02, 0.011, 0.007, 0.005] };
export function priceTower(stats, tw, market, P = REINS) {
  const m = market.mult, prem = tw.layers.map((l, i) => { if (!l.lim) return 0; const el = stats.expLayer[i]; const minRol = P.minRol[i] ?? P.minRol[P.minRol.length - 1]; return el * P.load(i) * m * (market.loads?.[i] ?? 1) + minRol * l.lim * m; });
  const bondPrem = tw.bond && tw.bond.lim ? stats.expBond * 1.6 + 0.018 * tw.bond.lim : 0;
  return { layers: prem, bond: bondPrem, total: prem.reduce((a, b) => a + b, 0) + bondPrem };
}

// One Monte Carlo request (used by the worker, and by the main thread if workers are unavailable)
export function runMC(LIB, m) {
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const elt = buildELT(LIB, m.objs), sim = simulate(elt, m.R, m.Y, m.seed), cv = curves(sim);
  const towers = (m.towers || []).map(tw => { const st = towerStats(sim, tw, LIB.fires); const pr = priceTower(st, tw, m.market); const { netsSorted, ...rest } = st; return { ...rest, price: pr }; });
  const byP = { fire: 0, rain: 0, hail: 0, wind: 0 }; for (const ev of sim.evs) for (const x of ev) byP[x[0]] += x[2]; for (const k in byP) byP[k] /= sim.Y;
  const occ = Float64Array.from(sim.occ).sort(), agg = Float64Array.from(sim.agg).sort(), ep = [];
  for (const T of [1.5, 2, 3, 5, 7, 10, 15, 20, 30, 50, 75, 100, 150, 200, 300, 500, 1000]) { const q = 1 - 1 / T; ep.push([T, occ[Math.min(occ.length - 1, Math.floor(q * occ.length))], agg[Math.min(agg.length - 1, Math.floor(q * agg.length))]]); }
  return { ...cv, towers, byP, ep, tiv: elt.tiv, n: elt.n, Y: m.Y, ms: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) };
}

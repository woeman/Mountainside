// Property development: land, engineering, costs, feasibility, financing, construction, sales.
// All dollar figures are simulated 2027 AUD estimates for a game, not professional advice.
import { clamp, gauss, money } from '../core/util.js';
import { TYPES, STANDARDS, MITIGATION } from './catalog.js';
import { marketValue } from './economy.js';
import { estateLots } from '../geo/estate.js';

// Stamp duty on land: the NSW transfer duty scale for 2026-27 (Revenue NSW, contracts from 1 July 2026). The
// thresholds are indexed to prices each July in real life; here they move with the game's price level. Premium
// duty on homes above $3.87m and the foreign purchaser surcharge are left out. V1 charged a flat 5.5% (STAMP),
// which is only the top marginal rate; S.scen.v1Money keeps that for the V1 baseline test.
const DUTY_SCALE = [[1290000, 52237, 0.055], [387000, 11602, 0.045], [103000, 1662, 0.035], [38000, 525, 0.0175], [18000, 225, 0.015], [0, 0, 0.0125]];
export function transferDuty(price, index = 1) {
  const v = Math.max(0, price) / index; for (const [from, base, rate] of DUTY_SCALE) if (v > from) return Math.round((base + (v - from) * rate) * index); return 0;
}
export const stampDuty = (S, price) => (S.scen && S.scen.v1Money) ? price * STAMP : transferDuty(price, S.econ.cpi || 1);
export const STAMP_LABEL = 'NSW scale';
export const STAMP = 0.055, FEES = 0.09, CONTING = 0.06, SELL_COST = 0.026, EST_FEE = 0.012, MARGIN = 0.032;
// S.econ.spread is only set in a game linked to the OzBot hub: the part of the national lending margin that is out of the ordinary.
export const devRate = S => S.econ.cash + MARGIN + (S.econ.spread || 0) + (S.policy?.rateAdj || 0) + (S.policy && S.day < (S.policy.rateUntil || 0) ? S.policy.rateTmp || 0 : 0);           // construction loan rate
export const invRate = S => S.econ.cash + 0.0235 + (S.econ.spread || 0);          // investment loan rate
// The bank's overdraft: what a negative cash balance costs. An unsecured business overdraft sits well above secured
// lending, so it is the cash rate plus 8 points (plus any unusual national lending margin in a linked game).
export const OVERDRAFT_MARGIN = 0.08, OVERDRAFT_MIN = 250000, OVERDRAFT_SHARE = 0.15;
export const overdraftRate = S => S.econ.cash + OVERDRAFT_MARGIN + (S.econ.spread || 0);

// englobo land price for a site, $ (simulated)
export function landPrice(S, a) {
  const perM2 = 30 * (1 + 1.5 * a.view) * (1 / (1 + a.dRoad / 700)) * (1 / (1 + a.dTown / 7000)) * (1 - Math.min(0.55, a.slope / 36)) * (1 + 0.6 * Math.exp(-a.dLake / 350)) * S.econ.priceIdx;
  return Math.round(Math.max(18, perM2) * a.area / 1000) * 1000;
}
export function capacity(a, type, mit, cap) {
  const T = TYPES[type]; const usable = a.area * (1 - 0.75 * a.steepShare) * (mit && mit.apz ? MITIGATION.apz.capF : 1) * 0.62; // 38% to roads, open space
  return clamp(Math.floor(usable / T.lot), 0, Math.max(1, Math.round(cap * (T.dwellings > 1 ? 0.25 : T.lot > 1000 ? 0.55 : 1))));
}
// How much of a site is still free: each building planned or built on it counts against what the site can take of
// its type. 1 is empty land, 0 is full. (A site that is full and sold is no longer ours to build on.)
export function siteRoom(S, site, a) {
  let used = 0;
  for (const pr of S.projects) if (pr.siteId === site.id) used += pr.plan.units / Math.max(1, capacity(a, pr.plan.type, pr.plan.mit, site.cap));
  return Math.max(0, 1 - used);
}
// the most buildings of this type the free part of the site can still take
export const siteCap = (S, site, a, type, mit) => Math.floor(capacity(a, type, mit, site.cap) * siteRoom(S, site, a) + 1e-6);
// place units on the best cells of the site (gentle, with views), spread out
// On the Mountainside estate the units go on its surveyed lots (geo/estate.js), the free ones nearest the entrance
// first; `taken` lists grid positions already built on.
export function layoutUnits(T, site, a, type, n, taken = []) {
  if (site.estate) { const free = estateLots(site.id).filter(l => !taken.some(t => Math.hypot(t.gx - l.gx, t.gy - l.gy) < 0.3));
    if (free.length) { const out = []; for (let k = 0; k < n; k++) { const l = free[k % free.length], j = Math.floor(k / free.length), i = T.idx(l.gx, l.gy);
        out.push({ gx: l.gx + j * 0.18, gy: l.gy + j * 0.12, slope: T.slope[i], i, rot: l.rot, lot: l.no }); } return out; } }
  const ty = TYPES[type]; const cells = a.cells.filter(i => !T.water[i]).map(i => ({ i, x: i % T.W + .5, y: (i / T.W | 0) + .5, s: T.slope[i] * 1.0 - T.view[i] * 8 + (T.bcount[i] ? 50 : 0) }));
  for (const c of cells) if (T.hand[c.i] < 2.5) c.s += 25 - T.hand[c.i] * 4; cells.sort((p, q) => p.s - q.s);
  const minD = Math.max(0.55, Math.sqrt(ty.lot) / T.CELL * 0.9), out = [];
  for (const c of cells) { if (out.length >= n) break; if (out.every(o => Math.hypot(o.x - c.x, o.y - c.y) >= minD)) out.push(c); }
  // fill remaining with sub-cell offsets if the site is dense
  let k = 0; while (out.length < n && cells.length) { const c = cells[k++ % cells.length]; out.push({ i: c.i, x: c.x + ((k * 0.37) % 1 - .5) * .8, y: c.y + ((k * 0.61) % 1 - .5) * .8 }); }
  return out.map(o => ({ gx: o.x, gy: o.y, slope: T.slope[o.i], i: o.i, rot: (Math.atan2(o.x - site.x, o.y - site.y)) }));
}
// Liam: engineering assessment
export function engineering(S, a, type, n, mit) {
  const T = TYPES[type], lotF = Math.sqrt(T.lot / 650);
  const sw = (22000 + 2400 * Math.max(0, a.slope - 3) ** 1.35) * lotF * (a.slopeMax > 26 ? 1.25 : 1);
  const road = a.dRoad * 1100 * (1 + a.slope / 15) + (n > 2 ? n * 14000 * (T.dwellings > 1 ? 0.5 : 1) : 0);
  const svc = (26000 * (a.dTown > 8000 ? 1.3 : 1) + 21000) * n * Math.max(1, T.dwellings * 0.55);
  const verdict = a.slope > 22 ? 'very-steep' : a.slope > 15 ? 'steep' : a.slope > 8 ? 'moderate' : 'gentle';
  return { siteworks: Math.round(sw * n), perUnit: Math.round(sw), road: Math.round(road), services: Math.round(svc), verdict, retainingAdvised: a.slope > 14, drainageAdvised: a.hand < 2.5 || a.accMax > 1500 };
}
export function constructionCost(S, a, type, std) {
  const T = TYPES[type], remote = 1 + Math.min(0.12, a.dTown / 60000), alpine = a.elev > 1200 ? 1.06 : 1;
  return T.gfa * T.cost * STANDARDS[std].costF * S.econ.cci * remote * alpine;
}
export function mitigationCost(S, a, type, n, mit) {
  const T = TYPES[type], ctx = { areaHa: a.area / 1e4, units: n * Math.max(1, T.dwellings * .5), slope: a.slope, dRoad: a.dRoad };
  let up = 0, upkeep = 0; const items = [];
  for (const [k, on] of Object.entries(mit || {})) { if (!on) continue; const d = MITIGATION[k];
    const c = d.cost ? d.cost(ctx) : d.perUnit(T) * n; up += c; if (d.upkeep) upkeep += d.upkeep(ctx); items.push([d.name, Math.round(c * S.econ.cci)]); }
  return { up: Math.round(up * S.econ.cci), upkeep: Math.round(upkeep), items };
}
export function buildMonths(S, type, n) { const T = TYPES[type]; return Math.round(T.months * (1 + 0.32 * Math.log2(1 + (n - 1) / 2.5)) / clamp(S.econ.labour, 0.5, 1.1)); }

// value of one unit on completion (sale value of the whole building for multi-dwelling types)
export function unitValue(S, a, type) { const T = TYPES[type]; const v = marketValue(S, T, {}, a); return T.dwellings > 1 && type === 'apartments' ? v * T.dwellings : v; }
// annual net operating income for held properties
export function heldIncome(S, a, type, tenure, n) {
  const T = TYPES[type], E = S.econ, view = 0.8 + 0.5 * a.view;
  if (tenure === 'rent') { const wk = T.perBed ? T.rentWk * T.beds : T.rentWk * (type === 'apartments' ? T.dwellings : 1); return { gross: wk * 52 * E.rentIdx * view * 0.96 * n, opexF: 0.27 }; }
  if (tenure === 'str') { const nights = 365 * 0.47 * E.tourTrend; const adr = T.adr * view * (type === 'apartments' ? T.dwellings : 1); return { gross: adr * nights * n * E.cpi, opexF: 0.42 }; }
  if (tenure === 'operate') { const keys = T.rooms || T.beds, nights = 365 * 0.52 * E.tourTrend; return { gross: keys * T.adr * view * nights * n * E.cpi, opexF: 0.63 }; }
  if (tenure === 'lease') return { gross: T.gfa * T.leaseM2 * n * E.cpi * (0.9 + 0.2 * E.prosperity), opexF: 0.12 };
  return { gross: 0, opexF: 0 };
}
export const CAP_RATE = { rent: 0.052, str: 0.06, operate: 0.075, lease: 0.065, sell: 0.05 };

// The full estimate behind Ollie's quote, Liam's engineering and Leila's feasibility
export function estimate(S, site, a, plan, opts = {}) {
  const T = TYPES[plan.type], n = plan.units, own = S.sites[site.id]?.owned;
  // land already bought still counts in the feasibility (at what we paid), it just needs no new cash
  const land = own ? (S.sites[site.id].landValue ?? landPrice(S, a)) : landPrice(S, a), stamp = own ? (S.sites[site.id].landValue === 0 ? 0 : S.sites[site.id].duty ?? stampDuty(S, land)) : stampDuty(S, land);
  const eng = engineering(S, a, plan.type, n, plan.mit);
  const unitBuild = constructionCost(S, a, plan.type, plan.std);
  const scale = n >= 20 ? 0.9 : n >= 10 ? 0.94 : n >= 5 ? 0.97 : 1;
  const build = unitBuild * scale * n * (opts.costF || 1);
  const mit = mitigationCost(S, a, plan.type, n, plan.mit);
  const grant = plan.type === 'worker' && S.campaign?.flags?.workerGrant ? Math.round(build * 0.3) : 0; // Key Worker Housing grant from the regional fund
  const fees = build * FEES, cont = build * CONTING;
  const cwRate = 0.0042 * (1 + (opts.hazRate || 0) * 40);
  const cwIns = build * cwRate * (1 + (buildMonths(S, plan.type, n) - 12) / 24) * (opts.premF || 1);
  const months = buildMonths(S, plan.type, n) + Math.round(opts.delay || 0), approvals = n > 12 ? 4 : n > 4 ? 3 : 2;
  const uv = unitValue(S, a, plan.type) * (opts.priceF || 1), grv = uv * n;
  const pre = land + stamp + eng.siteworks + eng.road + eng.services + build + mit.up + fees + cont + cwIns - grant;
  const debtShare = clamp(1 - (plan.equityShare ?? 0.4), 0, 0.7);
  const debt = Math.max(0, pre - land - stamp) * debtShare;
  const rate = devRate(S) + (opts.rateBump || 0);
  const finance = debt * EST_FEE + debt * 0.55 * rate * (months + approvals) / 12;
  const sellCosts = plan.tenure === 'sell' ? grv * SELL_COST : 0;
  const tdc = pre + finance + sellCosts;
  let revenue = grv, noi = 0, value = grv;
  if (plan.tenure !== 'sell') { const inc = heldIncome(S, a, plan.type, plan.tenure, n); noi = inc.gross * (1 - inc.opexF) - mit.upkeep - (opts.premium || 0) * ((opts.premF || 1) - 1); // premF: a what-if; the base case leaves the premium out, so only the extra counts
    // dwellings are valued on comparable sales; businesses on capitalised income
    value = (plan.tenure === 'operate' || plan.tenure === 'lease' || plan.type === 'worker') ? Math.max(0, noi / CAP_RATE[plan.tenure]) : grv; revenue = value; }
  else revenue = grv - (opts.premium || 0) * ((opts.premF || 1) - 1) * 0.5;
  const profit = revenue - tdc, margin = profit / tdc, equity = tdc - debt - (plan.tenure === 'sell' ? sellCosts : 0);
  return {
    n, T, land, stamp, eng, grant, unitBuild, build, mit, fees, cont, cwIns, finance, sellCosts, tdc, pre, months, approvals, uv, grv, debt, rate, noi, value, revenue, profit, margin,
    roe: profit / Math.max(1, equity), breakEvenUnit: (tdc) / n, yieldOnCost: noi / tdc, equity,
    lines: [['Land acquisition', land], ['Stamp duty', stamp], ['Site preparation and earthworks', eng.siteworks], ['Access and internal roads', eng.road], ['Utilities and council contributions', eng.services],
      ['Construction (labour and materials)', build], ...(grant ? [['Key Worker Housing grant', -grant]] : []), ['Risk mitigation', mit.up], ['Professional and planning fees', fees], ['Contingency', cont], ['Construction insurance', cwIns], ['Finance costs', finance], ['Marketing and agents', sellCosts]],
  };
}
export function sensitivities(S, site, a, plan, base) {
  const run = o => estimate(S, site, a, plan, { hazRate: base.hazRate, ...o }); // the same hazard loading as the base case, so each row differs from it only by its own change
  return [
    ['Construction costs +15%', run({ costF: 1.15 })], ['Sale prices −10%', run({ priceF: 0.9 })], ['Six-month delay', run({ delay: 6 })],
    ['Interest rates +2 points', run({ rateBump: 0.02 })], ['Insurance premiums double', run({ premium: base.premium || 0, premF: 2 })],
  ].map(([k, e]) => ({ k, profit: e.profit, margin: e.margin }));
}

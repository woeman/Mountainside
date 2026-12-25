// Insurance: risk objects, technical pricing, competing insurers, underwriting, policy choice.
// Adapted from Harbourline Mutual's techOf / fillQuote / pick / renewPolicy architecture,
// extended with sums insured, peril exclusions, mitigation-driven vulnerability and
// separate replacement cost versus market value.
import { clamp } from '../core/util.js';
import { INSURERS, STANDARDS, MITIGATION } from './catalog.js';
import { siteHaz, objEAL, attritional, rates } from './hazard.js';

export const EXPENSE_RATIO = 0.22;   // mutual's operating expenses as share of premium
export const CAP_COST = 0.08;        // cost of capital held against tail risk (annual)

// vulnerability vector for a building given construction choices and site mitigation
export function vulOf(p) {
  const st = STANDARDS[p.std || 'std'], m = p.mit || {};
  let fire = st.fireV * (p.old ? 1.12 : 1), flood = 1, slip = 1, hail = 1, wind = p.old ? 1.1 : 1;
  for (const k of Object.keys(m)) if (m[k]) { const d = MITIGATION[k]; if (d.fire) fire *= d.fire; if (d.flood) flood *= d.flood; if (d.slip) slip *= d.slip; if (d.hail) hail *= d.hail; }
  const brig = (p.dTown ?? 3000) < 4000 ? 0.6 : (p.dTown ?? 3000) < 12000 ? 0.9 : 1.05;
  return { fire, flood, slip, hail, wind, brig: brig * (m.access ? 0.92 : 1), floor: m.elevated ? 1.4 : 0.3 };
}
export function riskObj(G, p) {
  if (!p._h) p._h = siteHaz(G, p.gx, p.gy, p.devSlope);
  return { k: p._h.k, gx: p.gx, gy: p.gy, V: p.V, vul: vulOf(p), h: p._h, X: p.pol ? p.pol.X : 0, lim: p.pol ? p.pol.SI : p.V, excl: p.pol ? p.pol.excl : null };
}
// model view of risk: insurers update climate assumptions at their own pace
export function modelRates(S, view = 'model') {
  const yrs = view === 'true' ? S.day / 360 : S.modelYear;
  const cf = 1 + S.climate.trend * yrs; const ensoW = view === 'true' ? { [S.enso]: 1 } : { nino: .25, neutral: .5, nina: .25 };
  const R = rates(ensoW, { fire: cf * S.climate.fire, rain: (1 + .5 * (cf - 1)) * S.climate.rain, hail: S.climate.hail, wind: S.climate.wind }); R.key = view + ':' + yrs.toFixed(2) + ':' + (view === 'true' ? S.enso : '') + ':' + S.climate.fire + S.climate.rain + S.climate.hail; return R;
}
// Technical (expected) cost of one policy: catastrophe EAL above excess + attritional
export function techCost(G, lib, R, p, X, SI, excl) {
  const key = `${R.key}|${X}|${SI ?? p.V}|${excl && excl.rain ? 1 : 0}|${p.std}|${JSON.stringify(p.mit || {})}|${p.V}`; if (p._tk === key && p._tc) return p._tc;
  const o = riskObj(G, p); o.X = X; o.lim = SI ?? p.V;
  const e = objEAL(lib, R, o.h, o, X, o.lim);
  if (excl && excl.rain) { e.total -= e.rain; e.rain = 0; }
  const att = attritional(o, o.h, X);
  const res = { cat: e.total, att, byPeril: e, rate: (e.total + att) / Math.max(1, p.V), catRate: e.total / Math.max(1, p.V) }; p._tk = key; p._tc = res; return res;
}
// Quote from a corporate insurer (null = declined)
export function insurerQuote(S, key, t, p, X) {
  const I = INSURERS[key], st = S.ins[key]; if (!st || st.withdrawn) return null;
  const maxRate = I.maxRate * (st.appetite ?? 1);
  if (t.catRate > maxRate) return null;
  if (key === 'meridian' && st.n >= (st.capN ?? 650) && !(p.pol && p.pol.ins === 'meridian')) return null; // a new entrant with limited capacity
  const conc = p.concF ?? 1; // portfolio concentration loading for big precincts
  const prem = (t.cat * conc * (key === 'summit' ? 1 : 1) + t.att) * I.load * st.mult / (1 - I.exp) * 0.82 + 180;
  return Math.round(prem);
}
// Why a corporate insurer will not quote, in a few plain words (for the planner and for notes). '' if it would quote.
export function declineReason(S, key, t, p) {
  const I = INSURERS[key], st = S.ins[key]; if (!st) return 'not available';
  if (st.withdrawn) return 'has stopped writing new cover in the region';
  if (t && t.catRate > I.maxRate * (st.appetite ?? 1)) return 'the modelled risk is above its limit';
  if (key === 'meridian' && st.n >= (st.capN ?? 650) && !(p && p.pol && p.pol.ins === 'meridian')) return 'it has taken on as many homes here as it wants, so it is not accepting new ones';
  return '';
}
// ---- Mutual capacity (V2 balance change, 28 Nov 2026) ----
// Capital is capacity: the Mutual stops accepting NEW homes once taking more would push its expected
// solvency below its limit (default 130%, like a real insurer's risk appetite). Existing customers always
// renew. The estimate scales the capital requirement and next July's reinsurance bill with the premium book,
// using the ratios measured at the last reinsurance binding (or cautious defaults before the first one).
// capLimit = 0 switches it off, which reproduces V1's rules (the V1 baseline test does this).
export const MUTUAL_CAP_LIMIT = 1.3;
export const MUTUAL_SCR_MIN = 1.5e6;            // the regulator's minimum capital requirement (same as the tower panel)
const DEF_SCR_RATIO = 1.2, DEF_REINS_RATIO = 0.6; // capital requirement and reinsurance cost per $ of premium before the first binding
const SCR_RATIO_FLOOR = 0.85;                   // the model's 1-in-200 estimate is noisy, so the limit never assumes less than this
// Projected solvency at the next 1 July renewal for a premium book B. If an average year breaks even, the premium
// still to be earned before July pays that share of next July's reinsurance bill, so only the rest of the bill is
// set aside: none just after 1 July, all of it just before (or when cover has lapsed or was never bought).
function capParts(S) {
  const m = S.mutual, cap = S.acc.mutual.cash - (m.outstanding || 0), scrR = Math.max(m.scrRatio ?? DEF_SCR_RATIO, SCR_RATIO_FLOOR);
  const reR = (m.reinsRatio ?? DEF_REINS_RATIO) * (S.reins?.mult ?? 1) / (m.reinsMultAtBind ?? 1);
  const toJuly = (180 - (S.day % 360) + 360) % 360, f = m.rnPending || !m.bound ? 1 : 1 - toJuly / 360;
  return { cap, scrR, reR: reR * f };
}
export function mutualSolvencyEst(S, B = S.mutual?.book || 0) {
  if (!S.mutual || S.mutual.dead) return 0; const { cap, scrR, reR } = capParts(S); return (cap - reR * B) / Math.max(MUTUAL_SCR_MIN, scrR * B);
}
export function mutualCapacity(S) {
  const m = S.mutual; if (!m || m.dead) return { lim: 0, max: 0, book: 0, room: 0 };
  const lim = m.capLimit ?? MUTUAL_CAP_LIMIT; const book = m.book || 0; if (!lim) return { lim: 0, max: Infinity, book, room: Infinity };
  const { cap, scrR, reR } = capParts(S);
  // largest book B with (cap - reR * B) / max(SCR_MIN, scrR * B) >= lim
  const max = Math.max(0, Math.min(cap / (lim * scrR + reR), reR > 0 ? (cap - lim * MUTUAL_SCR_MIN) / reR : cap >= lim * MUTUAL_SCR_MIN ? Infinity : 0));
  return { lim, max, book, room: max - book };
}
// Mutual quote: Harbourline's blend of community rating and risk rating
export function mutualQuote(S, t, p) {
  const m = S.mutual; if (!m || m.dead) return null;
  const blended = (1 - m.k) * (S.stats.avgRate ?? 0.004) + m.k * t.rate;
  let prem = p.V * blended * m.price / (1 - EXPENSE_RATIO) + 120;
  if (!(p.pol && p.pol.ins === 'mutual') && (m.capLimit ?? MUTUAL_CAP_LIMIT) && mutualCapacity(S).room < prem) return null; // full: no new homes
  const hi = t.rate > 0.012; const sub = hi ? prem * (m.sub || 0) : 0;
  return { prem: Math.round(prem), sub: Math.round(sub), net: Math.round(prem - sub) };
}
// what a household will pay for home insurance (simulated)
export function wtpOf(p) { const h = ((p.id * 2654435761) >>> 0) % 997 / 997; return p.V * (p.owner === 'player' ? 0.03 : 0.0055 + 0.012 * h) + 350; }

// Alex's underwriting assessment of a planned or existing development
export function underwrite(S, G, lib, plan, units) {
  const R = modelRates(S);
  const ts = units.map(u => techCost(G, lib, R, u, plan.X ?? 2000, u.V));
  const V = units.reduce((s, u) => s + u.V, 0), cat = ts.reduce((s, t) => s + t.cat, 0), att = ts.reduce((s, t) => s + t.att, 0);
  const rate = cat / Math.max(1, V);
  const by = { fire: 0, rain: 0, hail: 0, wind: 0 }; for (const t of ts) for (const k in by) by[k] += t.byPeril[k];
  const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  const cond = [], notes = [];
  let outcome = 'standard';
  const fireShare = by.fire / Math.max(1, cat);
  if (rate > 0.0035) outcome = 'loaded';
  if (fireShare > .5 && rate > 0.005 && (plan.std || 'std') === 'std' && !plan.mit?.apz) { outcome = 'mitigation'; cond.push({ k: 'std', v: 'bal29', t: 'Build to BAL-29 or better' }); cond.push({ k: 'apz', t: 'or establish defensible space' }); }
  if (rate > 0.009) { outcome = 'excess'; notes.push('A higher excess of $10,000 applies.'); }
  if (units.length >= 20 && fireShare > .4 && !plan.mit?.access) { cond.push({ k: 'access', t: 'A second emergency access road for a precinct this size' }); if (outcome === 'standard' || outcome === 'loaded') outcome = 'referral'; }
  const slipShare = ts.reduce((s, t) => s + 0, 0);
  const avgSusc = units.reduce((s, u) => s + (riskObj(G, u).h.susc), 0) / Math.max(1, units.length);
  let exclSlip = false, exclFlood = false;
  if (avgSusc > 0.25 && !plan.mit?.retaining) { exclSlip = true; notes.push('Landslip is excluded until the retaining and stabilisation works are certified.'); if (outcome === 'standard') outcome = 'restricted'; }
  if (by.rain / Math.max(1, V) > 0.004 && !plan.mit?.elevated && !plan.mit?.drainage) { exclFlood = true; notes.push('Flood is excluded: the modelled depth is too high without raised floors or better drainage.'); outcome = 'restricted'; }
  if (rate > INSURERS.sag.maxRate) outcome = 'declined';
  const sagPrem = outcome === 'declined' ? null : Math.round(units.reduce((s, u, i) => s + (ts[i].cat * (units.length > 12 ? 1.12 : 1) + ts[i].att) * INSURERS.sag.load * S.ins.sag.mult / (1 - INSURERS.sag.exp) * .82 + 180, 0));
  return { rate, cat, att, V, by, top: top[0], outcome, cond, notes, sagPrem, exclSlip, exclFlood, perUnit: ts };
}
export const OUTCOME_TEXT = {
  standard: 'Standard acceptance', loaded: 'Accepted with a higher premium', mitigation: 'Accepted subject to mitigation', excess: 'Accepted with a higher excess',
  referral: 'Referred for additional assessment', restricted: 'Restricted cover (exclusions apply)', declined: 'Declined',
};

// choose an insurer for a property given quotes and willingness to pay (adverse selection lives here)
export function chooseCover(S, p, quotes, sticky) {
  const wtp = wtpOf(p); let best = null;
  for (const [k, q] of Object.entries(quotes)) { if (q == null) continue; const price = typeof q === 'object' ? q.net : q; if (price > wtp) continue;
    const f = sticky && p.pol && p.pol.ins === k ? 0.92 : 1; if (!best || price * f < best.price) best = { k, price: Math.round(price), q }; }
  return best;
}

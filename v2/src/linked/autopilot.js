// The manager who runs Harry's company when nobody is playing it from the hub. A steady, sensible developer:
// insure everything, keep a couple of projects going, never gear up too far, keep some buildings to rent so the
// company still earns when the land runs out, and return spare cash to investors. Grown from tools/bot.mjs.
// It only uses moves a player has (the same sim calls the screen makes), so the books always reconcile.
import * as GM from '../sim/game.js';
import * as D from '../sim/develop.js';
import { SITES, TYPES, INSURERS } from '../sim/catalog.js';
import { modelRates, techCost, insurerQuote } from '../sim/insurance.js';
import { runMC } from '../sim/cat.js';
import { riskObjs } from '../sim/context.js';
import { rescue, hasFailed, windUp } from './adapter.js';

const PREFER = ['apartments', 'townhouse', 'house', 'worker', 'chalet', 'lodge', 'shops', 'hotel'];
const HOLD_TENURE = { apartments: 'rent', townhouse: 'rent', house: 'rent', worker: 'rent', chalet: 'str', lodge: 'operate', shops: 'lease', hotel: 'operate' };
const MAX_GEARING = 0.5;       // no new project while debt is more than half of assets
const START_GAP = 3;           // months between project starts
const fireEmbargo = S => S.events.some(e => e.p === 'fire' && (e.state === 'warned' || e.state === 'striking'));
const analysis = (ctx, s) => { const c = ctx._sites || (ctx._sites = {}); return c[s.id] || (c[s.id] = ctx.T.analyseSite(s)); };

function insureAll(S, ctx) {
  if (fireEmbargo(S)) return;
  const R = modelRates(S);
  for (const u of S.props) {
    if (u.owner !== 'player' || u.pol || u.status === 'construction' || u.status === 'sold' || u.status === 'destroyed') continue;
    const t = techCost(ctx.G, ctx.lib, R, u, 2000, u.V); let best = null;
    for (const k of Object.keys(INSURERS)) { const q = insurerQuote(S, k, t, u, 2000); if (q != null && (!best || q < best[1])) best = [k, q]; }
    if (best && GM.spendable(S) > best[1]) GM.bindPlayerCover(S, u, best[0], 2000, u.V, best[1], {});
  }
}

// Share of a site already used, counting each finished or planned building against what the site can take of its type.
const siteUsed = (S, s, a) => 1 - D.siteRoom(S, s, a); // the same count the planner uses
function tryStart(S, ctx) {
  const P = S.link.pilot, months = Math.floor(S.day / 30);
  if (months - P.lastStart < START_GAP) return;
  const busy = S.projects.filter(p => p.stage === 'approval' || p.stage === 'construction');
  const cash = S.acc.dev.cash, debt = GM.debt(S), nw = GM.devNetWorth(S);
  if (busy.length >= (cash > 15e6 ? 3 : 2) || cash < 1.2e6 || debt / Math.max(1, nw + debt) > MAX_GEARING) return;
  // Once the company is well off, every third project is kept and rented. Before that every dollar is needed for the next one.
  const rich = nw > 20e6 && cash > 6e6, hold = rich && P.n % 3 === 2;
  const hurdle = months - P.lastStart > 24 && P.n ? 0.08 : 0.12; // margin on cost wanted; lower after two idle years
  let best = null;
  for (const s of [...SITES, ...S.custom]) {
    if (busy.some(p => p.siteId === s.id)) continue;
    const a = analysis(ctx, s), room = 1 - siteUsed(S, s, a); if (room <= 0.02) continue;
    for (const ty of PREFER) {
      if (!s.types.includes(ty)) continue;
      const mit = { apz: 1 }, cap = Math.floor(D.capacity(a, ty, mit, s.cap) * room + 1e-6); if (cap < 1) continue;
      if (!rich && !TYPES[ty].tenure.includes('sell')) continue; // shops, lodges and hotels cannot be sold on, so they tie up money
      const tenure = hold || !TYPES[ty].tenure.includes('sell') ? (TYPES[ty].tenure.includes(HOLD_TENURE[ty]) ? HOLD_TENURE[ty] : TYPES[ty].tenure[0]) : 'sell';
      for (const n of [...new Set([Math.min(cap, 12), Math.min(cap, 6), Math.min(cap, 3), 1])]) {
        const plan = { type: ty, units: n, std: 'std', mit, tenure, X: 2000, equityShare: tenure === 'sell' ? 0.35 : 0.45 };
        const e = D.estimate(S, s, a, plan); // e.equity is all the cash we must find, land included
        if (e.equity > cash * 0.8 || e.margin < (tenure === 'sell' ? hurdle : 0.06)) continue;
        // the bank's own test, the same one the player meets; land not yet bought has to be paid for out of the same money
        const lc = GM.lodgeCheck(S, e, e.fees * 0.2 + e.debt * D.EST_FEE + e.cwIns), landCash = S.sites[s.id].owned ? 0 : e.land + e.stamp;
        if (!lc.ok || (lc.need || 0) + (lc.busy || 0) + landCash > GM.spendable(S)) continue;
        if (tenure !== 'sell' && e.yieldOnCost < 0.045) continue; // not worth keeping: a plain house earns too little in rent
        if (!best || e.profit > best.e.profit) best = { s, a, plan, e };
        break;
      }
    }
  }
  if (!best) return;
  if (!S.sites[best.s.id].owned) { if (!GM.buyLand(S, best.s, best.a).ok) return; best.e = D.estimate(S, best.s, best.a, best.plan); }
  const r = GM.startProject(S, ctx.T, best.s, best.a, best.plan, best.e, { cw: { ins: 'sag', prem: Math.round(best.e.cwIns), X: 2000, excl: {} } });
  if (r.ok) { r.pr.cover = { ins: 'sag', X: 2000, excl: {} }; P.n++; P.lastStart = months; }
}

// Things the screen would ask the player about.
function decisions(S, ctx) {
  const m = S.mutual && !S.mutual.dead ? S.mutual : null;
  for (const d of S.decisions) {
    if (d.k === 'insolvency') {
      for (const pr of S.projects) if (pr.stage === 'complete' && pr.plan.tenure === 'sell') pr.priceCut = 1; // clear unsold stock
      if (S.acc.dev.cash < 0 && S.day - (S.lastRaise ?? -1e9) >= 720) { S.lastRaise = S.day; GM.post(S, 'dev', 2e6, 'capital', 'New equity from investors'); GM.post(S, 'external', -2e6, 'capital', ''); S.dilution = (S.dilution || 0) + 1; GM.note(S, 'Investors put in $2m to cover the shortfall.', 'warn', 'Leila'); }
    }
    if (d.k === 'mutual-insolvent' && m) { const need = Math.max(1e6, -GM.capOf(S) + 2e6); if (S.acc.dev.cash > need + 1e6) GM.transfer(S, 'dev', 'mutual', need, 'capital', 'Emergency capital injection'); else windUp(S); }
    if (d.k === 'mutual-regulator' && m) windUp(S);
  }
  // 1 July: renew the Mutual's reinsurance on the programme it already has.
  if (m && m.rnPending) {
    const objs = riskObjs(S, ctx.G, 'mutual');
    if (objs.length) {
      const res = runMC(ctx.lib, { objs, R: modelRates(S), Y: 4000, seed: 1000 + Math.floor(S.day / 30), towers: [m.tower], market: { mult: S.reins.mult, loads: m.loads } }), t = res.towers[0];
      const price = Math.min(t.price.total, Math.max(0, S.acc.mutual.cash)), scr = Math.max(t.net995, 0.12 * (m.book || 0), 1.5e6);
      GM.bindReinsurance(S, price, { scr, net995: t.net995 });
    } else m.rnPending = 0;
  }
  S.decisions = [];
}

// A year with nothing under way and not much in the bank: sell the most valuable building we kept, one every six months.
function sellToFund(S) {
  const P = S.link.pilot, months = Math.floor(S.day / 30);
  if (S.acc.dev.cash > 10e6 || months - P.lastStart < 12 || months - (P.lastSale ?? -999) < 6 || S.projects.some(p => p.stage === 'approval' || p.stage === 'construction')) return;
  const held = S.props.filter(u => u.owner === 'player' && u.projId && u.status === 'complete' && u.tenure !== 'sell' && !(u.dmg > 0)).sort((a, b) => b.mv - a.mv)[0];
  if (!held) return;
  const pr = S.projects.find(p => p.id === held.projId); if (!pr) return;
  GM.sellUnit(S, pr, held, held.mv); P.lastSale = months;
  GM.note(S, `Sold a ${TYPES[held.type].name.toLowerCase()} at ${pr.name} to pay for the next project.`, 'info', 'Harry');
}

// Spare cash goes back to the investors once a year, as the board's dividend resolution does.
function dividend(S) {
  const P = S.link.pilot, months = Math.floor(S.day / 30), spare = S.acc.dev.cash - 10e6;
  if (spare < 1e6 || months - P.lastDiv < 12 || S.projects.some(p => p.stage === 'approval')) return;
  const c = Math.round(spare * 0.5);
  GM.transfer(S, 'dev', 'external', c, 'dividend', 'Dividend to investors'); S.policy.dividends = (S.policy.dividends || 0) + c; P.lastDiv = months;
}

/** The manager's desk at the start of a month. */
export function pilotBefore(S, ctx) {
  decisions(S, ctx);
  insureAll(S, ctx);
  sellToFund(S);
  tryStart(S, ctx);
  dividend(S);
}
/** After the books close: the rules the standalone game applies from its screen each month. */
export function pilotAfter(S, ctx) {
  insureAll(S, ctx); // buildings finished this month are insured straight away, as arranged at lodgement
  S.campaign.neg = S.acc.dev.cash < 0 ? (S.campaign.neg || 0) + 1 : 0;
  if (hasFailed(S)) { rescue(S); GM.stats(S, ctx.T); }
}

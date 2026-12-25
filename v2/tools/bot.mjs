// Balancing bot: a reasonably sensible automated developer plays 2027–2050 in the headless
// simulation, so ambition targets can be checked against what a real strategy achieves.
// Usage: node tools/bot.mjs [seed] [style]   style = magnate | community | mixed
import { game, run, Gm, SITES, analyseSite, D, modelRates, techCost, insurerQuote } from '../tests/headless.mjs';
import * as T from '../src/geo/terrain.js';
import { INSURERS, TYPES } from '../src/sim/catalog.js';
import { pathStatus, metrics } from '../src/sim/paths.js';
const seed = +(process.argv[2] || 7), style = process.argv[3] || 'mixed';
const { S, c } = game(seed); if (process.argv.includes('--v1money')) S.scen.v1Money = 1; /* --v1money: the bank rules before 2.10, to compare */ const A = {}; for (const s of SITES) A[s.id] = analyseSite(s);
const prefer = { magnate: ['chalet', 'apartments', 'townhouse', 'house', 'hotel', 'lodge'], community: ['worker', 'apartments', 'townhouse', 'house'], mixed: ['apartments', 'worker', 'townhouse', 'chalet', 'house', 'lodge'] }[style];
function insureAll() { const R = modelRates(S);
  for (const u of S.props) { if (u.owner !== 'player' || u.pol || u.status === 'construction' || u.status === 'sold' || u.status === 'destroyed') continue;
    let best = null; for (const k of Object.keys(INSURERS)) { const t = techCost(c.G, c.lib, R, u, 2000, u.V); const q = insurerQuote(S, k, t, u, 2000); if (q != null && (!best || q < best[1])) best = [k, q]; }
    if (best && S.acc.dev.cash > best[1]) Gm.bindPlayerCover(S, u, best[0], 2000, u.V, best[1], {}); } }
function tryStart() {
  const busy = S.projects.filter(p => p.stage === 'approval' || p.stage === 'construction').length; if (busy >= 3) return;
  let best = null;
  for (const s of SITES) { if (S.projects.some(p => p.siteId === s.id && p.stage !== 'done')) continue; const own = S.sites[s.id].owned, a = A[s.id];
    if (S.projects.filter(p => p.siteId === s.id).length >= 3) continue;
    for (const ty of prefer) { if (!s.types.includes(ty)) continue; const per = TYPES[ty].dwellings > 1 ? 1 : 1; const maxU = Math.max(1, Math.floor(s.cap / (TYPES[ty].dwellings >= 12 ? 12 : TYPES[ty].dwellings >= 24 ? 24 : 1)));
      for (const n of [Math.min(maxU, 12), Math.min(maxU, 6), Math.min(maxU, 3), 1]) { const tenure = TYPES[ty].tenure.includes('sell') && style !== 'community' ? 'sell' : TYPES[ty].tenure[0];
        const plan = { type: ty, units: n, std: 'std', mit: { apz: 1 }, tenure, X: 2000, equityShare: 0.35 };
        const e = D.estimate(S, s, a, plan); const need = e.equity + (own ? 0 : 0); if (need > S.acc.dev.cash * 0.8 || !Gm.lodgeCheck(S, e, e.cwIns + e.fees * 0.2).ok /* the bank's rules, as the planner applies them */ || e.margin < (style === 'community' && ty === 'worker' ? -0.4 : 0.1)) continue;
        const sc = style === 'community' && ty === 'worker' ? (S.acc.dev.cash > 8e6 ? 1e9 : -1e9) : e.profit; if (!best || sc > best.sc) best = { s, a, plan, e, sc }; break; } } }
  if (!best) return; if (!S.sites[best.s.id].owned) { const r = Gm.buyLand(S, best.s, best.a); if (!r.ok) return; best.e = D.estimate(S, best.s, best.a, best.plan); if (!Gm.lodgeCheck(S, best.e, best.e.cwIns + best.e.fees * 0.2).ok) return; }
  const r = Gm.startProject(S, T, best.s, best.a, best.plan, best.e, { cw: { ins: 'sag', prem: Math.round(best.e.cwIns), X: 2000, excl: {} } }); if (r.ok) r.pr.cover = { ins: 'sag', X: 2000, excl: {} };
}
S.campaign.flags.workerGrant = 1;
for (let y = 0; y < 23; y++) {
  for (let m = 0; m < 12; m++) { insureAll(); tryStart(); run(S, c, 30); }
  const ps = pathStatus(S), x = ps.x;
  console.log(`${2028 + y} safer ${(x.safer*100).toFixed(0)}% nw ${(x.nw / 1e6).toFixed(1)}m gear ${(x.gearing * 100).toFixed(0)}% dw ${x.dwellings} beds ${x.workerBeds} local ${x.localHomes} margin ${(x.avgMargin * 100).toFixed(0)}% gap ${(x.gap * 100).toFixed(0)}% stress ${x.stress.toFixed(2)} unins ${(x.unInsShare * 100).toFixed(0)}% | ` + Object.values(ps.paths).map(p => `${p.k} ${Math.round(p.p * 100)}`).join(' '));
}

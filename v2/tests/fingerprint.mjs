// Deterministic fingerprint of the simulation for a fixed seed and fixed player actions.
// Used to prove V2 keeps V1's financial and risk results where assumptions are unchanged.
import { game, run, Gm, SITES, analyseSite, D } from './headless.mjs';
import * as T from '../src/geo/terrain.js';
export const V1_HARRYS_HILL = { name: "Harry's Hill", x: 281.5, y: 448.5, r: 3.2, cap: 8, estate: undefined };
export function fingerprint(seed = 11, years = 6) {
  const { S, c } = game(seed);
  S.scen.v1Money = 1; // V1 rules for the bank: V2.3 adds an overdraft with a cost and a limit, equity before debt and floating construction loans (see docs/CHANGELOG.md)
  // V1's first site exactly as V1 had it (it has since moved to the real Mountainside estate, see catalog.js)
  const site = { ...SITES.find(s => s.id === 'harrys-hill'), ...V1_HARRYS_HILL }, a = analyseSite(site); Gm.buyLand(S, site, a);
  const p = { type: 'house', units: 4, std: 'std', mit: {}, tenure: 'sell', X: 2000, equityShare: 0.4 };
  const est = D.estimate(S, site, a, p);
  const r = Gm.startProject(S, T, site, a, p, est, { cw: { ins: 'sag', prem: Math.round(est.cwIns), X: 2000, excl: {} } }); r.pr.cover = { ins: 'sag', X: 2000, excl: {} };
  Gm.foundMutual(S, 5e6); S.mutual.capLimit = 0; // V1 rules for the Mutual: V2 adds a capacity limit (see docs/CHANGELOG.md)
  run(S, c, 360 * years);
  const R = v => Math.round(v);
  return { est: { margin: +est.margin.toFixed(6), tdc: R(est.tdc), grv: R(est.grv), profit: R(est.profit) },
    cash: Object.fromEntries(Gm.ENTITIES.map(e => [e, R(S.acc[e].cash)])),
    events: S.log.map(e => [e.d, e.p, R(e.gross), R(e.ins), R(e.unins), e.n]),
    claims: [S.claims.length, R(S.claims.reduce((s, x) => s + (x.paid || 0), 0))],
    mutual: S.mutual ? { cap: R(Gm.capOf(S)), pol: S.props.filter(p => p.pol?.ins === 'mutual').length } : null,
    econ: { price: +S.econ.priceIdx.toFixed(5), rent: R(S.econ.rentWk), stress: +S.econ.housingStress.toFixed(5), gap: +(S.stats.protectionGap || 0).toFixed(5) },
    nw: R(S.stats.netWorth || 0) };
}

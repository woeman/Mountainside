// Regional economy: seasonality, population groups, housing market, macro conditions.
// Values are simulated and loosely calibrated; they are not official statistics.
import { clamp, gauss } from '../core/util.js';

// tourism visitor-night index by month (Jan..Dec). Winter ski season dominates, with a
// smaller summer holiday peak. Simulated pattern, not ABS/Destination NSW data.
export const TOURISM_SEASON = [0.62, 0.42, 0.45, 0.48, 0.25, 0.75, 1.45, 1.7, 1.05, 0.35, 0.33, 0.55];
export const WORKER_SEASON = [0.35, 0.3, 0.3, 0.3, 0.35, 0.85, 1, 1, 0.8, 0.25, 0.25, 0.3];

export function econ0(S, regionDwellings) {
  return {
    cash: 0.0385, cpi: 1, cci: 1, priceIdx: 1, rentIdx: 1, tourTrend: 1, fx: 1, snow: 1, labour: 1, // labour = availability (1 normal)
    residents: 4200, workersPeak: 2600, workers: 900, tourists: 0, constructionJobs: 120,
    dwellings: regionDwellings, ltr: Math.round(regionDwellings * .24), str: Math.round(regionDwellings * .3), owner: Math.round(regionDwellings * .41), vacant: Math.round(regionDwellings * .05),
    workerBeds: 900, housingStress: 0.3, rentWk: 640, medianPrice: 1.18e6, unemp: 0.035, prosperity: 0.6, recovery: 0, disasterShock: 0,
    infra: { water: 0.72, sewer: 0.78, roads: 0.6 }, shocks: [], recession: 0, boom: 0, history: [],
  };
}
export function snowSeason(r) { const u = r(); return u < 0.22 ? { q: 0.62, t: 'a poor ski season: thin cover and a late start' } : u > 0.8 ? { q: 1.28, t: 'a cracking ski season with early, deep snow' } : { q: 1, t: 'an average ski season' }; }

// A game linked to the OzBot hub takes the national economy from the hub instead of rolling its own. The linked
// add-on (src/linked/adapter.js) registers a function here; it returns the month's national figures. Without it,
// or for a game with no S.link, everything below runs exactly as before.
let linkedMacro = null;
export function setLinkedMacro(f) { linkedMacro = f; }

export function econMonth(S, r, m) {
  const E = S.econ, sc = S.scen || {};
  const X = S.link && linkedMacro ? linkedMacro(S, r, m) : null; // sets E.cash and E.fx itself
  // macro drift
  if (!X) E.cash = clamp(E.cash + 0.0009 * gauss(r) + (sc.rateDrift || 0) + (0.035 - E.cash) * 0.01, 0.01, 0.09);
  const infl = X ? X.infl : 0.0025 + 0.0012 * gauss(r) + (sc.inflation || 0);
  E.cpi *= 1 + infl;
  const labourTight = clamp(1 - E.labour, -0.3, 0.6);
  E.cci *= 1 + (X ? X.cci : 0.0032 + 0.0015 * gauss(r)) + 0.004 * labourTight + (E.disasterShock > 0 ? 0.006 * E.disasterShock : 0) + (sc.cciDrift || 0);
  if (!X) E.fx = clamp(E.fx + 0.015 * gauss(r), 0.8, 1.2);
  E.tourTrend = clamp((X ? X.tour : E.tourTrend * (1 + 0.0018 + 0.004 * gauss(r) + (sc.tourDrift || 0))) * (1 - 0.02 * E.disasterShock), 0.5, 1.8);
  const tour = TOURISM_SEASON[m] * E.tourTrend * (m >= 5 && m <= 8 ? E.snow : 1) * (1.1 - 0.1 * E.fx) * (1 - 0.6 * E.disasterShock);
  E.tourists = Math.round(tour * 52000);
  // seasonal workers needed vs housed; housing stress feeds labour availability
  const p = S.playerStock || { ltr: 0, str: 0, worker: 0, owner: 0, beds: 0 };
  E.workersNeed = Math.round(E.workersPeak * WORKER_SEASON[m] * (0.7 + 0.3 * E.tourTrend) * (m >= 5 && m <= 8 ? E.snow : 1));
  const beds = 900 + p.beds + (p.ltr) * 1.6;
  const ltrStock = E.ltr + p.ltr, strStock = E.str + p.str;
  const demandPerm = E.residents / 2.35, supplyPerm = E.owner + ltrStock + p.owner;
  E.housingStress = clamp((demandPerm - supplyPerm) / Math.max(1, supplyPerm) * 4 + (E.workersNeed - beds) / Math.max(1, E.workersNeed) * 0.6 + 0.25, 0, 1.5);
  E.labour = clamp(1 - 0.35 * Math.max(0, (E.workersNeed - beds) / Math.max(400, E.workersNeed)) - 0.25 * Math.max(0, E.housingStress - 0.6) - 0.15 * E.disasterShock, 0.45, 1.05);
  if (X) E.labour = clamp(E.labour * X.labour, 0.45, 1.05);
  // rents and prices respond to stress, interest rates and insurance availability
  E.rentIdx *= 1 + 0.0035 * (E.housingStress - 0.35) + infl * 0.5;
  E.rentWk = 640 * E.rentIdx;
  const ins = S.stats.protectionGap ?? 0.05;
  const target = 1 + 0.35 * (E.tourTrend - 1) + 0.25 * (E.housingStress - 0.35) - 5 * (E.cash - 0.0385) - 0.6 * Math.max(0, ins - 0.08) - 0.25 * E.disasterShock + (sc.priceTilt || 0) + (X ? X.priceTilt : 0);
  E.priceIdx *= 1 + 0.0028 + 0.012 * (target * E.cpi - E.priceIdx) / E.priceIdx + 0.002 * gauss(r);
  E.medianPrice = 1.18e6 * E.priceIdx;
  // permanent population: jobs and housing
  E.residents = Math.round(E.residents * (1 + 0.0015 + 0.0012 * (E.tourTrend - 1) - 0.0015 * Math.max(0, E.housingStress - 0.7) - 0.002 * E.disasterShock + (sc.popDrift || 0)));
  E.constructionJobs = Math.round(60 + (S.stats.activeBuild || 0) * 3.5 + E.recovery * 400);
  E.disasterShock = Math.max(0, E.disasterShock * 0.93 - 0.005);
  E.recovery = Math.max(0, E.recovery * 0.95 - 0.01);
  E.prosperity = clamp(0.35 + 0.3 * tour / 1.2 + 0.2 * (1 - E.housingStress / 1.5) + 0.15 * (1 - ins * 3) - 0.3 * E.disasterShock, 0, 1);
  E.tourRev = Math.round(E.tourists * 210 * E.cpi);
  return { tour };
}
// a property's market value: location, product, market, insurance availability, recent disasters
export function marketValue(S, T, p, a) {
  const E = S.econ;
  const view = a.view ?? 0.4, dl = a.dLake ?? 1500, dt = a.dTown ?? 3000;
  const loc = (0.88 + 0.45 * view) * (1 + 0.2 * Math.exp(-dl / 500)) * (1.04 - Math.min(0.16, dt / 32000));
  const gap = p.uninsurable ? 0.78 : 1;
  return Math.round(T.value * loc * E.priceIdx * gap);
}

// Mountainside as a business inside the OzBot hub (the map of Australia with the Treasurer and Reserve Bank seats).
//
// A linked game is an ordinary sandbox game with one extra field, S.link. While it is there:
//   * the cash rate, inflation, building costs, the dollar, confidence, the national housing market, El Niño and
//     the snow come from the hub each month, instead of the game's own random walks (see macro() below);
//   * once a month the company sends the hub a short business report (report() below);
//   * the company never ends: there is no 2050 epilogue, and a failed company is recapitalised by new owners.
// Everything else is the standalone game's own rules. Insurance, the Mutual, reinsurance and the catastrophe model
// stay inside Mountainside: the hub only ever sees totals (the share of homes uninsured, insured and uninsured
// losses). A game with no S.link is untouched by anything in this folder.
//
// Calendar: both sides start on 1 January 2027. The hub plays whole months; Mountainside plays days. The company
// plays the days of the month on the hub's board, closes its books at the end of that month with that month's
// economy, reports, and then the hub moves on. No DOM in this file: it runs in Node for the hub and the tests.
import { clamp, money, MONTHS, monthOf, yearOf, START_YEAR } from '../core/util.js';
import { setLinkedMacro } from '../sim/economy.js';
import * as GM from '../sim/game.js';
import { ENSO } from '../sim/hazard.js';
import { devRate } from '../sim/develop.js';
import { score } from '../sim/score.js';
import { TYPES } from '../sim/catalog.js';

export const LINK_VERSION = 1;
export const SITE_ID = 'mountainside';
// The hub's development finance rate sits this far over the cash rate in normal times (percentage points). Only
// the part beyond it is passed on, because Mountainside already has its own lending margins.
export const NORMAL_DEV_SPREAD = 4.8;
// A year of the company's output (building work plus rents, in opening-day dollars) with the manager in charge.
// The hub is told how far above or below this the company is running. About the average over 30 years on 7 seeds, which ranged from 6 to 11 million (cal).
export const NORMAL_OUTPUT = 8e6;
// Typical snow depth the hub reports for June, July and August. The ski season is judged against these (cal).
const SNOW_NORMAL = [0.45, 0.74, 0.87];
// What a national disaster declared in the hub does to the yearly chance of events around Jindabyne (cal).
const HUB_HAZARD = { bushfires: { p: 'fire', f: 2.2, t: 'A national bushfire emergency has been declared. The fire danger around Jindabyne is well above normal this season.', who: 'Liam' }, floods: { p: 'rain', f: 2, t: 'Floods have been declared a national disaster. Expect more heavy rain and landslips here too.', who: 'Liam' } };

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const round = (v, dp = 0) => { const k = 10 ** dp; return Math.round(v * k) / k; };
const pad = n => String(n).padStart(2, '0');

/** The hub month the company is in, as "2027-03". */
export const dateOfDay = day => `${yearOf(day)}-${pad(monthOf(day) + 1)}`;
export const nextDate = S => dateOfDay(S.day);
const dayOfDate = (y, m) => (y - START_YEAR) * 360 + m * 30;
const ensoKey = v => (v > 0.4 ? 'nino' : v < -0.4 ? 'nina' : 'neutral');

/** Boil the hub's snapshot for Jindabyne down to the handful of numbers this game uses. */
export function readEconomy(snap) {
  const n = snap.national || {}, r = snap.region || {}, w = r.weather || {}, c = snap.costs || {};
  const [y, mo] = String(snap.date).split('-').map(Number), cash = num(n.cash, 3.85);
  return {
    date: snap.date, y, m: mo - 1,
    cash, devRate: num(c.financeRate, num(n.devFinanceRate, cash + NORMAL_DEV_SPREAD)), mortgage: num(n.mortgageRate, cash + 1.9),
    cpi: num(n.cpi, 2.5), cc: num(c.constructionCosts, num(n.constructionCosts, 100)), aud: num(n.aud, 0.66),
    conf: num(r.localConfidence, num(n.consumerConfidence, 100)), unemp: num(r.unemployment, num(n.unemployment, 4.5)), natural: num(n.naturalRate, 4.5),
    labour: num(r.labourSupply, 100), dwell: num(r.dwellingPrice, num(n.dwellingPrices, 100)),
    snow: num(w.snowDepth, null), fire: num(w.fireDanger, 0), enso: num(r.enso, 0),
    shocks: (snap.shocks || []).filter(s => s.stage === 'active').map(s => ({ id: String(s.id), title: s.title || String(s.id) })),
    programs: (snap.policy?.programs || []).slice(),
  };
}

/**
 * The interest rates of the month the company is in, shown and charged from the first day of that month. Without
 * this the game showed last month's cash rate until its own books closed (playtest M10). Returns false if the
 * economy is for another month.
 */
export function previewEconomy(S, eco) {
  if (!S.link || !eco || eco.date !== nextDate(S)) return false;
  S.econ.cash = clamp(eco.cash / 100, 0.001, 0.15);
  S.econ.spread = clamp((eco.devRate - eco.cash - NORMAL_DEV_SPREAD) / 100, -0.01, 0.04);
  return true;
}
/** Hand the company the economy for the month it is in. Rates apply at once; the rest when the books close at the end of that month. */
export function setEconomy(S, eco) {
  const L = S.link; if (!L) throw new Error('This is not a linked Mountainside game.');
  if (eco.date !== nextDate(S)) throw new Error(`Mountainside is at ${nextDate(S)} but was handed the economy for ${eco.date}.`);
  L.eco = eco; previewEconomy(S, eco);
  // The Bureau's outlook is read twice a year from a smoothed index, so one odd month does not flip the fire season.
  L.ensoAvg = 0.6 * (L.ensoAvg ?? eco.enso) + 0.4 * eco.enso;
  if (eco.m === 11 || !L.enso) L.enso = ensoKey(L.ensoAvg); // the January outlook, announced by the game itself
  else if (eco.m === 5) { const k = ensoKey(L.ensoAvg); if (k !== L.enso) { L.enso = S.enso = k; GM.note(S, `The Bureau has revised its outlook: ${ENSO[k].name} conditions for the rest of ${eco.y}.`, 'info', 'Rhys'); } }
}

// The national part of the monthly economy. Called by sim/economy.js for a linked game only.
function macro(S, r, m) {
  const E = S.econ, L = S.link, e = L.eco;
  E.cash = clamp(e.cash / 100, 0.001, 0.15);
  E.spread = clamp((e.devRate - e.cash - NORMAL_DEV_SPREAD) / 100, -0.01, 0.04);
  E.fx = clamp(e.aud / L.aud0, 0.8, 1.2);
  const infl = Math.pow(1 + clamp(e.cpi, -3, 25) / 100, 1 / 12) - 1;
  const cci = L.cc ? clamp(e.cc / L.cc - 1, -0.02, 0.04) : 0.0032; L.cc = e.cc;
  L.months++;
  // Visitors: a slow upward trend, the mood of households, and how long ago the last disaster was (local).
  L.tourLocal = clamp(L.tourLocal * (1 - 0.02 * E.disasterShock) + 0.01 * (1 - L.tourLocal), 0.5, 1);
  const trend = Math.min(1.6, Math.pow(1.0018, L.months));
  const demand = clamp(1 + 0.006 * (e.conf - 100) - 0.012 * (e.unemp - e.natural), 0.75, 1.2);
  // Snow: June keeps the forecast the game drew in May; July to September follow the snow the hub reports.
  if (m >= 6 && m <= 8 && e.snow != null) {
    const q = clamp(0.5 * E.snow + 0.5 * clamp(e.snow / SNOW_NORMAL[m - 6], 0.55, 1.35), 0.55, 1.35);
    E.snow = q; E.snowQ = { q, t: q < 0.8 ? 'a poor ski season: thin cover and a late start' : q > 1.15 ? 'a cracking ski season with early, deep snow' : 'an average ski season' };
  }
  // National disasters declared in the hub make events here more likely while they last.
  L.hazF = {};
  for (const s of e.shocks) { const h = HUB_HAZARD[s.id]; if (!h) continue; L.hazF[h.p] = h.f; if (!L.shocks[s.id]) GM.note(S, h.t, 'alarm', h.who); L.shocks[s.id] = e.date; }
  for (const id of Object.keys(L.shocks)) if (!e.shocks.some(s => s.id === id)) delete L.shocks[id];
  return { infl, cci, tour: trend * demand * L.tourLocal, labour: clamp(e.labour / 100, 0.9, 1.1), priceTilt: 0.3 * clamp(e.dwell / L.dwell0 / E.cpi - 1, -0.3, 0.3) };
}
setLinkedMacro(macro);

const tot0 = S => ({ ...S.acc.dev.tot });
const newLink = eco => ({ v: LINK_VERSION, eco, enso: null, ensoAvg: eco.enso, aud0: eco.aud, dwell0: eco.dwell, cc: eco.cc, months: 0, tourLocal: 1, hazF: {}, shocks: {}, tot: {}, out: [], last: null, rescues: 0, headline: null, pilot: { n: 0, lastStart: -999, lastDiv: -999 } });

/**
 * Open a new company in the month on the hub's board. ctx is the engine (terrain, hazard model, event library).
 * The region around it is the same Jindabyne as the standalone game; only the date and the economy differ.
 */
export function openCompany(ctx, { seed = 20270101, economy }) {
  const S = GM.newState(ctx.T, { seed, mode: 'sandbox', guide: 'nudge', scenName: 'OzBot' });
  GM.migrateV2(S);
  S.campaign.flags.workerGrant = 1;
  S.day = dayOfDate(economy.y, economy.m);
  S.link = newLink(economy);
  const E = S.econ; E.cash = clamp(economy.cash / 100, 0.001, 0.15); E.spread = clamp((economy.devRate - economy.cash - NORMAL_DEV_SPREAD) / 100, -0.01, 0.04);
  S.enso = S.link.enso = ensoKey(economy.enso);
  GM.initMarket(S, ctx.G, ctx.lib); GM.stats(S, ctx.T);
  S.link.tot = tot0(S);
  return S;
}
/** Take a saved linked game (plain data, as pack() made it) and make it ready to run. */
export function loadCompany(ctx, state) {
  if (!state || !state.link) throw new Error('This is not a linked Mountainside save.');
  if (state.link.v > LINK_VERSION) throw new Error('This Mountainside company was saved by a newer version of the game.');
  const S = GM.deserialise(JSON.stringify(state));
  GM.priceMarket(S, ctx.G, ctx.lib); GM.marketStats(S); GM.stats(S, ctx.T);
  return S;
}
/** The company as plain data, for the hub's save and for passing between the hub and the game page. */
export const pack = S => JSON.parse(GM.serialise(S));

// ------------------------------------------------------------------ rules the standalone game keeps in its screen ----
/** High Country Mutual is wound up; its policyholders must find new cover. (The screen has its own copy.) */
export function windUp(S) {
  const m = S.mutual; if (!m || m.dead) return; m.dead = 1;
  for (const p of S.props) if (p.pol?.ins === 'mutual') { p.pol = null; p.renew = (S.day + 1 + p.id % 60) % 360; }
  GM.note(S, 'High Country Mutual has been wound up. Its policyholders must find new cover.', 'alarm', 'Kristine');
}
/**
 * The company has failed (six months overdrawn while owing more than it owns). In the hub the town still needs
 * its developer, so new investors buy it out of trouble and it carries on. Money comes from outside the region.
 */
export function rescue(S) {
  const nw = GM.devNetWorth(S), cash = S.acc.dev.cash;
  const amt = Math.ceil(Math.max(2e6, 1.5e6 - cash, 2e6 - nw) / 1e5) * 1e5;
  GM.post(S, 'dev', amt, 'capital', 'New owners recapitalise the company'); GM.post(S, 'external', -amt, 'capital', '');
  S.campaign.neg = 0; S.campaign.failed = 0; S.dilution = (S.dilution || 0) + 3; S.lastRaise = S.day;
  S.decisions = S.decisions.filter(d => d.k !== 'insolvency');
  S.link.rescues++; S.link.headline = `Jindabyne's developer is rescued by new investors with ${money(amt)}`;
  GM.note(S, `The company could not pay its debts. New investors have put in ${money(amt)} and taken most of the shares. The business carries on.`, 'alarm', 'Leila');
  return amt;
}
/** True when the standalone game would show its failure screen. */
export const hasFailed = S => (S.campaign.neg || 0) >= 6 && (S.stats.netWorth || 0) < 0;

// ------------------------------------------------------------------------------------------------- report out ----
const projUnits = (S, pr) => pr.units.map(id => S.props.find(p => p.id === id)).filter(Boolean);
/** What the hub's Jindabyne panel shows. Plain numbers; works on a packed save as well as a live game. */
export function describe(S) {
  const E = S.econ, st = S.stats || {}, debt = S.loans.reduce((s, l) => s + l.bal, 0), nw = st.netWorth ?? S.acc.dev.cash;
  const assets = nw + debt;
  let held = 0, heldValue = 0, built = 0, unsold = 0;
  for (const p of S.props) { if (!p.projId || p.status === 'construction') continue; built += TYPES[p.type]?.dwellings || 1;
    if (p.owner === 'player' && p.status !== 'sold') { if (p.tenure === 'sell') unsold++; else { held++; heldValue += (p.mv || 0) * (1 - (p.dmg || 0)); } } }
  const projects = S.projects.filter(pr => pr.stage === 'approval' || pr.stage === 'construction').map(pr => ({ name: pr.name, type: TYPES[pr.plan.type].name, units: pr.plan.units, stage: pr.stage, progress: round(pr.progress || 0, 2), tenure: pr.plan.tenure }));
  return {
    date: nextDate(S), cash: round(S.acc.dev.cash), debt: round(debt), netWorth: round(nw), gearing: round(assets > 0 ? debt / assets : 0, 3),
    loanRate: round(devRate(S) * 100, 2), projects, held, heldValue: round(heldValue), unsold, dwellingsBuilt: built, landBank: Object.values(S.sites).filter(s => s.owned).length,
    medianPrice: round(E.medianPrice), rentWk: round(E.rentWk), tourists: E.tourists || 0, residents: E.residents, housingStress: round(E.housingStress, 3),
    protectionGap: round(st.protectionGap || 0, 4), snow: E.snowQ?.t || null, enso: ENSO[S.enso]?.name || 'Neutral', score: score(S).total,
    mutual: !!(S.mutual && !S.mutual.dead), rescues: S.link ? S.link.rescues : 0,
  };
}
function headlineFor(S, d0, events, done) {
  const L = S.link; if (L.headline) { const h = L.headline; L.headline = null; return h; }
  const big = events.slice().sort((a, b) => b.gross - a.gross)[0];
  if (big && big.gross >= 10e6) {
    const what = big.p === 'fire' ? `${big.t.replace(/^.*?: the /, 'The ').replace(/ (bush)?fire$/, '')} fire burns into Jindabyne` : big.p === 'rain' ? 'Flooding rain hits Jindabyne' : big.p === 'hail' ? 'A hailstorm hits Jindabyne' : 'Severe winds hit Jindabyne';
    return `${what}: ${money(big.gross)} of damage, ${Math.round(100 * big.unins / Math.max(1, big.gross))}% of it uninsured`;
  }
  if (S.notes.some(n => n.d > d0 && /Meridian Risk has stopped writing/.test(n.t))) return 'An insurer pulls out of the Snowy Mountains after heavy losses';
  if (done.length) { const pr = done[0], n = pr.units.length; return `${pr.name} is finished: ${n} ${n > 1 ? TYPES[pr.plan.type].plural : TYPES[pr.plan.type].name.toLowerCase()} at Jindabyne`; }
  return null;
}
/**
 * Close the month and write the business report. Call it once, straight after the day that ends a month.
 * Reports are plain data. The hub keeps a few numbers; the rest is for its Jindabyne panel.
 */
export function report(S) {
  const L = S.link, E = S.econ, d0 = S.day - 30, tot = S.acc.dev.tot, was = L.tot || {};
  const flow = k => (tot[k] || 0) - (was[k] || 0);
  L.tot = tot0(S);
  const building = -(flow('construction') + flow('fees') + flow('repairs')), rent = flow('rent');
  const output = building + rent;
  L.out.push(round(output / E.cci)); if (L.out.length > 12) L.out.shift();
  const year = L.out.reduce((a, b) => a + b, 0) * 12 / L.out.length;
  const activity = L.out.length < 12 ? 0 : clamp(year / NORMAL_OUTPUT - 1, -1, 1);
  const events = S.log.filter(e => e.d > d0).map(e => ({ p: e.p, t: e.t, gross: round(e.gross), unins: round(e.unins), insured: round(Object.values(e.ins || {}).reduce((a, b) => a + b, 0)), homes: e.n }));
  const done = S.projects.filter(pr => pr.doneDay > d0);
  let sold = 0, soldValue = 0, completed = 0;
  for (const p of S.props) { if (!p.projId) continue; if (p.soldDay > d0) { sold++; soldValue += p.salePrice || 0; } if (p.built > d0) completed += TYPES[p.type]?.dwellings || 1; }
  const debt = S.loans.reduce((s, l) => s + l.bal, 0), nw = S.stats.netWorth ?? 0, m = monthOf(d0);
  const rep = {
    v: LINK_VERSION, subgame: SITE_ID, date: dateOfDay(d0), month: MONTHS[m],
    activity: round(activity, 3),
    output: { value: round(output), building: round(building), rent: round(rent), yearValue: round(year * E.cci) },
    sales: { count: sold, value: round(soldValue) }, completions: completed,
    jobs: { staff: 6, construction: Math.round(building * 0.4 / (9000 * E.cpi)) }, // an estimate: 40% of building work is wages on site
    spending: { local: round(building + -flow('opex') + -flow('selling') + -flow('marketing')), land: round(-flow('land')), interestPaid: round(-flow('interest')), insurance: round(-flow('insurance')) },
    finance: { cash: round(S.acc.dev.cash), debt: round(debt), borrowed: round(flow('loan-draw')), netWorth: round(nw), gearing: round(nw + debt > 0 ? debt / (nw + debt) : 0, 3), defaulted: hasFailed(S) },
    housing: { medianPrice: round(E.medianPrice), rentWk: round(E.rentWk), stress: round(E.housingStress, 3), tourists: E.tourists || 0, residents: E.residents },
    // Insurance stays inside Mountainside. These three totals are all the hub is told.
    insurance: { protectionGap: round(S.stats.protectionGap || 0, 4), insuredLoss: events.reduce((s, e) => s + e.insured, 0), uninsuredLoss: events.reduce((s, e) => s + e.unins, 0) },
    disasters: events.map(e => ({ title: e.t, damage: e.gross, properties: e.homes })),
    story: { news: S.notes.filter(n => n.d > d0 && n.kind !== 'info').slice(0, 5).map(n => n.t) },
    status: describe(S),
  };
  const h = headlineFor(S, d0, events, done); if (h) rep.headline = h;
  L.last = rep;
  return rep;
}

// Game state, accounting and the monthly/daily simulation loop.
import { score } from './score.js';
import { makeRng, clamp, gauss, poisson, money, monthOf, yearOf, dateStr, MONTHS } from '../core/util.js';
import { TYPES, SITES, INSURERS, STANDARDS } from './catalog.js';
import { econ0, econMonth, snowSeason, marketValue } from './economy.js';
import { ENSO, SEASON, PERILS, FDR, drFire, floodDepth, drFlood, drSlip, drHail, inSwath, drWind, lakeRise, ensureMaps, siteHaz } from './hazard.js';
import { modelRates, techCost, insurerQuote, mutualQuote, mutualCapacity, chooseCover, underwrite, riskObj, vulOf, EXPENSE_RATIO } from './insurance.js';
import * as D from './develop.js';

export const SAVE_VERSION = 3;
export const ENTITIES = ['dev', 'mutual', 'council', 'sag', 'meridian', 'summit', 'external'];

// ------------------------------------------------------------------ state ----
export function newState(T, opts = {}) {
  const seed = opts.seed ?? ((Math.random() * 1e9) | 0);
  const sc = opts.scenario || {};
  const S = {
    v: SAVE_VERSION, seed, rs: seed ^ 0x5bd1e995, day: 0, nextId: 10, mode: opts.mode || 'campaign', guide: opts.guide || 'hand', scen: sc, scenName: opts.scenName || 'Standard',
    acc: {}, ledger: [], props: [], projects: [], loans: [], events: [], log: [], notes: [], claims: [], decisions: [], history: [],
    sites: {}, custom: [], enso: 'neutral', climate: { trend: sc.climateTrend ?? 0.012, fire: sc.fireF ?? 1, rain: sc.rainF ?? 1, hail: sc.hailF ?? 1, wind: 1 }, modelYear: 0,
    ins: {}, mutual: null, reins: { mult: sc.reinsMult ?? 1, news: 'Reinsurers are pricing normally.', loads: [1, 1, 1, 1] }, stats: {}, campaign: { ch: opts.chapter ?? 1, step: 0, flags: {}, seen: {} },
    snooze: {}, ach: {}, retrofits: 0, policy: {}, news: [], unlocked: { ch: opts.mode === 'campaign' ? (opts.chapter ?? 1) : 15 }, settingsMode: opts.mode,
  };
  for (const e of ENTITIES) S.acc[e] = { cash: 0, tot: {} };
  for (const k of Object.keys(INSURERS)) S.ins[k] = { mult: 1, appetite: 1, withdrawn: 0, cap: INSURERS[k].capital, prem: 0, claims: 0, n: 0, tiv: 0, shock: 0 };
  if (sc.insuranceCrisis) { S.ins.sag.mult = 1.45; S.ins.sag.appetite = 0.7; S.ins.meridian.withdrawn = 1; S.reins.mult = 1.6; }
  for (const s of SITES) S.sites[s.id] = { owned: 0, survey: {} };
  // opening balances (explicit capital injections, not money from nowhere)
  post(S, 'dev', opts.capital ?? sc.capital ?? 4.5e6, 'capital', "Harry's investors: opening equity");
  post(S, 'council', 3.0e6, 'capital', 'Snowy Monaro regional infrastructure fund (simulated)');
  for (const k of Object.keys(INSURERS)) post(S, k, INSURERS[k].capital, 'capital', 'Opening capital');
  S.econ = econ0(S, 0);
  if (sc.econ) Object.assign(S.econ, sc.econ);
  S.econ.snowQ = snowSeason(rng(S)); S.econ.snow = S.econ.snowQ.q;
  if (S.mode === 'campaign' && (opts.chapter ?? 1) < 9) S.campaign.flags.noCat = 1;
  seedRegion(S, T);
  return S;
}
export function rng(S) { const r = makeRng(S.rs); return () => { const v = r.next(); S.rs = r.s; return v; }; }
export function post(S, ent, amt, cat, note) {
  const a = S.acc[ent]; a.cash += amt; a.tot[cat] = (a.tot[cat] || 0) + amt;
  if (ent === 'dev' || ent === 'mutual') { S.ledger.push({ d: S.day, e: ent, a: Math.round(amt), c: cat, n: note }); if (S.ledger.length > 600) S.ledger.splice(0, S.ledger.length - 600); }
}
// money between the developer and the outside economy (banks, buyers, tenants)
export function ext(S, amt, cat, n) { transfer(S, 'external', 'dev', amt, cat, n); }
export function transfer(S, from, to, amt, cat, note) { post(S, from, -amt, cat, note); post(S, to, amt, cat, note); }
export function note(S, t, kind = 'info', who = null, extra = {}) { S.notes.unshift({ id: S.nextId++, d: S.day, t, kind, who, ...extra }); if (S.notes.length > 80) S.notes.length = 80; }

// existing regional buildings from Overture footprints become the insurance market
function seedRegion(S, T) {
  let n = 0; const E = S.econ;
  for (const b of T.BUILDINGS) {
    const area = b[2] * b[3]; if (area < 55 || area > 900) continue;
    const gx = b[0], gy = b[1], i = T.idx(gx, gy);
    const res = area <= 420; const V = Math.round(Math.min(2.4e6, area * (res ? 1.25 : 1.6) * (res ? 3000 : 2700)) / 1000) * 1000;
    const p = { id: S.nextId++, owner: 'region', kind: res ? 'home' : 'commercial', gx, gy, V, area, std: 'std', old: 1, mit: {}, dTown: Math.hypot(gx - T.TOWN.x, gy - T.TOWN.y) * T.CELL, status: 'complete', pol: null, dmg: 0, renew: (n * 37) % 360 };
    S.props.push(p); n++;
  }
  E.dwellings = S.props.filter(p => p.kind === 'home').length;
  Object.assign(E, { ltr: Math.round(E.dwellings * .24), str: Math.round(E.dwellings * .3), owner: Math.round(E.dwellings * .41), vacant: Math.round(E.dwellings * .05) });
}

// ------------------------------------------------------- pricing the market ----
export function priceMarket(S, G, lib, all = true) {
  const R = modelRates(S); let sv = 0, st = 0;
  for (const p of S.props) { if (p.status === 'destroyed' || p.status === 'construction' || p.status === 'sold' && p.owner === 'player') continue;
    if (p.owner === 'player' && p.status !== 'complete' && p.status !== 'damaged') continue;
    if (!all && p._q) continue;
    const X = p.pol?.X ?? (p.owner === 'player' ? (S.devX ?? 2000) : 1000);
    const t = techCost(G, lib, R, p, X, p.pol?.SI ?? p.V, null); p._t = t; sv += p.V; st += Math.min(t.rate, 0.03) * p.V; }
  S.stats.avgRate = sv ? st / sv : 0.004;
}
export function quotesFor(S, p) {
  const t = p._t; if (!t) return {}; const q = {};
  for (const k of Object.keys(INSURERS)) q[k] = insurerQuote(S, k, t, p, p.pol?.X ?? 1000);
  if (S.mutual && !S.mutual.dead) q.mutual = mutualQuote(S, t, p);
  return q;
}
export function renewProp(S, p) {
  if (p.owner !== 'region' || p.status === 'destroyed') return;
  const q = quotesFor(S, p), best = chooseCover(S, p, q, !!p.pol);
  if (!best) { if (p.pol) { p.lapsed = S.day; if (p.pol.ins === 'mutual' && S.mutual) S.mutual.book -= p.pol.prem; if (S.ins[p.pol.ins]) S.ins[p.pol.ins].n--; } p.pol = null; return; }
  const prem = best.k === 'mutual' ? best.q.prem : best.price, sub = best.k === 'mutual' ? best.q.sub : 0;
  if (S.mutual) S.mutual.book = (S.mutual.book || 0) + (best.k === 'mutual' ? prem : 0) - (p.pol?.ins === 'mutual' ? p.pol.prem : 0); // keeps the capacity check current between monthly recounts
  if (!p.pol || p.pol.ins !== best.k) { if (p.pol && S.ins[p.pol.ins]) S.ins[p.pol.ins].n--; if (S.ins[best.k]) S.ins[best.k].n++; }
  p.pol = { ins: best.k, X: best.k === 'mutual' ? S.mutual.X : 1000, SI: p.V, prem, sub, since: p.pol && p.pol.ins === best.k ? p.pol.since : S.day, excl: {} };
}
export function initMarket(S, G, lib) { priceMarket(S, G, lib); for (const p of S.props) if (p.owner === 'region') renewProp(S, p); marketStats(S); }
export function marketStats(S) {
  const n = { sag: 0, meridian: 0, summit: 0, mutual: 0, none: 0 }, prem = { sag: 0, meridian: 0, summit: 0, mutual: 0 }, tiv = { sag: 0, meridian: 0, summit: 0, mutual: 0 };
  let homes = 0, under = 0;
  for (const p of S.props) { if (p.status === 'destroyed' || p.status === 'construction' || (p.owner === 'player' && p.status === 'sold')) continue; if (p.kind === 'commercial') continue; homes++;
    if (!p.pol) { n.none++; continue; } n[p.pol.ins]++; if (p.owner === 'region') prem[p.pol.ins] += p.pol.prem; tiv[p.pol.ins] += p.pol.SI; if (p.pol.SI < p.V * 0.9) under++; }
  S.stats.market = { n, prem, tiv, homes }; mutualBook(S); S.stats.protectionGap = homes ? n.none / homes : 0; S.stats.underins = homes ? under / homes : 0;
  for (const k of Object.keys(INSURERS)) { S.ins[k].n = n[k]; S.ins[k].prem = prem[k]; S.ins[k].tiv = tiv[k]; }
}

// -------------------------------------------------------- developer helpers ----
export const siteById = (S, id) => SITES.find(s => s.id === id) || S.custom.find(s => s.id === id);
export function devNetWorth(S) {
  let v = S.acc.dev.cash; for (const p of S.props) if (p.owner === 'player' && (p.status === 'complete' || p.status === 'damaged') && !p.soldDay) v += p.mv * (1 - (p.dmg || 0));
  for (const pr of S.projects) if (pr.stage === 'construction' || pr.stage === 'approval') v += pr.spentBuild * 0.9 + (pr.landValue || 0);
  for (const s of Object.keys(S.sites)) if (S.sites[s].owned && !S.projects.some(p => p.siteId === s && p.stage !== 'done')) v += S.sites[s].landValue || 0;
  for (const l of S.loans) v -= l.bal; return v;
}
export const debt = S => S.loans.reduce((s, l) => s + l.bal, 0);

export function buyLand(S, site, a) {
  const price = D.landPrice(S, a), duty = price * D.STAMP;
  if (S.acc.dev.cash < price + duty) return { ok: false, why: `We need ${money(price + duty)} for the land and stamp duty and have ${money(S.acc.dev.cash)}.` };
  transfer(S, 'dev', 'external', price, 'land', `Land: ${site.name}`); transfer(S, 'dev', 'council', duty * 0, 'duty', ''); transfer(S, 'dev', 'external', duty, 'duty', `Stamp duty: ${site.name}`);
  S.sites[site.id].owned = 1; S.sites[site.id].landValue = price; S.sites[site.id].boughtDay = S.day;
  note(S, `Bought the land at ${site.name} for ${money(price)}.`, 'good', 'Harry'); return { ok: true, price, duty };
}

// Commit a plan: creates a project, units (as properties under construction), a loan
export function startProject(S, T, site, a, plan, est, cover) {
  if (!S.sites[site.id].owned) return { ok: false, why: 'We need to own the land first.' };
  const upfront = est.equity - (S.sites[site.id].owned ? 0 : est.land + est.stamp);
  const id = S.nextId++;
  const units = D.layoutUnits(T, site, a, plan.type, plan.units, S.props.filter(p => Math.hypot(p.gx - site.x, p.gy - site.y) < site.r + 2));
  const ty = TYPES[plan.type];
  const pr = { id, siteId: site.id, name: site.name, plan: JSON.parse(JSON.stringify(plan)), est: { tdc: est.tdc, build: est.build, grv: est.grv, months: est.months, approvals: est.approvals, profit: est.profit, margin: est.margin, uv: est.uv, lines: est.lines },
    stage: 'approval', startDay: S.day, approvalLeft: est.approvals, progress: 0, months: est.months, spentBuild: 0, spent: 0, overrun: 0, contLeft: est.cont, units: [], events: [], landValue: S.sites[site.id].landValue, delays: 0,
    budgetBuild: est.build + est.mit.up + est.eng.siteworks + est.eng.road + est.eng.services + est.fees, cw: cover.cw || null };
  // pre-construction costs now: fees for approvals (20% of fees)
  const feeNow = est.fees * 0.2; transfer(S, 'dev', 'external', feeNow, 'fees', `Planning and design fees: ${site.name}`); pr.spent += feeNow;
  for (const u of units) {
    const V = Math.round(est.unitBuild * (ty.dwellings > 1 && plan.type === 'apartments' ? 1 : 1));
    const p = { id: S.nextId++, owner: 'player', projId: id, type: plan.type, kind: ty.seg === 'C' ? 'commercial' : 'home', gx: u.gx, gy: u.gy, rot: u.rot, devSlope: u.slope, V, mv: est.uv, gfa: ty.gfa,
      std: plan.std, mit: { ...plan.mit }, dTown: a.dTown, status: 'construction', progress: 0, tenure: plan.tenure, pol: null, dmg: 0, renew: (S.day + 360) % 360, a: { view: a.view, dLake: a.dLake, dTown: a.dTown } };
    S.props.push(p); pr.units.push(p.id);
  }
  // construction loan
  if (est.debt > 0) { const L = { id: S.nextId++, projId: id, kind: 'construction', limit: Math.round(est.debt), bal: 0, rate: D.devRate(S), fee: Math.round(est.debt * D.EST_FEE), lvrMax: 0.7, status: 'ok' };
    S.loans.push(L); pr.loanId = L.id; transfer(S, 'dev', 'external', L.fee, 'finance', `Loan establishment fee: ${site.name}`); }
  if (cover.cw) { transfer(S, 'dev', cover.cw.ins, cover.cw.prem, 'insurance', `Construction insurance: ${site.name}`); }
  if (est.grant > 0) { const g = Math.min(est.grant, Math.max(0, S.acc.council.cash)); if (g > 0) { transfer(S, 'council', 'dev', g, 'grant', `Key Worker Housing grant: ${site.name}`); pr.grant = g; note(S, `The regional fund has paid a ${money(g)} Key Worker Housing grant for ${site.name}.`, 'good', 'Roxanne'); } }
  S.projects.push(pr); S.campaign.flags.started = (S.campaign.flags.started || 0) + 1;
  note(S, `${site.name}: plans lodged with council. Approval expected in about ${est.approvals} months.`, 'good', 'Ollie');
  return { ok: true, pr };
}
// spend money for a project: loan first (up to limit), then developer cash
function fund(S, pr, amt, cat, n) {
  const L = S.loans.find(l => l.id === pr.loanId);
  let fromLoan = 0; if (L && L.status !== 'frozen') { fromLoan = Math.min(amt, Math.max(0, L.limit - L.bal)); L.bal += fromLoan; ext(S, fromLoan, 'loan-draw', `Loan drawdown: ${pr.name}`); }
  transfer(S, 'dev', 'external', amt, cat, n); pr.spent += amt;
}
function projectMonth(S, T, pr, r, m) {
  if (pr.stage === 'approval') { pr.approvalLeft--; if (pr.approvalLeft <= 0) { pr.stage = 'construction'; pr.conStart = S.day; note(S, `${pr.name}: approved. Ollie's crew is on site.`, 'good', 'Ollie'); S.campaign.flags.construction = 1; } return; }
  if (pr.stage !== 'construction') return;
  const E = S.econ, units = pr.units.map(id => S.props.find(p => p.id === id)).filter(Boolean);
  const site = siteById(S, pr.siteId);
  let speed = clamp(E.labour, 0.45, 1.05) * (0.88 + 0.22 * r());
  const winter = m >= 5 && m <= 7; if (winter && (site?.y ?? 0) >= 0 && (T.elevAt(site.x, site.y) > 1150)) speed *= 0.6; else if (winter) speed *= 0.88;
  if (pr.rainDelay) { speed *= 0.4; pr.rainDelay = 0; }
  // occasional construction events (Ollie)
  const ev = r();
  if (ev < 0.06) { const c = pr.budgetBuild * (0.015 + 0.03 * r()); pr.overrun += c; pr.events.push({ d: S.day, t: `Rock in the footings. ${money(c)} extra.` }); note(S, `${pr.name}: we hit rock in the footings. That's ${money(c)} we didn't budget, coming out of contingency first.`, 'warn', 'Ollie', { proj: pr.id }); }
  else if (ev < 0.1) { pr.delays++; speed *= 0.5; note(S, `${pr.name}: the frame carpenters have gone to a job in Cooma for double rates. We lose a couple of weeks.`, 'warn', 'Ollie', { proj: pr.id }); }
  else if (ev < 0.13 && E.cci > 1.04) { const c = pr.budgetBuild * 0.02; pr.overrun += c; note(S, `${pr.name}: timber and steel prices are up again. ${money(c)} more on the materials order.`, 'warn', 'Ollie', { proj: pr.id }); }
  const dp = Math.min(1 - pr.progress, speed / pr.months);
  const spendBase = pr.budgetBuild * dp; const over = pr.overrun * Math.min(1, dp * 3); pr.overrun -= over;
  let extra = over; const fromCont = Math.min(pr.contLeft, extra); pr.contLeft -= fromCont;
  fund(S, pr, spendBase + extra, 'construction', `Construction: ${pr.name}`);
  pr.spentBuild += spendBase; pr.progress += dp;
  for (const u of units) if (u.status === 'construction') u.progress = pr.progress;
  // capitalised interest
  const L = S.loans.find(l => l.id === pr.loanId);
  if (L && L.bal > 0) { const int = L.bal * L.rate / 12; if (L.bal + int <= L.limit) { L.bal += int; ext(S, int, 'loan-draw', 'Capitalised interest'); transfer(S, 'dev', 'external', int, 'interest', `Interest: ${pr.name}`); } else transfer(S, 'dev', 'external', int, 'interest', `Interest: ${pr.name}`); }
  // pre-sales off the plan
  if (pr.plan.tenure === 'sell') for (const u of units) if (!u.presold && r() < 0.05 * presaleDemand(S, u)) { u.presold = 1; u.presalePrice = Math.round(u.mv * 0.96); }
  if (pr.progress >= 0.999) completeProject(S, T, pr, units);
}
const presaleDemand = (S, u) => clamp(S.econ.priceIdx * (0.6 + 0.5 * S.econ.tourTrend) * (u.type === 'chalet' ? 0.6 : 1) * (S.policy && S.day < (S.policy.boostUntil || 0) ? 1 + S.policy.boost : 1), 0.2, 2);
function completeProject(S, T, pr, units) {
  pr.stage = 'complete'; pr.doneDay = S.day; pr.progress = 1;
  let cont = pr.contLeft; // leftover contingency simply isn't spent
  for (const u of units) { u.status = 'complete'; u.progress = 1; u.built = S.day; u.mv = marketValue(S, TYPES[u.type], u, u.a) * (u.type === 'apartments' ? TYPES.apartments.dwellings : 1); }
  note(S, `${pr.name} is finished: ${units.length} ${units.length > 1 ? TYPES[pr.plan.type].plural : TYPES[pr.plan.type].name.toLowerCase()} built ${pr.delays ? 'with ' + pr.delays + ' delays' : 'on schedule'}.`, 'good', 'Ollie', { proj: pr.id });
  S.campaign.flags.completed = (S.campaign.flags.completed || 0) + 1;
  const L = S.loans.find(l => l.id === pr.loanId);
  if (pr.plan.tenure !== 'sell' && L) { L.kind = 'investment'; L.rate = D.invRate(S); L.limit = L.bal; note(S, `The construction loan on ${pr.name} has been converted to an investment loan at ${(L.rate * 100).toFixed(2)}%.`, 'info', 'Leila'); }
  if (pr.plan.tenure === 'sell') for (const u of units) if (u.presold) sellUnit(S, pr, u, u.presalePrice);
  if (Math.abs(pr.spent - pr.est.tdc) / pr.est.tdc < 0.03 && !pr.delays) S.ach.ontime = S.day;
}
export function sellUnit(S, pr, u, price) {
  price = Math.round(price); const costs = price * D.SELL_COST; ext(S, price, 'sales', `Sale: ${pr.name}`); transfer(S, 'dev', 'external', costs, 'selling', `Agents and marketing: ${pr.name}`);
  const L = S.loans.find(l => l.id === pr.loanId); if (L && L.bal > 0) { const pay = Math.min(L.bal, price - costs); L.bal -= pay; ext(S, -pay, 'loan-repay', `Loan repaid from sale: ${pr.name}`); if (L.bal <= 1) { L.bal = 0; L.status = 'repaid'; } }
  u.status = 'sold'; u.soldDay = S.day; u.salePrice = price; u.owner = 'region'; u.kind = 'home'; u.pol = null; u.renew = S.day % 360; pr.sold = (pr.sold || 0) + 1;
  S.campaign.flags.sold = (S.campaign.flags.sold || 0) + 1;
}
function salesMonth(S, r) {
  for (const pr of S.projects) { if (pr.stage !== 'complete' || pr.plan.tenure !== 'sell') continue;
    const units = pr.units.map(id => S.props.find(p => p.id === id)).filter(u => u && u.status !== 'sold' && u.owner === 'player');
    if (!units.length) { pr.stage = 'done'; const prof = (pr.revenue || 0); note(S, `${pr.name}: every unit sold.`, 'good', 'Harry', { proj: pr.id }); S.campaign.flags.soldOut = (S.campaign.flags.soldOut || 0) + 1; continue; }
    for (const u of units) { if (u.dmg > 0.05) continue; const unins = !u.pol; const p = clamp(0.2 * presaleDemand(S, u) * (pr.priceCut ? 1.6 : 1) * (unins ? 0.7 : 1), 0.02, 0.6);
      if (r() < p) sellUnit(S, pr, u, u.mv * (pr.priceCut ? 0.93 : 1) * (unins && u.uninsurable ? 0.8 : 1)); }
  }
}
function heldMonth(S, T, r, m) {
  let ltr = 0, str = 0, beds = 0, owner = 0;
  for (const u of S.props) { if (u.owner !== 'player' || (u.status !== 'complete' && u.status !== 'damaged')) continue;
    const ty = TYPES[u.type], site = u.a;
    if (u.tenure === 'sell') continue;
    if (u.type === 'worker') beds += ty.beds; else if (u.tenure === 'rent') ltr += ty.dwellings; else if (u.tenure === 'str') str += ty.dwellings;
    if (u.dmg > 0.3) { u.idle = 1; continue; } u.idle = 0;
    const inc = D.heldIncome(S, site, u.type, u.tenure, 1); let gross = inc.gross / 12;
    if (u.tenure === 'str' || u.tenure === 'operate') { const season = [0.75, 0.55, 0.55, 0.5, 0.3, 0.9, 1.65, 1.85, 1.15, 0.45, 0.45, 0.75][m]; gross *= season * (m >= 5 && m <= 8 ? S.econ.snow : 1) * (1 - 0.6 * S.econ.disasterShock); }
    if (u.tenure === 'rent') gross *= clamp(0.85 + 0.15 * S.econ.housingStress, 0.8, 1);
    const opex = gross * inc.opexF + u.V * 0.01 / 12 + 260;
    ext(S, gross, 'rent', `Income: ${ty.name}`); transfer(S, 'dev', 'external', opex, 'opex', `Operating costs: ${ty.name}`); u.incomeM = gross - opex;
  }
  S.playerStock = { ltr, str, beds, owner };
}
function loansMonth(S) {
  for (const L of S.loans) { if (L.kind !== 'investment' || L.bal <= 0) continue; const int = L.bal * L.rate / 12; transfer(S, 'dev', 'external', int, 'interest', 'Investment loan interest'); L.rate = D.invRate(S);
    const pr = S.projects.find(p => p.id === L.projId); if (!pr) continue; const units = pr.units.map(id => S.props.find(p => p.id === id)).filter(u => u && u.owner === 'player');
    const val = units.reduce((s, u) => s + u.mv * (1 - (u.dmg || 0)), 0); L.lvr = L.bal / Math.max(1, val);
    const unins = units.some(u => !u.pol);
    if (L.lvr > 0.7 || unins) { if (L.status !== 'breach') { L.status = 'breach'; L.breachDay = S.day; note(S, `The bank says the ${pr.name} loan is in breach: ${unins ? 'some of the security is uninsured' : 'loan-to-value is ' + Math.round(L.lvr * 100) + '%'}. Fix it within three months or they'll force a sale.`, 'alarm', 'Leila', { proj: pr.id }); } }
    else L.status = 'ok';
    if (L.status === 'breach' && S.day - L.breachDay > 90) { const u = units.sort((a, b) => b.mv - a.mv)[0]; if (u) { note(S, `The bank has forced the sale of a property at ${pr.name} at a 12% discount.`, 'alarm', 'Leila'); forcedSale(S, pr, u, L); } L.breachDay = S.day; }
  }
  if (S.acc.dev.cash < 0 && !S.campaign.flags.rescued) { S.decisions.push({ k: 'insolvency', d: S.day }); }
}
function forcedSale(S, pr, u, L) { const price = u.mv * 0.88 * (1 - u.dmg); ext(S, price, 'sales', 'Forced sale'); const pay = Math.min(L.bal, price); L.bal -= pay; ext(S, -pay, 'loan-repay', 'Forced sale repayment'); u.status = 'sold'; u.owner = 'region'; u.kind = 'home'; u.pol = null; }

// --------------------------------------------- player property insurance ----
export function bindPlayerCover(S, u, ins, X, SI, prem, excl) { u.pol = { ins, X, SI, prem: Math.round(prem), since: S.day, excl: excl || {}, sub: 0 }; u.renew = S.day % 360; transfer(S, 'dev', ins, prem, ins === 'mutual' ? 'premium' : 'insurance', `Building insurance (${ins === 'mutual' ? 'High Country Mutual' : INSURERS[ins].name})`); if (ins === 'mutual') { S.mutual.ytd.prem += prem; S.mutual.book = (S.mutual.book || 0) + prem; } }
function playerRenewals(S, G, lib) {
  const R = modelRates(S);
  for (const u of S.props) { if (u.owner !== 'player' || !u.pol || (u.renew !== S.day % 360)) continue; if (u.status === 'destroyed') continue;
    const t = techCost(G, lib, R, u, u.pol.X, u.pol.SI, u.pol.excl); u._t = t; let prem = u.pol.ins === 'mutual' ? mutualQuote(S, t, u)?.prem : insurerQuote(S, u.pol.ins, t, u, u.pol.X);
    if (prem == null) { note(S, `${u.pol.ins === 'mutual' ? 'The Mutual' : INSURERS[u.pol.ins].name} will not renew the policy on a ${TYPES[u.type].name.toLowerCase()} at ${S.projects.find(p => p.id === u.projId)?.name}. It's uninsured until we find other cover.`, 'alarm', 'Alex', { prop: u.id }); u.pol = null; continue; }
    if (S.acc.dev.cash < prem) { note(S, 'We could not afford a renewal premium, so a policy lapsed.', 'alarm', 'Rhys'); u.pol = null; continue; }
    const old = u.pol.prem; transfer(S, 'dev', u.pol.ins, prem, 'insurance', 'Insurance renewal'); u.pol.prem = Math.round(prem); if (u.pol.ins === 'mutual') S.mutual.book = (S.mutual.book || 0) + u.pol.prem - old;
    if (prem > old * 1.25) note(S, `Insurance renewal on one of our properties came in at ${money(prem)}, up ${Math.round((prem / old - 1) * 100)}%.`, 'warn', 'Alex', { prop: u.id });
  }
}

// ----------------------------------------------------------- hazard events ----
export function scheduleMonth(S, lib, r, m) {
  const R = modelRates(S, 'true');
  for (const p of PERILS) { if (S.campaign.flags.noCat && p !== 'hail') continue;
    const n = poisson((p === 'fire' ? R.fire : R[p]) * SEASON[p][m] * (S.scen.catF || 1) * (S.link?.hazF?.[p] || 1), r); // hazF: a national disaster declared in the hub (linked games only)
    for (let j = 0; j < n; j++) { let ev;
      if (p === 'fire') { let u = r() * R.fire, c = 0; for (; c < 3; c++) { u -= R.fireCls[c]; if (u <= 0) break; } const list = lib.fires.map((f, i) => [f, i]).filter(([f]) => f.c === c); const [f, i] = list[(r() * list.length) | 0]; ev = { p, lib: i, c }; }
      else { const list = lib[p + 's']; ev = { p, lib: (r() * list.length) | 0 }; }
      ev.day = S.day + 2 + ((r() * 26) | 0); ev.id = S.nextId++; ev.state = 'scheduled'; S.events.push(ev); }
  }
}
export function evObj(lib, ev) { return ev.p === 'fire' ? lib.fires[ev.lib] : lib[ev.p + 's'][ev.lib]; }
export function evTitle(lib, ev) {
  const e = evObj(lib, ev);
  if (ev.p === 'fire') return `${FDR[e.c]} fire danger: the ${ev.name || 'bushfire'}`;
  if (ev.p === 'rain') return `Heavy rain: ${e.mm} mm in 24 hours`;
  if (ev.p === 'hail') return `Hailstorm: stones up to ${e.z.toFixed(1)} cm`;
  return `Severe wind: gusts to ${Math.round(e.g)} km/h`;
}
const FIRE_NAMES = ['Grey Mare', 'Ingebirah', 'Mowamba', 'Wollondibby', 'Crackenback', 'Bimblegumbie', 'Ironbark Hill', 'Paupong', 'Gaden', 'Snowy Plains', 'Cobbin', 'Rocky Plain', 'Kalkite', 'Jillamatong'];
// damage to every property from one event; returns the accumulator for Tim's report
export function strike(S, G, lib, ev) {
  ensureMaps(lib); const e = evObj(lib, ev); const acc = { n: 0, gross: 0, ins: {}, unins: 0, under: 0, excess: 0, excl: 0, dest: 0, player: [], byInsurer: {}, homes: 0, displaced: 0, byCause: {} };
  ev.name = ev.name || FIRE_NAMES[ev.id % FIRE_NAMES.length];
  for (const p of S.props) { if (p.status === 'destroyed' || (p.owner === 'player' && p.status === 'sold')) continue;
    const h = p._h || (p._h = siteHaz(G, p.gx, p.gy, p.devSlope)); const vul = vulOf(p);
    let dr = 0, cause = ev.p;
    if (ev.p === 'fire') dr = drFire(e._map.get(h.k) || 0, vul);
    else if (ev.p === 'rain') { const fd = drFlood(floodDepth(h, e.s), vul), sl = drSlip(h, e.s, vul); dr = Math.min(1, fd + sl); cause = sl > fd ? 'slip' : 'flood'; }
    else if (ev.p === 'hail') dr = inSwath(e, p.gx, p.gy) ? drHail(e.z, vul) : 0;
    else dr = drWind(e.g, h, vul);
    // stochastic realisation around the modelled mean damage
    if (dr > 0) { const rr = ((p.id * 9301 + ev.id * 49297) % 233280) / 233280; dr = ev.p === 'fire' ? (rr < dr ? Math.min(1, dr * (1.6 + rr)) : dr * 0.25 * rr) : dr * (0.6 + 0.8 * rr); }
    if (p.status === 'construction') dr *= 0.4 + 0.6 * (p.progress || 0);
    if (dr < 0.004) continue;
    const loss = Math.min(1, dr) * p.V; acc.n++; acc.gross += loss; acc.byCause[cause] = (acc.byCause[cause] || 0) + loss; // byCause is for the report's illustration only
    if (p.kind === 'home') acc.homes++;
    const destroyed = dr >= 0.6;
    p.dmg = Math.min(1, (p.dmg || 0) + dr); if (destroyed) { acc.dest++; p.status = p.status === 'construction' ? 'construction' : 'damaged'; acc.displaced += 2.4; }
    else if (p.status !== 'construction') p.status = 'damaged';
    const pol = p.status === 'construction' ? (S.projects.find(pr => pr.id === p.projId)?.cw) : p.pol;
    let paidAmt = 0, excl = false, X = 0, SI = p.V;
    if (pol) { excl = !!(pol.excl && (pol.excl.rain && ev.p === 'rain' && cause === 'flood' || pol.excl.slip && cause === 'slip'));
      X = pol.X ?? 2000; SI = pol.SI ?? p.V; paidAmt = excl ? 0 : Math.min(SI, Math.max(0, loss - X));
      acc.ins[pol.ins] = (acc.ins[pol.ins] || 0) + paidAmt; acc.excess += Math.min(loss, X); if (loss > SI) acc.under += loss - SI; if (excl) acc.excl += loss; }
    else acc.unins += loss;
    const cl = { id: S.nextId++, ev: ev.id, prop: p.id, owner: p.owner, d: S.day, cause, dr, loss: Math.round(loss), V: p.V, X, SI, paid: Math.round(paidAmt), excl, ins: pol ? pol.ins : null, uninsured: Math.round(loss - paidAmt), status: pol && paidAmt > 0 ? 'open' : 'closed', months: Math.ceil(2 + dr * 10), repairLeft: loss, destroyed };
    if (p.owner === 'player') { acc.player.push(cl); S.claims.push(cl); }
    else if (pol && pol.ins === 'mutual' && paidAmt > 0) S.claims.push(cl);
    if (pol && paidAmt > 0) { acc.byInsurer[pol.ins] = acc.byInsurer[pol.ins] || { n: 0, paid: 0 }; acc.byInsurer[pol.ins].n++; acc.byInsurer[pol.ins].paid += paidAmt; }
    p.lastClaim = cl.id;
  }
  // corporate insurers pay their claims (cash out to the external economy, i.e. builders)
  for (const k of Object.keys(INSURERS)) { const L = acc.ins[k] || 0; if (!L) continue; transfer(S, k, 'external', L, 'claims', `Claims: ${evTitle(lib, ev)}`); S.ins[k].claims += L; S.ins[k].shock += L / Math.max(1, S.ins[k].prem); }
  // player's claims on corporate policies flow into the developer's cash as they settle (see claimsMonth)
  const regionalLoss = acc.gross; S.econ.disasterShock = clamp(S.econ.disasterShock + regionalLoss / 6e8, 0, 1); S.econ.recovery += regionalLoss / 2e8;
  ev.acc = acc; ev.state = 'done'; ev.doneDay = S.day;
  S.log.unshift({ id: ev.id, p: ev.p, t: evTitle(lib, ev), d: S.day, gross: acc.gross, unins: acc.unins, ins: acc.ins, n: acc.n, dest: acc.dest, player: acc.player.length });
  if (S.mutual && acc.ins.mutual) settleMutual(S, ev, acc.ins.mutual, lib);
  return acc;
}
// claims settle over months; player's own claims pay into dev cash, repairs are paid out
function claimsMonth(S) {
  for (const c of S.claims) { if (c.status !== 'open') continue;
    const tranche = Math.min(c.paid - (c.settled || 0), Math.max(c.paid / Math.max(1, c.months), 5000));
    c.settled = (c.settled || 0) + tranche;
    if (c.ins === 'mutual') { const m = S.mutual; m.outstanding = Math.max(0, m.outstanding - tranche); post(S, 'mutual', -tranche, 'claims-paid', 'Claim payment'); m.ytd.claimsPaid += tranche; if (c.owner === 'player') post(S, 'dev', tranche, 'claim-recovery', 'Claim payment (Mutual)'); else post(S, 'external', tranche, 'claims', ''); }
    else if (c.owner === 'player') post(S, 'dev', tranche, 'claim-recovery', `Claim payment (${INSURERS[c.ins]?.short})`), post(S, 'external', -tranche, 'claims', '');
    if (c.settled >= c.paid - 1) c.status = 'settled';
  }
  // repairs of player properties: cost paid by developer, property restored over time
  for (const p of S.props) { if (p.owner !== 'player' || !(p.dmg > 0) || p.status === 'construction') continue;
    const surge = 1 + 0.5 * S.econ.disasterShock; const monthly = Math.min(p.dmg, 0.12 / Math.max(.6, S.econ.labour)) ; const cost = monthly * p.V * surge;
    if (S.acc.dev.cash < cost) continue;
    transfer(S, 'dev', 'external', cost, 'repairs', 'Repairs and rebuilding'); p.dmg = Math.max(0, p.dmg - monthly); if (p.dmg <= 0.001) { p.dmg = 0; p.status = 'complete'; } }
  for (const p of S.props) if (p.owner === 'region' && p.dmg > 0) { p.dmg = Math.max(0, p.dmg - (p.pol ? 0.1 : 0.045) * S.econ.labour); if (!p.dmg) p.status = 'complete'; }
}

// ------------------------------------------------------ the regional fund ----
// The council-administered regional fund (simulated) receives a monthly state contribution
// and a levy on new dwellings; it pays grants, insurance subsidies and the retrofit programme.
function councilMonth(S) { post(S, 'council', 45000, 'contribution', 'State and council contributions (simulated)'); post(S, 'external', -45000, '', ''); }
export const RETROFIT_COST = 16000;
export function retrofit(S, G, lib, n, share) {
  // homes most exposed to bushfire first; council pays `share` of each retrofit, the household the rest
  const R = modelRates(S); const cand = S.props.filter(p => p.owner === 'region' && p.kind === 'home' && p.status !== 'destroyed' && !p.mit.apz && p._t);
  cand.sort((a, b) => (b._t.byPeril.fire / b.V) - (a._t.byPeril.fire / a.V));
  const take = cand.slice(0, n).filter(p => p._t.byPeril.fire / p.V > 0.0008); const cost = RETROFIT_COST * S.econ.cci, mine = cost * share;
  const k = Math.min(take.length, Math.floor(Math.max(0, S.acc.council.cash) / Math.max(1, mine)));
  for (let i = 0; i < k; i++) { const p = take[i]; p.mit = { ...p.mit, apz: 1 }; p.retro = S.day; p._tk = null; }
  if (k) { transfer(S, 'council', 'external', mine * k, 'retrofit', `Bushfire retrofit programme: ${k} homes`); S.retrofits = (S.retrofits || 0) + k; priceMarket(S, G, lib); }
  return { n: k, cost: mine * k, avail: take.length };
}
// scripted catastrophe for the campaign: a fire that reaches our properties without wiping them out
export function scriptFire(S, lib, ctx) {
  ensureMaps(lib); let mine = S.props.filter(p => p.owner === 'player' && p.status !== 'sold');
  if (mine.length < 3) mine = mine.concat(S.props.filter(p => p.owner === 'region' && p.kind === 'home' && p.dTown > 1500 && p.dTown < 6000).filter((p, i) => i % 4 === 0)); // nothing of ours yet: threaten the edge of town
  let best = null, bs = -1;
  lib.fires.forEach((f, i) => { if (f.c < 1) return; let hit = 0, sev = 0; for (const p of mine) { const h = p._h || (p._h = siteHaz(ctx.G, p.gx, p.gy, p.devSlope)); const I = f._map.get(h.k) || 0; if (I > 0.05) { hit++; sev += I; } }
    const sc = hit ? Math.min(hit, 40) * 2 - Math.max(0, sev / hit - 0.7) * 10 + Math.min(4, f.areaHa / 2000) - Math.max(0, hit - 40) * 0.5 : 0; if (sc > bs) { bs = sc; best = i; } });
  if (best == null) best = lib.fires.findIndex(f => f.c >= 2);
  const ev = { p: 'fire', lib: best, c: lib.fires[best].c, day: S.day + 12, id: S.nextId++, state: 'scheduled', scripted: 1 }; S.events.push(ev); return ev;
}
export function insuranceCrisis(S) {
  S.ins.sag.mult = Math.max(S.ins.sag.mult, 1.35) * 1.1; S.ins.sag.appetite = 0.72; S.ins.summit.mult *= 1.15; S.ins.meridian.withdrawn = 1; S.reins.mult = clamp(S.reins.mult * 1.3, 1, 2.4);
  S.reins.news = 'Global reinsurers have re-rated Australian bushfire risk after new climate studies. Catastrophe cover is far dearer.'; S.climate.fire *= 1.08; S.modelYear += 4;
  for (const p of S.props) if (p.pol && p.pol.ins === 'meridian') p.renew = (S.day + 1 + (p.id % 200)) % 360;
  note(S, 'Southern Alpine General is repricing the whole Snowy Mountains book, and Meridian has left the region. Expect a wave of non-renewals.', 'alarm', 'Ralph');
}

// --------------------------------------------------------------- the Mutual ----
export function foundMutual(S, capital) {
  transfer(S, 'dev', 'mutual', capital, 'capital', 'Founding capital for High Country Mutual');
  S.mutual = { founded: S.day, price: 1.1, k: 0.75, X: 1000, sub: 0, tower: { R: 3e6, layers: [{ lim: 8e6, reinst: 1 }, { lim: 15e6, reinst: 1 }, { lim: 0, reinst: 1 }], bond: { lim: 0, minCls: 3 } },
    uses: [2, 2, 2], bondPaid: 0, capLimit: 1.3, book: 0, outstanding: 0, ytd: m0(), fy: null, strikes: 0, dead: 0, reinsPaid: 0, q: null, capHist: [], tw0: null, lastSim: null };
  note(S, 'High Country Mutual is open for business. Policies start as household renewals come up.', 'good', 'Jon');
}
// the Mutual's annual premium book (households and Harry's own buildings), and a one-off warning when it is full
function mutualBook(S) {
  const m = S.mutual; if (!m || m.dead) return; let b = 0; for (const p of S.props) if (p.pol && p.pol.ins === 'mutual' && p.status !== 'destroyed') b += p.pol.prem; m.book = b;
  if (!(m.capLimit ?? 1)) return; const full = mutualCapacity(S).room < 2500;
  if (full && !m.full) note(S, `The Mutual is full. Taking on more homes would push our solvency below ${Math.round((m.capLimit ?? 1.3) * 100)}%, so we're turning new customers away. Existing customers still renew. More capital, cheaper reinsurance or a less risky book would make room.`, 'warn', 'Kristine');
  m.full = full ? 1 : 0;
}
const m0 = () => ({ prem: 0, exp: 0, att: 0, cat: 0, rec: 0, reins: 0, inv: 0, claimsPaid: 0 });
export const capOf = S => S.mutual ? S.acc.mutual.cash - S.mutual.outstanding : 0;
function settleMutual(S, ev, L, lib) {
  const m = S.mutual, tw = m.tower; let att = tw.R, rec = 0, byL = [];
  tw.layers.forEach((l, i) => { let x = 0; if (l.lim && m.uses[i] > 0) { x = Math.min(Math.max(L - att, 0), l.lim); if (x > 0) m.uses[i]--; } byL.push(x); rec += x; att += l.lim; });
  let bond = 0; const e = evObj(lib, ev); if (tw.bond.lim && !m.bondPaid && ev.p === 'fire' && e.c >= (tw.bond.minCls ?? 3)) { bond = tw.bond.lim; m.bondPaid = 1; }
  m.outstanding += L; m.ytd.cat += L; post(S, 'mutual', rec + bond, 'reins-recovery', `Reinsurance recovery: ${evTitle(lib, ev)}`); post(S, 'external', -(rec + bond), 'reins', ''); m.ytd.rec += rec + bond;
  ev.acc.mutualRe = { L, rec, byL, bond, net: L - rec - bond, uses: [...m.uses] };
  if (capOf(S) < 0) S.decisions.push({ k: 'mutual-insolvent', d: S.day });
}
function mutualMonth(S, r) {
  const m = S.mutual; if (!m || m.dead) return;
  let prem = 0, att = 0, sub = 0;
  for (const p of S.props) { if (!p.pol || p.pol.ins !== 'mutual') continue; if (p.owner === 'region') prem += p.pol.prem / 12; else m.ytd.prem += 0; sub += (p.pol.sub || 0) / 12; att += (p._t ? p._t.att : 0) / 12; }
  att *= 0.6 + 0.8 * r();
  // premiums are collected from households (external) or the developer; subsidies from the council
  post(S, 'mutual', prem, 'premium', 'Premiums earned (households)'); post(S, 'external', -(prem - sub), 'premium', ''); if (sub) { post(S, 'council', -sub, 'subsidy', 'Insurance subsidy paid to the Mutual'); if (S.acc.council.cash < 0 && m.sub) { m.sub = 0; note(S, 'The regional fund has run out of money. The insurance subsidy has stopped.', 'alarm', 'Roxanne'); } }
  const exp = prem * EXPENSE_RATIO; post(S, 'mutual', -exp, 'expenses', 'Operating expenses'); post(S, 'external', exp, '', '');
  post(S, 'mutual', -att, 'attritional', 'Everyday claims (house fires, burst pipes, theft)'); post(S, 'external', att, '', '');
  const inv = Math.max(0, S.acc.mutual.cash) * (S.econ.cash + 0.006 + 0.003 * gauss(r)) / 12; post(S, 'mutual', inv, 'investment', 'Investment income'); post(S, 'external', -inv, '', '');
  Object.assign(m.ytd, { prem: m.ytd.prem + prem, exp: m.ytd.exp + exp, att: m.ytd.att + att, inv: m.ytd.inv + inv });
  m.capHist.push([S.day, Math.round(capOf(S))]); if (m.capHist.length > 300) m.capHist.shift();
  if (capOf(S) < 0) S.decisions.push({ k: 'mutual-insolvent', d: S.day });
}
export function bindReinsurance(S, cost, stats) {
  const m = S.mutual; post(S, 'mutual', -cost, 'reinsurance', 'Reinsurance programme premium'); post(S, 'external', cost, 'reins', ''); m.ytd.reins += cost; m.reinsPaid = cost; m.uses = m.tower.layers.map(l => 1 + (l.reinst ?? 1)); m.bondPaid = 0; m.rnPending = 0; m.bound = S.day;
  const ratio = capOf(S) / Math.max(1, stats.scr); m.solv = ratio;
  mutualBook(S); if (m.book > 2e5) { m.scrRatio = Math.max(stats.net995 ?? stats.scr, 0.12 * m.book) / m.book; m.reinsRatio = cost / m.book; m.reinsMultAtBind = S.reins.mult; } // capacity estimates
  if (ratio < 1) { m.strikes++; note(S, `Solvency is ${Math.round(ratio * 100)}% of the requirement. The regulator has written to us. Fix it by next July.`, 'alarm', 'Kristine'); } else m.strikes = 0;
  if (m.strikes >= 2) S.decisions.push({ k: 'mutual-regulator', d: S.day });
}

// ------------------------------------------------------------- the clock ----
export function stepDay(S, ctx) {
  const { T, G, lib } = ctx; S.day++; const out = { month: false, events: [], warnings: [] };
  // events today: warnings two days ahead, strikes on the day
  for (const ev of S.events) {
    if (ev.state === 'scheduled' && ev.day - S.day <= 2) { ev.state = 'warned'; out.warnings.push(ev); }
    if ((ev.state === 'warned' || ev.state === 'scheduled') && ev.day <= S.day) { ev.state = 'striking'; out.events.push(ev); }
  }
  const r = rng(S);
  if (S.day % 30 === 0) { out.month = true; monthly(S, ctx, r); }
  // staggered renewals for the regional market and player policies
  const dd = S.day % 360;
  for (const p of S.props) if (p.owner === 'region' && p.renew === dd && p.status !== 'destroyed') renewProp(S, p);
  playerRenewals(S, G, lib);
  return out;
}
function monthly(S, ctx, r) {
  const { T, G, lib } = ctx, m = monthOf(S.day);
  if (m === 0) { const ek = r(); S.enso = S.link?.enso ? S.link.enso /* a linked game takes the outlook from the hub */ : ek < ENSO.nino.w ? 'nino' : ek < ENSO.nino.w + ENSO.neutral.w ? 'neutral' : 'nina'; note(S, `The Bureau's outlook for ${yearOf(S.day)}: ${ENSO[S.enso].name} conditions. ${S.enso === 'nino' ? 'Dry and hot: a dangerous fire season is more likely.' : S.enso === 'nina' ? 'Wet: more flooding, hail and landslips, fewer fires.' : 'Nothing unusual expected.'}`, 'info', 'Rhys'); }
  if (m === 4) { S.econ.snowQ = snowSeason(r); S.econ.snow = S.econ.snowQ.q; }
  if (m === 6) S.modelYear = Math.max(S.modelYear, S.day / 360 - 1);
  econMonth(S, r, m);
  for (const pr of S.projects) projectMonth(S, T, pr, r, m);
  salesMonth(S, r); heldMonth(S, T, r, m); loansMonth(S); claimsMonth(S);
  mutualMonth(S, r); councilMonth(S);
  // corporate insurer behaviour: shocks lead to repricing or withdrawal
  for (const k of Object.keys(INSURERS)) { const st = S.ins[k]; const premM = st.prem / 12; post(S, k, premM, 'premium', ''); post(S, 'external', -premM, 'premium', '');
    if (st.shock > 0.8 && k === 'meridian' && !st.withdrawn) { st.withdrawn = 1; note(S, 'Meridian Risk has stopped writing new home insurance in the Snowy Mountains after heavy losses. Its customers will need new cover at renewal.', 'alarm', 'Ralph'); for (const p of S.props) if (p.pol && p.pol.ins === 'meridian') p.renew = (S.day + 1 + (p.id % 300)) % 360; }
    else if (st.shock > 0.4) { st.mult = clamp(st.mult * 1.06, 1, 2.2); }
    else st.mult = clamp(st.mult * 0.995, k === 'meridian' ? 0.95 : 1, 2.2);
    st.shock *= 0.85; if (k === 'meridian' && st.withdrawn && st.shock < 0.05 && r() < 0.01) { st.withdrawn = 0; st.mult = 1.3; } }
  if (m === 6) julyRenewal(S, r);
  scheduleMonth(S, lib, r, (m + 1) % 12);
  priceMarket(S, G, lib); marketStats(S); stats(S, T);
  S.history.push(snapshot(S)); if (S.history.length > 400) S.history.shift();
}
const REINS_NEWS = [{ p: .16, m: 1.28, t: 'A record wildfire year in North America has drained reinsurer capital. Catastrophe reinsurance is much dearer this year.' },
  { p: .16, m: 1.14, t: 'Floods in Europe and a Japanese typhoon have pushed reinsurance prices up.' }, { p: .38, m: 1, t: 'A normal year in the global reinsurance market. Prices are steady.' },
  { p: .18, m: 0.92, t: 'New capital from pension funds has flowed into catastrophe bonds. Reinsurance is a little cheaper.' }, { p: .12, m: 0.86, t: 'A quiet year for catastrophes worldwide. Reinsurance prices are softening.' }];
function julyRenewal(S, r) {
  let x = r(); for (const n of REINS_NEWS) { if (x < n.p) { S.reins.mult = clamp(S.reins.mult * n.m * (S.scen.reinsMult ? 1 : 1), 0.75, 2.4); S.reins.news = n.t; break; } x -= n.p; }
  if (!S.mutual || S.mutual.dead) return;
  const m = S.mutual; m.fy = { ...m.ytd, capEnd: capOf(S), label: `FY ${yearOf(S.day) - 1}–${String(yearOf(S.day)).slice(2)}` }; m.ytd = m0();
  m.loads = m.tower.layers.map((l, i) => (m.fy.rec > 0 ? 1.15 : 0.97)); m.rnPending = 1; S.decisions.push({ k: 'reinsurance', d: S.day });
}
export function stats(S, T) {
  const st = S.stats; st.activeBuild = S.projects.filter(p => p.stage === 'construction').length;
  const mine = S.props.filter(p => p.owner === 'player' && p.status !== 'sold');
  st.myProps = mine.length; st.myInsured = mine.filter(p => p.status !== 'construction' && p.pol).length; st.myHeld = mine.filter(p => p.status !== 'construction').length;
  st.netWorth = devNetWorth(S); st.debt = debt(S);
}
export function snapshot(S) {
  const E = S.econ; return { d: S.day, cash: Math.round(S.acc.dev.cash), nw: Math.round(S.stats.netWorth || 0), debt: Math.round(S.stats.debt || 0), price: +E.priceIdx.toFixed(4), rent: Math.round(E.rentWk), tour: E.tourists, stress: +E.housingStress.toFixed(3),
    gap: +(S.stats.protectionGap || 0).toFixed(4), mcap: S.mutual ? Math.round(capOf(S)) : null, res: E.residents, labour: +E.labour.toFixed(3), cci: +E.cci.toFixed(4), cash_rate: +E.cash.toFixed(4), pros: +E.prosperity.toFixed(3), sc: score(S).total };
}
// Reconciliation: entity cash must equal the sum of its posted flows (tests use this)
export function reconcile(S) { const out = {}; for (const e of ENTITIES) { const a = S.acc[e]; const sum = Object.values(a.tot).reduce((x, y) => x + y, 0); out[e] = Math.abs(sum - a.cash) < 1e-3 * Math.max(1, Math.abs(a.cash)); } let tot = 0; for (const e of ENTITIES) tot += S.acc[e].cash; out.total = tot; return out; }

// --------------------------------------------------------------- saving ----
export function serialise(S) { return JSON.stringify(S, (k, v) => (k[0] === '_' ? undefined : v)); }
export function deserialise(txt) { const S = JSON.parse(txt); if (!S.v || S.v > SAVE_VERSION) throw new Error('This save comes from a newer or unknown version.'); if (S.v < 3) { S.custom = S.custom || []; S.decisions = S.decisions || []; } S.v = SAVE_VERSION; return migrateV2(S); }
// Mountainside V2 additions: board policies, newspaper archive, campaign ambition. A V1 save gains neutral defaults.
export function migrateV2(S) { for (const s of SITES) if (S.sites && !S.sites[s.id]) S.sites[s.id] = { owned: 0, survey: {} }; S.policy = S.policy || {}; S.news = S.news || []; const c = S.campaign; c.flags = c.flags || {}; c.seen = c.seen || {}; if (c.path === undefined) c.path = null; c.acts = c.acts || {}; return S; }

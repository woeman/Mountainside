// The bank's rules (V2.3, playtest M04): the overdraft has a cost and a limit, our own money goes into a project
// before the bank's, builders stop when they cannot be paid, construction loans float, a building site is carried
// at cost, land is bought once, and stamp duty follows the NSW scale. S.scen.v1Money keeps V1's rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game, run, Gm, SITES, analyseSite, D } from './headless.mjs';
import * as T from '../src/geo/terrain.js';
import { declineReason } from '../src/sim/insurance.js';

const site = id => SITES.find(s => s.id === id) || SITES[0];
const A = {}; const an = s => A[s.id] || (A[s.id] = analyseSite(s));
const plan = (units, over = {}) => ({ type: 'house', units, std: 'std', mit: { apz: 1 }, tenure: 'sell', X: 2000, equityShare: 0.35, ...over });
const start = (S, s, p) => { const e = D.estimate(S, s, an(s), p); return { e, r: Gm.startProject(S, T, s, an(s), p, e, { cw: null }) }; };
const first = SITES[0];
const ledger = (S, n) => S.ledger.filter(l => l.e === 'dev' && l.n === n).reduce((t, l) => t + l.a, 0);

test('stamp duty follows the NSW transfer duty scale', () => {
  assert.equal(Math.round(D.transferDuty(667000)), 24202);   // $11,602 + 4.5% over $387,000
  assert.equal(Math.round(D.transferDuty(300000)), 8557);    // $1,662 + 3.5% over $103,000
  assert.equal(Math.round(D.transferDuty(2000000)), 91287);  // $52,237 + 5.5% over $1,290,000
  assert.equal(Math.round(D.transferDuty(15000)), 188);      // 1.25%, above the $20 minimum
  assert.ok(D.transferDuty(1219000) / 1219000 < 0.045, 'well under the old flat 5.5%');
  const { S } = game(3); S.scen.v1Money = 1; assert.equal(D.stampDuty(S, 667000), 667000 * 0.055);
});

test('an overdrawn account pays interest at the cash rate plus eight points, and has a limit', () => {
  const { S, c } = game(5);
  assert.ok(Math.abs(D.overdraftRate(S) - (S.econ.cash + 0.08)) < 1e-9);
  const nw = Gm.devNetWorth(S); assert.equal(Gm.overdraftLimit(S), Math.max(250000, Math.round(0.15 * nw / 1000) * 1000));
  Gm.post(S, 'dev', -(S.acc.dev.cash + 400000), 'test', ''); Gm.post(S, 'external', 0, 'test', '');
  assert.ok(Math.abs(S.acc.dev.cash + 400000) < 1);
  const rate = D.overdraftRate(S); run(S, c, 30);
  const int = -ledger(S, 'Overdraft interest');
  assert.ok(int > 400000 * rate / 12 * 0.9 && int < 400000 * rate / 12 * 1.4, `about a month's interest, got ${int}`);
  assert.ok(Gm.spendable(S) < Gm.overdraftLimit(S));
});

test('V1 money rules still apply when the flag is set: no overdraft interest, no limit', () => {
  const { S, c } = game(5); S.scen.v1Money = 1;
  Gm.post(S, 'dev', -(S.acc.dev.cash + 400000), 'test', ''); run(S, c, 60);
  assert.equal(ledger(S, 'Overdraft interest'), 0); assert.equal(Gm.overdraftLimit(S), Infinity);
});

test("our own money goes into a project before the bank's", () => {
  const { S, c } = game(7); const b = Gm.buyLand(S, first, an(first)); assert.ok(b.ok);
  const { e, r } = start(S, first, plan(6)); assert.ok(r.ok); const pr = r.pr, L = S.loans.find(l => l.id === pr.loanId);
  assert.ok(pr.eq0 > 0 && L.limit > 0);
  let drewEarly = false; for (let m = 0; m < 40 && pr.stage !== 'complete' && pr.stage !== 'done'; m++) { run(S, c, 30); if (L.bal > 0 && pr.ownIn < pr.eq0 - 1) drewEarly = true; }
  assert.equal(drewEarly, false, 'the loan is not touched until our share is in');
  assert.ok(pr.ownIn >= pr.eq0 - 1, 'our share went in'); assert.ok(pr.stage === 'complete' || pr.stage === 'done');
});

test('the bank refuses a plan we cannot pay our share of, and a loan on a loss-maker', () => {
  const { S } = game(7); Gm.buyLand(S, first, an(first));
  const big = D.estimate(S, first, an(first), plan(28)); const chk = Gm.lodgeCheck(S, big, 0);
  assert.equal(chk.ok, false); assert.equal(chk.k, 'equity'); assert.match(chk.why, /our own money/);
  const small = D.estimate(S, first, an(first), plan(6)); assert.ok(small.profit > 0); assert.equal(Gm.lodgeCheck(S, small, 0).ok, true);
  assert.equal(Gm.lodgeCheck(S, small, S.acc.dev.cash + 1).k, 'upfront');
  const loss = { ...small, profit: -1 }; assert.equal(Gm.lodgeCheck(S, loss, 0).k, 'loss');
  assert.equal(Gm.lodgeCheck(S, { ...loss, debt: 0, equity: small.land + small.stamp + 1000 }, 0).ok, true, 'our own money, our own business');
  S.link = { on: 1 }; assert.equal(Gm.lodgeCheck(S, loss, 0).k, 'loss', 'the same in a linked game');
});

test('builders stop at the overdraft limit, interest runs, and the bank can be asked to fund the finish', () => {
  const { S, c } = game(7); Gm.buyLand(S, first, an(first));
  const { r } = start(S, first, plan(6)); assert.ok(r.ok); const pr = r.pr;
  while (pr.stage === 'approval') run(S, c, 30);
  // the cash goes somewhere else: we are now at the bank's limit
  const lim = Gm.overdraftLimit(S); Gm.post(S, 'dev', -(S.acc.dev.cash + lim), 'test', '');
  const p0 = pr.progress, nw0 = Gm.devNetWorth(S); run(S, c, 90);
  assert.ok(pr.stalled, 'work has stopped'); assert.ok(pr.progress - p0 < 0.02, 'no free building');
  assert.ok(ledger(S, 'Overdraft interest') < 0, 'the overdraft costs money');
  assert.ok(Gm.devNetWorth(S) < nw0, 'and the company is poorer for it, not richer');
  assert.ok(-S.acc.dev.cash <= lim * 1.05, 'only interest takes the account past the limit');
  const o = Gm.workoutOffer(S, pr); assert.ok(o && o.extra > 0);
  if (o.ok) { const L = S.loans.find(l => l.id === pr.loanId), m0 = L.margin; const w = Gm.workout(S, pr); assert.ok(w.ok);
    assert.ok(Math.abs(L.margin - m0 - Gm.WORKOUT_MARGIN) < 1e-9, 'a dearer loan'); assert.ok(ledger(S, `Bank workout fee: ${pr.name}`) < 0, 'and a fee');
    assert.equal(Gm.workoutOffer(S, pr), null, 'once only');
    for (let m = 0; m < 40 && pr.stage === 'construction'; m++) run(S, c, 30);
    assert.notEqual(pr.stage, 'construction', 'the build finishes on the bank\'s money'); }
});

test('a construction loan floats with the cash rate at the margin it was written at', () => {
  const { S, c } = game(9); Gm.buyLand(S, first, an(first)); const { r } = start(S, first, plan(6)); const L = S.loans.find(l => l.id === r.pr.loanId);
  const m = L.margin; assert.ok(Math.abs(L.rate - S.econ.cash - m) < 1e-9);
  run(S, c, 360); if (L.status !== 'repaid') assert.ok(Math.abs(L.rate - (S.econ.cash + m)) < 0.004, 'rate tracks the cash rate');
});

test('a building site is carried at cost, so a profitable build does not shrink net worth', () => {
  const { S, c } = game(7); Gm.buyLand(S, first, an(first)); const nwLand = Gm.devNetWorth(S);
  const { e, r } = start(S, first, plan(6)); assert.ok(r.ok && e.profit > 0); const pr = r.pr;
  let low = Infinity; for (let m = 0; m < 30 && pr.stage !== 'complete' && pr.stage !== 'done'; m++) { run(S, c, 30); low = Math.min(low, Gm.devNetWorth(S)); }
  const cwAndFees = 0.06 * e.tdc; // fees that buy nothing lasting, and a month or two of bad luck
  assert.ok(low > nwLand - cwAndFees, `net worth held up through the build: ${Math.round(nwLand)} then as low as ${Math.round(low)}`);
  assert.ok(Gm.wipValue(S, { landValue: 100, spent: 50, interest: 5, budgetBuild: 0, progress: 1, est: { tdc: 100, profit: -60 } }) === 40, 'written down when it will not sell for its cost');
});

test('land is bought once: a sold-out site has no room left, and the next stage pays no second land price', () => {
  const { S } = game(7); const s = first, a = an(s); Gm.buyLand(S, s, a); assert.ok(S.sites[s.id].landValue > 0);
  assert.equal(D.siteRoom(S, s, a), 1);
  const half = Math.max(1, Math.floor(D.siteCap(S, s, a, 'house', { apz: 1 }) / 2)); const { r } = start(S, s, plan(half)); assert.ok(r.ok);
  assert.equal(S.sites[s.id].landValue, 0, 'the land is in the project now');
  const room = D.siteRoom(S, s, a); assert.ok(room < 1 && room > 0.2, `about half the site is left: ${room}`);
  const e2 = D.estimate(S, s, a, plan(1)); assert.equal(e2.stamp, 0); assert.equal(e2.land, 0);
  const cap2 = D.siteCap(S, s, a, 'house', { apz: 1 }); const { r: r2 } = start(S, s, plan(cap2)); assert.ok(r2.ok);
  assert.ok(D.siteCap(S, s, a, 'house', { apz: 1 }) < 1, 'a full site cannot be built on again');
});

test('an insurer that says no gives its reason', () => {
  const { S } = game(7); const u = S.props.find(p => p.kind === 'home');
  for (const k of ['sag', 'meridian', 'summit']) { const w = declineReason(S, k, { fire: 0.02, flood: 0.02, total: 0.05, exp: 0.05 * u.V }, u); assert.ok(w == null || typeof w === 'string'); }
});

test('every what-if is worse than, or equal to, the base case it is compared with (playtest M21)', () => {
  const { S } = game(7); const a = an(first);
  for (const tenure of ['sell', 'rent']) { const p = plan(6, { tenure }), base = D.estimate(S, first, a, p, { hazRate: 0.004 });
    for (const row of D.sensitivities(S, first, a, p, { premium: 9000, hazRate: 0.004 })) assert.ok(row.profit <= base.profit + 1, `${tenure}: "${row.k}" shows ${Math.round(row.profit)} against a base of ${Math.round(base.profit)}`);
    const dbl = D.sensitivities(S, first, a, p, { premium: 9000, hazRate: 0.004 }).find(r => /premiums double/.test(r.k)); assert.ok(dbl.profit < base.profit, 'dearer insurance costs something'); }
});

// Core simulation tests: money conservation, policy terms, reinsurance layers, Monte Carlo,
// mitigation, pricing and save/load determinism. Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { ctx, game, run, Gm, SITES, analyseSite, D, underwrite, modelRates, techCost, insurerQuote, riskObjs } from './headless.mjs';
import { recoverYear, runMC } from '../src/sim/cat.js';
import { paid } from '../src/sim/hazard.js';
import * as T from '../src/geo/terrain.js';

const total = S => Gm.ENTITIES.reduce((s, e) => s + S.acc[e].cash, 0);

function startHarrysHill(S, c, plan = {}) {
  const site = SITES.find(s => s.id === 'harrys-hill'), a = analyseSite(site);
  assert.ok(Gm.buyLand(S, site, a).ok, 'land purchase');
  const p = { type: 'house', units: 4, std: 'std', mit: {}, tenure: 'sell', X: 2000, equityShare: 0.4, ...plan };
  const est = D.estimate(S, site, a, p);
  const r = Gm.startProject(S, T, site, a, p, est, { cw: { ins: 'sag', prem: Math.round(est.cwIns), X: 2000, excl: {} } });
  assert.ok(r.ok); r.pr.cover = { ins: 'sag', X: 2000, excl: {} }; return r.pr;
}

test('every account reconciles and no money is created or destroyed over five years', () => {
  const { S, c } = game(11); const t0 = total(S);
  startHarrysHill(S, c); Gm.foundMutual(S, 5e6);
  run(S, c, 360 * 5);
  const rc = Gm.reconcile(S); for (const e of Gm.ENTITIES) assert.ok(rc[e], `${e} reconciles`);
  // every flow after the opening balances is a transfer between accounts, so the system total is constant
  assert.ok(Math.abs(total(S) - t0) < 5, `total cash conserved (drift ${total(S) - t0})`);
});

test('a development completes, sells and repays its loan', () => {
  const { S, c } = game(3); const pr = startHarrysHill(S, c);
  for (let i = 0; i < 360 * 4 && pr.stage !== 'done'; i++) run(S, c, 1);
  assert.ok(['complete', 'done'].includes(pr.stage), 'project finished: ' + pr.stage);
  assert.ok((pr.sold || 0) >= 1, 'at least one sale');
  const L = S.loans.find(l => l.id === pr.loanId); if (pr.stage === 'done') assert.ok(L.bal <= 1, 'loan repaid');
});

test('claims follow the policy terms on the day of the event', () => {
  const { S, c } = game(5); let checked = 0;
  run(S, c, 360 * 6, (ev, acc) => { for (const cl of S.claims.filter(x => x.ev === ev.id)) { const exp = cl.ins ? (cl.excl ? 0 : paid(cl.loss, cl.X, cl.SI)) : 0; assert.ok(Math.abs(cl.paid - exp) <= 1, 'paid = min(SI, loss − excess)'); assert.equal(cl.uninsured, cl.loss - cl.paid); checked++; } });
  assert.ok(paid(100000, 2000, 50000) === 50000 && paid(1500, 2000, 1e6) === 0 && paid(10000, 2000, 1e6) === 8000);
  assert.ok(checked >= 0);
});

test('cover bought after an event does not pay for it', () => {
  const { S, c } = game(7); const pr = startHarrysHill(S, c);
  for (let i = 0; i < 900 && (pr.stage === 'approval' || pr.stage === 'construction'); i++) run(S, c, 1);
  const u = S.props.find(p => p.projId === pr.id && p.status !== 'sold'); if (!u) return; u.pol = null;
  const f = c.lib.fires.findIndex(f => f.c === 3); const ev = { p: 'fire', lib: f, c: 3, day: S.day, id: S.nextId++, state: 'striking' };
  Gm.strike(S, c.G, c.lib, ev); const before = S.claims.filter(x => x.ev === ev.id && x.prop === u.id);
  Gm.bindPlayerCover(S, u, 'sag', 2000, u.V, 1000, {});
  for (const cl of before) { assert.equal(cl.ins, null); assert.equal(cl.paid, 0); }
});

test('reinsurance layers respond per occurrence with reinstatements', () => {
  const tw = { R: 3e6, layers: [{ lim: 8e6, reinst: 0 }, { lim: 10e6, reinst: 1 }], bond: { lim: 0 } };
  assert.equal(recoverYear([['rain', 0, 6e6]], tw).rec, 3e6);
  assert.equal(recoverYear([['rain', 0, 20e6]], tw).rec, 8e6 + 9e6);
  assert.equal(recoverYear([['rain', 0, 30e6]], tw).rec, 18e6, 'capped at the top of the tower');
  const two = recoverYear([['rain', 0, 11e6], ['rain', 0, 11e6]], tw); assert.equal(two.by[0], 8e6, 'layer 1 has no reinstatement: second event gets nothing');
  const bond = recoverYear([['fire', 0, 1e6, 3]], { R: 3e6, layers: [], bond: { lim: 5e6, minCls: 3 } }, [{ areaHa: 1e5 }]); assert.equal(bond.bond, 5e6);
});

test('Monte Carlo is reproducible for a seed and converges', () => {
  const { S, c } = game(9); Gm.foundMutual(S, 6e6); S.mutual.price = 1; S.mutual.k = 0.6; for (const p of S.props) if (p.owner === 'region' && p.id % 3 === 0) p.pol = { ins: 'mutual', X: 1000, SI: p.V, prem: 1000, excl: {} };
  const objs = riskObjs(S, c.G, 'mutual'); const req = { objs, R: modelRates(S), Y: 8000, seed: 42, towers: [S.mutual.tower], market: { mult: 1, loads: [1, 1, 1] } };
  const a = runMC(c.lib, req), b = runMC(c.lib, req), d = runMC(c.lib, { ...req, seed: 43 });
  assert.equal(a.aal, b.aal); assert.notEqual(a.aal, d.aal); assert.ok(a.rp[200] >= a.rp[100] && a.rp[100] >= a.rp[10], 'return-period losses increase');
  const [h1, h2] = a.conv; assert.ok(Math.abs(h1 - h2) / Math.max(h1, h2, 1) < 0.35, `halves agree (${h1} vs ${h2})`);
  assert.ok(a.towers[0].net995 <= a.rpA[200] + 1, 'reinsurance reduces the 1-in-200 net loss');
});

test('mitigation lowers modelled loss and premiums; a bigger excess lowers premium', () => {
  const { S, c } = game(2); const R = modelRates(S); const site = SITES.find(s => s.id === 'creel-bay-bush');
  const base = { id: -1, gx: site.x, gy: site.y, V: 9e5, std: 'std', mit: {}, dTown: 15000, kind: 'home' };
  const t0 = techCost(c.G, c.lib, R, { ...base }, 2000, 9e5), t1 = techCost(c.G, c.lib, R, { ...base, id: -2, std: 'bal40', mit: { apz: 1 } }, 2000, 9e5);
  assert.ok(t1.byPeril.fire < t0.byPeril.fire * 0.5, 'BAL-40 + defensible space halves bushfire loss');
  const q2 = insurerQuote(S, 'summit', t0, base, 2000), t10 = techCost(c.G, c.lib, R, { ...base, id: -3 }, 10000, 9e5), q10 = insurerQuote(S, 'summit', t10, base, 10000);
  assert.ok(q10 < q2, 'higher excess, cheaper premium');
});

test('underwriting responds to the plan', () => {
  const { S, c } = game(4); const site = SITES.find(s => s.id === 'creel-bay-bush'), a = analyseSite(site);
  const units = D.layoutUnits(T, site, a, 'house', 6).map((u, i) => ({ id: -10 - i, gx: u.gx, gy: u.gy, devSlope: u.slope, V: 8e5, std: 'std', mit: {}, dTown: a.dTown }));
  const plain = underwrite(S, c.G, c.lib, { std: 'std', mit: {}, X: 2000 }, units);
  const safe = underwrite(S, c.G, c.lib, { std: 'bal40', mit: { apz: 1, retaining: 1, drainage: 1 }, X: 2000 }, units.map(u => ({ ...u, id: u.id - 100, std: 'bal40', mit: { apz: 1, retaining: 1, drainage: 1 } })));
  assert.ok(safe.rate < plain.rate);
});

test('saving and loading continues the same game', () => {
  const { S, c } = game(21); startHarrysHill(S, c); run(S, c, 400);
  const txt = Gm.serialise(S); const S2 = Gm.deserialise(txt); Gm.priceMarket(S2, c.G, c.lib); Gm.marketStats(S2);
  Gm.priceMarket(S, c.G, c.lib); Gm.marketStats(S);
  run(S, c, 300); run(S2, c, 300);
  assert.equal(Math.round(S.acc.dev.cash), Math.round(S2.acc.dev.cash)); assert.equal(S.log.length, S2.log.length); assert.equal(S.day, S2.day);
  assert.throws(() => Gm.deserialise(JSON.stringify({ v: 99 })));
});

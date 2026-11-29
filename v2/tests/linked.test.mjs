// Mountainside linked to the OzBot hub (src/linked/): the economy comes in each month, a report goes out,
// the manager runs the company when nobody plays, and the standalone game is left alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/linked/index.js';
import * as GM from '../src/sim/game.js';
import { devRate } from '../src/sim/develop.js';
import { game, run } from './headless.mjs';

const ctx = L.createEngine();
const pad = n => String(n).padStart(2, '0');
// A stand-in for the hub: the snapshot it would hand Jindabyne in month k (0 = January 2027).
const snap = (k, over = {}) => ({ date: `${2027 + Math.floor(k / 12)}-${pad(k % 12 + 1)}`,
  national: { cash: 4.35, cpi: 2.6, aud: 0.66, naturalRate: 4.5, mortgageRate: 6.25, ...over.national },
  region: { unemployment: 4.5, dwellingPrice: 100 * 1.004 ** k, labourSupply: 100, localConfidence: 100, enso: 0, weather: { snowDepth: [0, 0, 0, 0, 0, 0.45, 0.74, 0.87, 0.5, 0.1, 0, 0][k % 12], fireDanger: 0.2 }, ...over.region },
  costs: { constructionCosts: 100 * 1.003 ** k, financeRate: 4.35 + 4.8, ...over.costs }, shocks: over.shocks || [], policy: { programs: [] } });
const eco = (k, over) => L.readEconomy(snap(k, over));
const open = (seed = 11, k = 0) => L.openCompany(ctx, { seed, economy: eco(k) });
const months = (S, from, n, over) => { let r; for (let k = from; k < from + n; k++) r = L.stepMonth(S, ctx, eco(k, over)); return r; };

test('a linked company takes its interest rate from the hub, and the standalone game does not change', () => {
  const S = open(); months(S, 0, 2, { national: { cash: 6.1 }, costs: { financeRate: 6.1 + 4.8 } });
  assert.ok(Math.abs(S.econ.cash - 0.061) < 1e-9, 'cash rate follows the hub');
  assert.ok(Math.abs(devRate(S) - (0.061 + 0.032)) < 1e-9, 'a normal lending margin adds nothing extra');
  months(S, 2, 1, { national: { cash: 6.1 }, costs: { financeRate: 6.1 + 6.8 } });
  assert.ok(Math.abs(devRate(S) - (0.061 + 0.032 + 0.02)) < 1e-9, 'a credit squeeze in the hub is passed on');
  const { S: solo, c } = game(11); run(solo, c, 90);
  assert.equal(solo.link, undefined); assert.equal(solo.econ.spread, undefined);
  assert.notEqual(solo.econ.cash, S.econ.cash);
});

test('the manager builds, the books reconcile, and reports arrive one a month in order', () => {
  const S = open(12); const dates = []; let built = 0, r;
  for (let k = 0; k < 60; k++) { r = L.stepMonth(S, ctx, eco(k)); dates.push(r.date); built += r.completions; assert.ok(r.activity >= -1 && r.activity <= 1); }
  assert.equal(dates[0], '2027-01'); assert.equal(dates[59], '2031-12'); assert.equal(new Set(dates).size, 60);
  assert.equal(L.nextDate(S), '2032-01');
  assert.ok(built > 0, `dwellings completed in five years: ${built}`);
  const rec = GM.reconcile(S); for (const k of GM.ENTITIES) assert.ok(rec[k], `${k} reconciles`);
  assert.ok(r.output.yearValue > 0); assert.equal(r.subgame, 'mountainside');
});

test('the hub is told insurance totals only', () => {
  const S = open(13); const r = months(S, 0, 13);
  assert.deepEqual(Object.keys(r.insurance).sort(), ['insuredLoss', 'protectionGap', 'uninsuredLoss']);
  assert.ok(r.insurance.protectionGap > 0 && r.insurance.protectionGap < 1);
  const text = JSON.stringify({ ...r, story: null });
  for (const word of ['meridian', 'summit', 'sag', 'mutual":{', 'tower', 'reins']) assert.ok(!text.toLowerCase().includes(word), `no ${word} in the report`);
});

test('a saved company carries on exactly where it left off', () => {
  const A = open(14); months(A, 0, 14);
  const B = L.loadCompany(ctx, JSON.parse(JSON.stringify(L.pack(A))));
  months(A, 14, 8); months(B, 14, 8);
  assert.equal(B.acc.dev.cash, A.acc.dev.cash); assert.equal(B.rs, A.rs); assert.equal(B.props.length, A.props.length);
  assert.deepEqual(L.describe(B), L.describe(A));
});

test('a company opened part-way through the calendar starts in that month, and one handed back mid-month finishes it', () => {
  const S = L.openCompany(ctx, { seed: 15, economy: eco(29) });
  assert.equal(L.nextDate(S), '2029-06');
  assert.throws(() => L.setEconomy(S, eco(30)), /2029-06/);
  for (let d = 0; d < 11; d++) GM.stepDay(S, ctx); // the player leaves on the 12th
  assert.equal(L.nextDate(S), '2029-06');
  const r = L.stepMonth(S, ctx, eco(29));
  assert.equal(r.date, '2029-06'); assert.equal(S.day % 30, 0); assert.equal(L.nextDate(S), '2029-07');
});

test('a failed company is recapitalised instead of ending the game', () => {
  const S = open(16); months(S, 0, 3);
  GM.post(S, 'dev', -30e6, 'test', 'test: lose a fortune'); GM.post(S, 'external', 30e6, 'test', '');
  let rescued = null; for (let k = 3; k < 12 && !rescued; k++) { const r = L.stepMonth(S, ctx, eco(k)); if (/rescued/.test(r.headline || '')) rescued = r; }
  assert.ok(rescued, 'the rescue makes the news'); assert.equal(S.link.rescues, 1);
  assert.ok(S.acc.dev.cash > 0 && S.stats.netWorth > 0);
  assert.ok(GM.reconcile(S).dev);
});

test('a national bushfire emergency in the hub raises the fire risk here while it lasts', () => {
  const S = open(17); months(S, 0, 1, { shocks: [{ id: 'bushfires', title: 'Catastrophic bushfire season', stage: 'active' }] });
  assert.equal(S.link.hazF.fire, 2.2); assert.ok(S.notes.some(n => /national bushfire emergency/.test(n.t)));
  months(S, 1, 1); assert.equal(S.link.hazF.fire, undefined);
});

test('El Niño and the snow season come from the hub', () => {
  const S = open(18); months(S, 0, 12, { region: { enso: 1 } });
  assert.equal(S.enso, 'nino');
  const poor = open(19); for (let k = 0; k < 9; k++) L.stepMonth(poor, ctx, eco(k, k >= 5 ? { region: { weather: { snowDepth: 0.2 } } } : {}));
  assert.ok(poor.econ.snow < 0.8, `thin snow in the hub makes a poor season here (${poor.econ.snow})`);
});

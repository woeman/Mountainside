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

test("the month's cash rate applies from the first day of the month, not when its books close (playtest M10)", () => {
  const S = open(); months(S, 0, 2);
  assert.ok(Math.abs(S.econ.cash - 0.0435) < 1e-9);
  // the Reserve Bank moves in the hub's month 2: the company is in that month and has not closed it yet
  const e = eco(2, { national: { cash: 4.6 }, costs: { financeRate: 4.6 + 4.8 } });
  assert.equal(L.previewEconomy(S, e), true); assert.ok(Math.abs(S.econ.cash - 0.046) < 1e-9, 'shown at once');
  assert.equal(L.previewEconomy(S, eco(5, { national: { cash: 9 } })), false, 'another month is refused'); assert.ok(Math.abs(S.econ.cash - 0.046) < 1e-9);
  const S2 = open(); months(S2, 0, 2); L.setEconomy(S2, e); assert.ok(Math.abs(S2.econ.cash - 0.046) < 1e-9, 'setEconomy applies the rates too');
  assert.ok(Math.abs(L.describe(S2).loanRate - (4.6 + 3.2)) < 0.011, 'and the hub is told the new loan rate');
});

test('the game page asks the hub for the rates on the first day of each month, quietly', async () => {
  const posts = []; let handler = null; const parent = { postMessage: m => posts.push(m) };
  const had = { w: globalThis.window, a: globalThis.addEventListener };
  globalThis.window = { parent }; globalThis.addEventListener = (t, f) => { handler = f; };
  try {
    const { createBridge } = await import('../src/linked/bridge.js');
    const S0 = open(); months(S0, 0, 1); let S = null, paused = 0, toasts = 0, rates = 0;
    const B = createBridge({ ctx: () => ctx, game: () => S, start: s => { S = s; }, pause: () => paused++, resume: () => {}, toast: () => toasts++, rates: () => rates++ });
    const say = d => handler({ source: parent, data: d });
    say({ oz: 'init', state: L.pack(S0) });
    assert.deepEqual(posts.at(-1), { ms: 'month-request', date: L.nextDate(S) }, 'an early look on arrival');
    say({ oz: 'blocked', reason: 'The Reserve Bank Board meets next.' }); assert.equal(paused + toasts, 0, 'a blocked early look says nothing');
    // the month goes by; at its end the real question is asked and answered
    while ((S.day + 1) % 30 !== 0) { assert.equal(B.mayStep(S, false), true); GM.stepDay(S, ctx); }
    const n = posts.length; assert.equal(B.mayStep(S, false), false); assert.equal(posts.length, n + 1);
    say({ oz: 'month', economy: eco(1, { national: { cash: 4.6 }, costs: { financeRate: 9.4 } }) });
    assert.equal(B.mayStep(S, false), true); GM.stepDay(S, ctx); B.monthDone(S);
    assert.equal(posts.at(-2).ms, 'month-done'); assert.deepEqual(posts.at(-1), { ms: 'month-request', date: L.nextDate(S) }, 'and an early look at the new month');
    say({ oz: 'month', economy: eco(2, { national: { cash: 4.85 }, costs: { financeRate: 9.65 } }) });
    assert.ok(Math.abs(S.econ.cash - 0.0485) < 1e-9, 'the new month shows the hub rate straight away'); assert.equal(rates, 1);
    // an early look that has not been answered by the end of the month becomes the real question
    while ((S.day + 1) % 30 !== 0) { B.mayStep(S, false); GM.stepDay(S, ctx); }
    assert.equal(B.mayStep(S, false), false); say({ oz: 'month', economy: eco(2, { national: { cash: 4.85 }, costs: { financeRate: 9.65 } }) }); assert.equal(B.mayStep(S, false), true);
  } finally { globalThis.window = had.w; globalThis.addEventListener = had.a; }
});

test('the manager is held to the bank rules: no loss-makers, no site built twice, no project it cannot pay its share of (playtest M12, M16)', () => {
  const S = open(23); let worst = Infinity;
  for (let k = 0; k < 96; k++) { const before = S.projects.length; L.stepMonth(S, ctx, eco(k));
    for (const pr of S.projects.slice(before)) { const Ln = S.loans.find(l => l.id === pr.loanId); if (Ln) assert.ok(pr.est.profit >= 0, `${pr.name} was lent on with a profit of ${Math.round(pr.est.profit)}`); }
    worst = Math.min(worst, S.acc.dev.cash + GM.overdraftLimit(S)); }
  assert.ok(S.projects.length >= 2, 'the manager still builds');
  assert.ok(worst > -5e5, `the account stays about within the overdraft limit (worst ${Math.round(worst)})`);
  for (const id of new Set(S.projects.map(p => p.siteId))) { const built = S.props.filter(u => S.projects.some(p => p.siteId === id && p.id === u.projId)).length; const site = [...Object.values(S.custom || {})].find(s => s.id === id); if (site) continue;
    assert.ok(S.sites[id].landValue === 0 || !S.projects.some(p => p.siteId === id), 'land is paid for once'); assert.ok(built > 0); }
});

// V2 balance change for High Country Mutual (28 Nov 2026): cheaper reinsurance, a capacity limit and a
// reachable chapter 13 goal. The V1 baseline test switches the capacity limit off, so it still proves that
// everything else matches V1; these tests check the deliberate differences.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game, run, Gm } from './headless.mjs';
import { priceTower, REINS, V1_REINS } from '../src/sim/cat.js';
import { mutualCapacity } from '../src/sim/insurance.js';
import { setGapTarget, gapTarget, gapMet } from '../src/story/campaign.js';

test("the reinsurer's margin is about half of V1's for the same tower and losses", () => {
  const tw = { R: 3e6, layers: [{ lim: 8e6, reinst: 1 }, { lim: 40e6, reinst: 1 }, { lim: 0, reinst: 1 }], bond: { lim: 0 } };
  const stats = { expLayer: [1.2e6, 0.4e6, 0], expBond: 0 }, market = { mult: 1, loads: [1, 1, 1] };
  const now = priceTower(stats, tw, market).total, v1 = priceTower(stats, tw, market, V1_REINS).total;
  const el = stats.expLayer[0] + stats.expLayer[1];
  assert.ok(now > el, 'the reinsurer still charges more than its expected losses');
  assert.ok(now - el < 0.6 * (v1 - el), `margin V2 ${now - el} vs V1 ${v1 - el}`);
  assert.ok(REINS.load(0) > 1 && REINS.minRol[0] > 0);
});

function book(capLimit) {
  const { S, c } = game(7); run(S, c, 720); Gm.foundMutual(S, 4e6); if (capLimit != null) S.mutual.capLimit = capLimit;
  run(S, c, 300); const n = S.props.filter(p => p.pol?.ins === 'mutual').length; return { S, n };
}
test('the Mutual stops taking new homes when its capital is used up, and existing customers still renew', () => {
  const capped = book(), open = book(0);
  const c = mutualCapacity(capped.S);
  assert.ok(capped.n < open.n * 0.8, `capped ${capped.n} vs uncapped ${open.n}`);
  assert.ok(c.book <= c.max * 1.05 + 1e4, `book ${c.book} within capacity ${c.max}`);
  const sum = capped.S.props.reduce((s, p) => s + (p.pol?.ins === 'mutual' && p.status !== 'destroyed' ? p.pol.prem : 0), 0);
  assert.ok(Math.abs(sum - capped.S.mutual.book) < 1, 'book tracks the policies');
  const mine = capped.S.props.find(p => p.pol?.ins === 'mutual'); assert.ok(mine);
  assert.ok(Gm.quotesFor(capped.S, mine).mutual, 'an existing customer is always quoted');
  assert.equal(mutualCapacity(open.S).max, Infinity);
});

test('chapter 13 asks for a gap below 20%, or just above the pre-crisis gap if that was already higher', () => {
  const S = { campaign: {} }; assert.equal(gapTarget(S), 0.2);
  setGapTarget(S, 0.13); assert.equal(gapTarget(S), 0.2);
  setGapTarget(S, 0.244); assert.equal(gapTarget(S), 0.28);
});
test('chapter 13 is not met the moment the crisis starts, before households have renewed', () => {
  const { S, c } = game(7); run(S, c, 720); Gm.foundMutual(S, 8e6); run(S, c, 200);
  Gm.bindReinsurance(S, 0, { scr: 1.5e6, net995: 1e6 }); S.campaign.flags.crisisDay = S.day; setGapTarget(S, S.stats.protectionGap); Gm.insuranceCrisis(S);
  assert.ok(S.stats.protectionGap < gapTarget(S)); assert.equal(gapMet(S), false);
});

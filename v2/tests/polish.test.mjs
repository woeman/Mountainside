// The goal banner's numbers and the display-only seasons and weather (OzBot polish, Dec 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { game, ctx, Gm } from './headless.mjs';
import { goalOf } from '../src/story/goal.js';
import { seasonAt, weatherAt } from '../src/render/seasons.js';
import { CHAPTERS } from '../src/story/campaign.js';

test('the goal banner reads the real chapter step and moves through the five acts', () => {
  const c = ctx(), S = Gm.newState(c.T, { seed: 3, mode: 'campaign' }); Gm.migrateV2?.(S); Gm.initMarket(S, c.G, c.lib); Gm.stats(S, c.T);
  const g1 = goalOf(S), ch1 = CHAPTERS.find(x => x.n === 1);
  assert.equal(g1.title, ch1.steps[0].obj); assert.match(g1.kicker, /Act I of V/); assert.ok(g1.value >= 0 && g1.value < 0.2); assert.equal(g1.status, 'ok');
  assert.match(g1.why, /five acts/);
  S.campaign.step = 2; assert.ok(goalOf(S).value > g1.value, 'a finished step moves the meter');
  S.campaign.ch = 9; S.campaign.step = 0; const g3 = goalOf(S); assert.match(g3.kicker, /Act III of V/); assert.ok(g3.value >= 0.4 && g3.value < 0.6);
  S.campaign.ch = 15; assert.match(goalOf(S).kicker, /legacy/i);
  S.campaign.ch = 1; S.acc.dev.cash = -5e6; S.campaign.neg = 4; assert.equal(goalOf(S).status, 'bad');
  S.campaign.failed = 1; assert.equal(goalOf(S).status, 'lost');
});
test('a sandbox company gets a goal too, from its ambition or the Jindabyne Score', () => {
  const { S } = game(2); const g = goalOf(S); assert.match(g.label, /Jindabyne Score \d+ of 100/); assert.ok(g.value >= 0 && g.value <= 1);
  S.campaign.path = 'magnate'; const g2 = goalOf(S); assert.match(g2.title, /Property Magnate/); assert.match(g2.label, /% of the ambition/);
});
test('the snow line comes down through winter and goes back up; trees turn in autumn', () => {
  const jan = seasonAt(15), apr = seasonAt(3 * 30 + 15), jul = seasonAt(6 * 30 + 15), aug = seasonAt(7 * 30 + 15), oct = seasonAt(9 * 30 + 15);
  assert.equal(jan.snowK, 0); assert.ok(jul.snowLine < 1350 && aug.snowLine <= jul.snowLine && oct.snowLine > aug.snowLine);
  assert.ok(seasonAt(7 * 30 + 15, 1.3).snowLine < aug.snowLine, 'a big snow year brings it lower');
  assert.ok(apr.autumn > 0.7 && jan.autumn === 0 && jul.bare > 0.9 && oct.blossom > 0.9 && oct.melt > jan.melt * 3 && jan.dry > 0.8 && oct.flush > 0.9);
  for (let d = 0; d < 720; d++) { const a = seasonAt(d), b = seasonAt(d + 1); assert.ok(Math.abs(a.snowLine - b.snowLine) < 12, 'no jumps from day to day'); }
});
test('weather follows the season, repeats for the same day, and the simulation overrides it', () => {
  const count = (m0, m1, kind) => { let n = 0; for (let y = 0; y < 20; y++) for (let d = m0 * 30; d < m1 * 30; d++) if (weatherAt(y * 360 + d, { seed: 5 }).kind === kind) n++; return n / (20 * (m1 - m0) * 30); };
  assert.ok(count(5, 9, 'snow') > 0.15); assert.equal(count(0, 2, 'snow'), 0); assert.ok(count(0, 2, 'storm') > 0.02); assert.ok(count(9, 11, 'rain') > 0.1);
  assert.deepEqual(weatherAt(400, { seed: 9 }), weatherAt(400, { seed: 9 }));
  assert.equal(weatherAt(10, { event: 'fire' }).amb, 'fire'); assert.equal(weatherAt(200, { event: 'rain' }).amb, 'storm'); assert.equal(weatherAt(10, { warned: 'fire' }).kind, 'firedanger');
});

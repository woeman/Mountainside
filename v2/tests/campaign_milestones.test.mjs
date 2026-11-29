// Campaign milestone wording must match what it counts (playtest, 29 Nov 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { game } from './headless.mjs';
import { ACTS, metrics } from '../src/sim/paths.js';
import { CHAPTERS } from '../src/story/campaign.js';

test("Act II's 'tourism or worker property built or under way' counts a project that is only under way", () => {
  const { S } = game(3); const ms = () => ACTS.find(a => a.n === 2).ms(metrics(S), S)[1];
  assert.equal(ms().ok, false);
  S.projects.push({ id: 'p-test', siteId: 'cobbin-flats', stage: 'approval', plan: { type: 'worker' }, units: [], est: { tdc: 1, margin: 0 } });
  assert.equal(ms().ok, true, 'a lodged worker block counts');
  S.projects[S.projects.length - 1].plan.type = 'house';
  assert.equal(ms().ok, false, 'a lodged house does not');
});

test('chapter 16 sends the player to a Headquarters tab that can always take a gift', () => {
  const st = CHAPTERS.find(c => c.n === 16).steps.find(s => s.id === 'fund');
  assert.match(st.t, /Funding tab/);
});

test("starting from chapter 10 or later counts as having come through Act III's fire season", () => {
  const { S } = game(4); const fire = () => ACTS.find(a => a.n === 3).ms(metrics(S), S)[0];
  assert.equal(fire().ok, S.log.some(e => e.p === 'fire'));
  S.campaign.flags.fireSeason = 1; assert.equal(fire().ok, true);
});

// Each catastrophe report gets only its own kind of illustration, and recording the damage by
// cause does not change any result.
import test from 'node:test'; import assert from 'node:assert/strict';
import { game, Gm } from './headless.mjs';
import { eventArtKey } from '../src/story/eventart.js';
test('event illustrations match the event', () => {
  const { S, c } = game(7); const seen = { flood: 0, landslip: 0 };
  assert.equal(eventArtKey({ p: 'fire' }, {}), 'aftermath');
  for (const p of ['hail', 'wind']) assert.equal(eventArtKey({ p }, {}), 'storm');
  for (let i = 0; i < c.lib.rains.length; i++) { const ev = { p: 'rain', lib: i, id: S.nextId++, day: S.day }; const acc = Gm.strike(S, c.G, c.lib, ev); const k = eventArtKey(ev, acc);
    const fl = acc.byCause.flood || 0, sl = acc.byCause.slip || 0; assert.ok(Math.abs(fl + sl - acc.gross) < 1, 'causes add up to the gross loss');
    assert.equal(k, sl > fl ? 'landslip' : 'flood'); seen[k]++; assert.notEqual(k, 'aftermath'); }
  assert.ok(seen.flood > 0 && seen.landslip > 0, 'both rain illustrations are used: ' + JSON.stringify(seen));
});

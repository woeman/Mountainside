// Facts the playtest found wrong (M09, M18): the fire danger scale, fire names, and when chapter 9's fire comes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FDR } from '../src/sim/hazard.js';
import { fireDay } from '../src/story/campaign.js';
import { evTitle } from '../src/sim/game.js';
import { monthOf } from '../src/core/util.js';

test('fire danger uses the four levels of the Australian Fire Danger Rating System', () => {
  assert.deepEqual(FDR, ['Moderate', 'High', 'Extreme', 'Catastrophic']);
});

test('a named fire is called a fire', () => {
  const lib = { fires: [{ c: 2 }] };
  assert.equal(evTitle(lib, { p: 'fire', lib: 0, name: 'Ingebirah' }), 'Extreme fire danger: the Ingebirah fire');
  assert.equal(evTitle(lib, { p: 'fire', lib: 0 }), 'Extreme fire danger: the bushfire');
});

test("chapter 9's fire comes in summer whatever month the chapter starts", () => {
  for (let start = 0; start < 360 * 3; start += 7) { const d = fireDay(start), m = monthOf(d);
    assert.ok(d > start + 10, 'time for the warning'); assert.ok(d - start <= 300, 'within the year');
    assert.ok(m === 11 || m === 0 || m === 1 || (m === 2 && d % 30 < 14), `start day ${start} gives a fire in month ${m + 1}`); }
  assert.equal(monthOf(fireDay(8 * 30)), 11, 'from 1 September it waits for December');
});

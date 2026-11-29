// Regression tests for two statements that had been swallowed into the end of a line comment in
// src/sim/game.js: the home count in a loss report, and the regulator's solvency warnings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game, run, Gm } from './headless.mjs';

test('a loss report counts the homes that were damaged', () => {
  const { S, c } = game(7); run(S, c, 60);
  let best = null;
  for (let i = 0; i < c.lib.rains.length; i++) {
    const { S: S2, c: c2 } = game(7); run(S2, c2, 60);
    const acc = Gm.strike(S2, c2.G, c2.lib, { p: 'rain', lib: i, id: S2.nextId++, day: S2.day });
    if (!best || acc.n > best.n) best = acc; if (best.n > 20) break;
  }
  assert.ok(best.n > 0, 'the storm damaged something');
  assert.ok(best.homes > 0, `homes counted: ${best.homes} of ${best.n} damaged properties`);
  assert.ok(best.homes <= best.n);
});

test('two binds below the capital requirement bring in the regulator; a compliant bind resets the count', () => {
  const { S, c } = game(7); run(S, c, 720); Gm.foundMutual(S, 4e6); run(S, c, 60);
  const cap = S.acc.mutual.cash; const low = { scr: Math.abs(cap) * 50 + 1e9, net995: 1e6 }, fine = { scr: 1, net995: 1 };
  Gm.bindReinsurance(S, 0, low); assert.equal(S.mutual.strikes, 1);
  assert.ok(!S.decisions.some(d => d.k === 'mutual-regulator'));
  Gm.bindReinsurance(S, 0, fine); assert.equal(S.mutual.strikes, 0, 'meeting the requirement clears the warning');
  Gm.bindReinsurance(S, 0, low); Gm.bindReinsurance(S, 0, low); assert.equal(S.mutual.strikes, 2);
  assert.ok(S.decisions.some(d => d.k === 'mutual-regulator'), 'the regulator steps in after two years below the requirement');
});

// The guide's buttons: every recommendation's action must call something the application really has.
// (Playtest M02: "Show me where" called a function on the wrong object and threw.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { game, run } from './headless.mjs';
import { scan } from '../src/guide/rhys.js';
import { CHAPTERS } from '../src/story/campaign.js';

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
// what the application object offers, read from the source so the test cannot drift from it
const appHas = name => new RegExp(`\\bA\\.${name} = `).test(main);
function recorder() { const calls = []; const app = new Proxy({}, { get: (_, k) => (...a) => { calls.push(String(k)); } }); return { app, calls }; }
const ui = () => ({ selSite: null, panel: null, flags: {}, tpl: {}, plan: null });

test("every guide button calls a function the application has, in every chapter and step", () => {
  const seen = new Set();
  for (const ch of CHAPTERS) for (let step = 0; step < ch.steps.length; step++) {
    const { S } = game(3, { mode: 'campaign', chapter: ch.n }); S.campaign.ch = ch.n; S.campaign.step = step; S.unlocked.ch = Math.min(15, ch.n);
    const { app, calls } = recorder();
    for (const r of scan(S, ui(), app)) { if (r.act) assert.doesNotThrow(() => r.act.fn(), `${r.id} in chapter ${ch.n} step ${step}`); if (r.auto) assert.doesNotThrow(() => r.auto()); }
    calls.forEach(c => seen.add(c));
    if (ch.steps[step].where) assert.ok(calls.includes('showWhere'), `chapter ${ch.n} step ${ch.steps[step].id} offers "Show me where"`);
  }
  for (const name of seen) assert.ok(appHas(name), `the application has no ${name}()`);
  assert.ok(seen.has('showWhere'));
});

test('the guide buttons of a troubled company work too (overdrawn, uninsured, unsold stock, a fire warning)', () => {
  const { S, c } = game(5); run(S, c, 30);
  S.acc.dev.cash = -5e5; S.decisions.push({ k: 'insolvency', d: S.day });
  S.props.push({ id: S.nextId++, owner: 'player', type: 'house', kind: 'home', gx: 222, gy: 418, V: 7e5, mv: 1.3e6, status: 'complete', tenure: 'rent', pol: null, dmg: 0, mit: {}, std: 'std' });
  S.events.push({ p: 'fire', c: 2, state: 'warned', id: S.nextId++, day: S.day + 2, lib: 0 });
  S.loans.push({ id: S.nextId++, kind: 'investment', bal: 1e6, limit: 1e6, rate: 0.06, status: 'breach', breachDay: S.day, lvr: 0.8 });
  const { app, calls } = recorder(); const recs = scan(S, ui(), app);
  assert.ok(recs.length >= 4);
  for (const r of recs) { r.act?.fn(); r.auto?.(); }
  for (const name of new Set(calls)) assert.ok(appHas(name), `the application has no ${name}()`);
});

test('every "Show me where" target names a control that exists in the screens', () => {
  const src = main + readFileSync(new URL('../src/ui/panels.js', import.meta.url), 'utf8');
  for (const ch of CHAPTERS) for (const st of ch.steps) { const el = st.where?.el; if (!el) continue; const id = el.slice(1);
    assert.ok(src.includes(`id="${id}"`) || src.includes(`'${id}'`) || /^speed\d$/.test(id), `${el} (chapter ${ch.n}, ${st.id}) is not on any screen`); }
});

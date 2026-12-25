// What the OzBot hub loads to run Mountainside with no screen: the simulation, the manager who runs the company
// when nobody is playing it, and the report that goes back to the shared economy. Built by tools/build-linked.mjs
// into dist/ms-linked.js, which sets globalThis.MSLinked (it also works as a Node import).
import { makeCtx, geoInput } from '../sim/context.js';
import { genLibrary } from '../sim/hazard.js';
import * as GM from '../sim/game.js';
import { LINK_VERSION, SITE_ID, NORMAL_OUTPUT, readEconomy, setEconomy, previewEconomy, openCompany, loadCompany, pack, describe, report, nextDate, rescue, hasFailed } from './adapter.js';
import { pilotBefore, pilotAfter } from './autopilot.js';

export const LIB_SEED = 20270101; // the same event library as the game page builds

/** The engine: Jindabyne's terrain, the hazard model and the library of 690 simulated events. About 3 seconds. */
export function createEngine(lib) { const ctx = makeCtx(null); ctx.lib = lib || genLibrary(ctx.G, LIB_SEED); return ctx; }
/**
 * The same, but the event library is built in a background worker where the browser allows it, so the hub's
 * screen does not freeze while it loads. Falls back to building it here.
 */
export function createEngineAsync() {
  return new Promise((res) => {
    const here = () => setTimeout(() => res(createEngine()), 0);
    try {
      const src = typeof __WORKER_SRC__ !== 'undefined' ? __WORKER_SRC__ : null;
      if (!src || typeof Worker === 'undefined' || typeof Blob === 'undefined') return here();
      const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      w.onerror = () => { w.terminate(); here(); };
      w.onmessage = (e) => { const m = e.data; if (m.type === 'lib') { w.terminate(); res(createEngine(m.lib)); } else if (m.type === 'error') { w.terminate(); here(); } };
      w.postMessage({ type: 'init', geo: geoInput(), seed: LIB_SEED });
    } catch (e) { here(); }
  });
}

/**
 * Play the month on the hub's board: the days left in it, then close the books. `economy` is readEconomy() of the
 * hub's snapshot for that month. With autopilot the manager makes the decisions. Returns the month's report.
 */
export function stepMonth(S, ctx, economy, { autopilot = true } = {}) {
  setEconomy(S, economy);
  if (autopilot) pilotBefore(S, ctx);
  do { const o = GM.stepDay(S, ctx); for (const ev of o.events) GM.strike(S, ctx.G, ctx.lib, ev); } while (S.day % 30 !== 0);
  if (autopilot) pilotAfter(S, ctx);
  return report(S);
}

/** Play up to n days without closing a month, as a player who leaves part-way through one. The game page steps its own days. */
export function playDays(S, ctx, n) { for (let i = 0; i < n && (S.day + 1) % 30 !== 0; i++) { const o = GM.stepDay(S, ctx); for (const ev of o.events) GM.strike(S, ctx.G, ctx.lib, ev); } return S.day; }

export { LINK_VERSION, SITE_ID, NORMAL_OUTPUT, readEconomy, setEconomy, previewEconomy, openCompany, loadCompany, pack, describe, report, nextDate, rescue, hasFailed, pilotBefore, pilotAfter };

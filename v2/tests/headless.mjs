// Headless simulation harness used by the tests and for balancing.
import { makeCtx, riskObjs } from '../src/sim/context.js';
import { genLibrary } from '../src/sim/hazard.js';
import * as Gm from '../src/sim/game.js';
import { SITES } from '../src/sim/catalog.js';
import { analyseSite } from '../src/geo/terrain.js';
import * as D from '../src/sim/develop.js';
import { underwrite, modelRates, techCost, insurerQuote } from '../src/sim/insurance.js';
let LIB = null;
export function ctx() { const c = makeCtx(null); if (!LIB) LIB = genLibrary(c.G, 2027); c.lib = LIB; return c; }
export function game(seed = 1, opts = {}) { const c = ctx(); const S = Gm.newState(c.T, { seed, mode: 'sandbox', ...opts }); Gm.initMarket(S, c.G, c.lib); Gm.stats(S, c.T); return { S, c }; }
export function run(S, c, days, onEvent) { for (let d = 0; d < days; d++) { const o = Gm.stepDay(S, c); for (const ev of o.events) { const acc = Gm.strike(S, c.G, c.lib, ev); onEvent && onEvent(ev, acc); } } }
export { Gm, SITES, analyseSite, D, underwrite, modelRates, techCost, insurerQuote, riskObjs };

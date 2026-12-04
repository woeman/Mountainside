// Catastrophe-model worker: builds the stochastic event library once, then runs Monte Carlo
// simulations of the Mutual's portfolio on request, so the game never freezes.
import { makeGeo, genLibrary } from '../sim/hazard.js';
import { runMC } from '../sim/cat.js';
let G = null, LIB = null;
self.onmessage = e => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      self.postMessage({ type: 'hello' }); /* tells the page the worker is running, so it can start the heavy landscape build */
      G = makeGeo(m.geo);
      LIB = genLibrary(G, m.seed, p => self.postMessage({ type: 'progress', p }));
      const fires = LIB.fires.map(f => ({ c: f.c, ig: f.ig, windFrom: f.windFrom, hours: f.hours, cells: f.cells, I: f.I, arr: f.arr, burnt: f.burnt, areaHa: f.areaHa }));
      self.postMessage({ type: 'lib', lib: { fires, rains: LIB.rains, hails: LIB.hails, winds: LIB.winds } });
    } else if (m.type === 'mc') {
      self.postMessage({ type: 'mc', id: m.id, res: runMC(LIB, m) });
    }
  } catch (err) { self.postMessage({ type: 'error', id: m.id, msg: String(err && err.stack || err) }); }
};

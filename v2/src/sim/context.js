// Bundles terrain + hazard geo for the simulation.
import * as T from '../geo/terrain.js';
import { makeGeo, siteHaz } from './hazard.js';
import { vulOf } from './insurance.js';
export function geoInput() { return { W: T.W, H: T.H, CELL: T.CELL, elev: T.elev, lc: T.lc, treef: T.treef, water: T.water, droad: T.droad, slope: T.slope, acc: T.acc, hand: T.hand, sacc: T.sacc, dlake: T.dlake, tpi: T.tpi, LAKE: T.LAKE }; }
export function makeCtx(lib) { const G = makeGeo(geoInput()); G.dTown = (gx, gy) => Math.hypot(gx - T.TOWN.x, gy - T.TOWN.y) * T.CELL; return { T, G, lib }; }
export function riskObjs(S, ctxG, owner) {
  // serialisable risk objects for the worker
  return S.props.filter(p => p.pol && p.pol.ins === owner && p.status !== 'destroyed').map(p => { const h = p._h || (p._h = siteHaz(ctxG, p.gx, p.gy, p.devSlope)); return { gx: p.gx, gy: p.gy, V: p.V, vul: vulOf(p), X: p.pol.X, lim: p.pol.SI, excl: p.pol.excl, h }; });
}

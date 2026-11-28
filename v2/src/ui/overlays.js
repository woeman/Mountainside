// Analytical map overlays. Each returns an RGBA texture for the 30 m grid plus a legend.
// Ramps are perceptually ordered (viridis/magma-like); risk overlays add hatching so they
// do not rely on colour alone.
import * as T from '../geo/terrain.js';
import { siteHaz, floodDepth, ensureMaps, objEAL, rates } from '../sim/hazard.js';
import { INSURERS } from '../sim/catalog.js';
import { landPrice } from '../sim/develop.js';
const { W, H } = T, N = W * H;
const VIR = ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725'], MAG = ['#fcfdbf', '#fc8961', '#b73779', '#51127c', '#000004'], BLU = ['#f7fbff', '#9ecae1', '#4292c6', '#08519c', '#08306b'], RDY = ['#ffffcc', '#feb24c', '#fd8d3c', '#e31a1c', '#800026'];
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function ramp(stops, t) { t = Math.max(0, Math.min(1, t)); const k = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(k)), f = k - i, a = hex(stops[i]), b = hex(stops[i + 1]); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }
const grad = s => `linear-gradient(90deg,${s.join(',')})`;
export const OVERLAYS = {
  elev: { g: 'Geography', name: 'Elevation', unit: 'm', min: 760, max: 1500, stops: VIR, f: i => T.elev[i], fmt: v => Math.round(v) + ' m' },
  slope: { g: 'Geography', name: 'Slope', unit: '°', min: 0, max: 35, stops: MAG.slice().reverse(), f: i => T.slope[i], fmt: v => v.toFixed(1) + '°' },
  aspect: { g: 'Geography', name: 'Aspect (direction the slope faces)', min: 0, max: 360, stops: ['#3b6fb6', '#5ec962', '#fde725', '#e8603c', '#3b6fb6'], f: i => T.slope[i] < 2 ? -1 : T.aspect[i], fmt: v => v < 0 ? 'Flat' : T.compass(v) + '-facing', labels: ['N', 'E', 'S', 'W', 'N'] },
  view: { g: 'Geography', name: 'Lake views', min: 0, max: 1, stops: BLU, f: i => T.view[i], fmt: v => Math.round(v * 16) + ' of 16 bearings see the lake' },
  drainage: { g: 'Geography', name: 'Drainage and creek lines', min: 0, max: 1, stops: ['#fff7ec', '#9ecae1', '#2171b5', '#08306b'], f: i => Math.min(1, Math.log10(T.acc[i] + 1) / 4), fmt: (v, i) => `${(T.acc[i] * 0.0009).toFixed(2)} km² drains through here · ${T.hand[i].toFixed(1)} m above nearest drainage` },
  veg: { g: 'Environment', name: 'Vegetation and land cover (ESA WorldCover)', classes: { 10: ['#2f5b2c', 'Tree cover'], 20: ['#8a8f3c', 'Shrubland'], 30: ['#d9c56b', 'Grassland'], 40: ['#e4b888', 'Cropland / pasture'], 50: ['#9b8f86', 'Built-up'], 60: ['#b8b2a6', 'Bare'], 80: ['#3d78b5', 'Water'], 90: ['#5f9b8f', 'Wetland'], 100: ['#a9b88a', 'Moss / herbfield'] }, f: i => T.lc[i], fmt: v => T.LC_NAME[v] || '—' },
  road: { g: 'Infrastructure', name: 'Distance to the nearest road', labels: ['0 m', '1 km', '2 km+'], min: 0, max: 2000, stops: VIR.slice().reverse(), f: i => T.droad[i], fmt: v => Math.round(v) + ' m' },
  landval: { g: 'Development', name: 'Simulated land value', labels: ['$10/m²', '$85/m²', '$160/m²'], min: 10, max: 160, stops: VIR, f: null, fmt: v => '$' + Math.round(v) + '/m² (simulated)' },
  fire: { g: 'Insurance', name: 'Bushfire exposure (modelled)', labels: ['Low', 'Moderate', 'High'], min: 0, max: 1, stops: RDY, hatch: .55, f: null, fmt: v => (v * 100).toFixed(0) + ' / 100 exposure index' },
  flood: { g: 'Insurance', name: 'Flood depth in a 1-in-100-year rain event', labels: ['0 m', '1.25 m', '2.5 m+'], min: 0, max: 2.5, stops: BLU, hatch: .5, f: null, fmt: v => v > 0 ? v.toFixed(2) + ' m above ground (modelled)' : 'Not flooded in this event' },
  slip: { g: 'Insurance', name: 'Landslip susceptibility (illustrative)', labels: ['Low', 'Moderate', 'High'], min: 0, max: 1, stops: ['#fff5eb', '#fdae6b', '#e6550d', '#7f2704'], hatch: .6, f: null, fmt: v => (v * 100).toFixed(0) + ' / 100 (gradient and drainage proxy, not geology)' },
  eal: { g: 'Insurance', name: 'Expected annual loss for a standard $800k house', labels: ['0%', '0.6%', '1.2%+ a year'], min: 0, max: 0.012, stops: RDY, hatch: .6, f: null, fmt: v => (v * 100).toFixed(2) + '% of rebuild cost a year' },
  insurable: { g: 'Insurance', name: 'Insurability of a standard house', classes: { 1: ['#3f9a5a', 'Mainstream insurers quote'], 2: ['#d6b84a', 'Only the new entrant (Meridian) quotes'], 3: ['#e07b39', 'Specialist cover only (Summit)'], 4: ['#a3271d', 'Uninsurable at any price'] }, f: null, hatchClass: 3, fmt: v => ({ 1: 'Mainstream insurers quote', 2: 'Only Meridian quotes', 3: 'Specialist cover only', 4: 'Uninsurable' })[v] || '—' },
  market: { g: 'Insurance', name: 'Who insures each existing home', classes: { 1: ['#3d6fb4', 'Southern Alpine General'], 2: ['#c2672f', 'Meridian Risk'], 3: ['#6d4c9a', 'Summit Specialty'], 4: ['#2f9a7a', 'High Country Mutual'], 5: ['#e5232b', 'Uninsured'] }, f: null, fmt: v => ({ 1: 'Southern Alpine General', 2: 'Meridian Risk', 3: 'Summit Specialty', 4: 'High Country Mutual', 5: 'Uninsured' })[v] || 'No homes here' },
};
const cache = {};
const ckey = (key, S) => key + (key === 'market' || key === 'landval' ? ':' + (S.day / 30 | 0) : key === 'eal' || key === 'insurable' ? ':' + (S.day / 360 | 0) + ':' + S.modelYear.toFixed(1) : '');
export function computeOverlay(key, S, ctx) {
  const o = OVERLAYS[key]; const out = new Uint8Array(N * 4); let vals = cache[ckey(key, S)];
  if (!vals) {
    vals = new Float32Array(N);
    if (o.f) for (let i = 0; i < N; i++) vals[i] = o.f(i);
    else if (key === 'fire') { ensureMaps(ctx.lib); const R = rates({ neutral: 1 }, { fire: 1, rain: 1, hail: 1, wind: 1 }); const G = ctx.G, acc = new Float32Array(G.CN);
      for (const f of ctx.lib.fires) { const w = R.fireCls[f.c] / (ctx.lib.fires.length / 4); for (let p = 0; p < f.cells.length; p++) acc[f.cells[p]] += w * f.I[p]; }
      let mx = 0; for (let k = 0; k < G.CN; k++) mx = Math.max(mx, acc[k]); for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; vals[i] = T.water[i] ? 0 : Math.sqrt(acc[((y / 3) | 0) * G.CW + ((x / 3) | 0)] / (mx * 0.7)); } }
    else if (key === 'flood') { const s100 = ctx.lib.rains.map(e => e.s).sort((a, b) => a - b)[Math.floor(ctx.lib.rains.length * (1 - 1 / 110))]; for (let i = 0; i < N; i++) { if (T.water[i]) continue; const h = siteHaz(ctx.G, i % W + .5, (i / W | 0) + .5); vals[i] = floodDepth(h, s100); } }
    else if (key === 'slip') for (let i = 0; i < N; i++) { if (T.water[i]) continue; vals[i] = siteHaz(ctx.G, i % W + .5, (i / W | 0) + .5).susc; }
    else if (key === 'eal' || key === 'insurable') { const R = rates({ nino: .25, neutral: .5, nina: .25 }, { fire: 1, rain: 1, hail: 1, wind: 1 }); const co = new Float32Array(Math.ceil(W / 3) * Math.ceil(H / 3)); const CW = Math.ceil(W / 3);
      for (let y = 1; y < H; y += 3) for (let x = 1; x < W; x += 3) { const i = y * W + x; if (T.water[i]) continue; const h = siteHaz(ctx.G, x + .5, y + .5); const dT = Math.hypot(x - T.TOWN.x, y - T.TOWN.y) * 30; const v = { fire: 1, flood: 1, slip: 1, hail: 1, wind: 1, brig: dT < 4000 ? .6 : dT < 12000 ? .9 : 1.05, floor: .3 };
        const e = objEAL(ctx.lib, R, h, { gx: x + .5, gy: y + .5, V: 8e5, vul: v }, 1000); co[((y / 3) | 0) * CW + ((x / 3) | 0)] = e.total / 8e5; }
      for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0, r = co[((y / 3) | 0) * CW + ((x / 3) | 0)]; vals[i] = key === 'eal' ? r : T.water[i] ? 0 : r <= INSURERS.sag.maxRate ? 1 : r <= INSURERS.meridian.maxRate ? 2 : r <= INSURERS.summit.maxRate ? 3 : 4; } }
    else if (key === 'landval') { for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const i = y * W + x; const a = { view: T.view[i], dRoad: T.droad[i], dTown: Math.hypot(x - T.TOWN.x, y - T.TOWN.y) * 30, slope: T.slope[i], dLake: T.dlake[i], area: 1000 }; const v = T.water[i] ? 0 : landPrice(S, a) / 1000; for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) if (x + dx < W && y + dy < H) vals[(y + dy) * W + x + dx] = v; } }
    else if (key === 'market') { const M = { sag: 1, meridian: 2, summit: 3, mutual: 4 }; for (const p of S.props) { if (p.owner !== 'region' || p.kind !== 'home' || p.status === 'destroyed') continue; const i = T.idx(p.gx, p.gy), v = p.pol ? M[p.pol.ins] : 5; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * W + dx; if (j >= 0 && j < N && !vals[j]) vals[j] = v; } vals[i] = v; } }
    if (key === 'fire' || key === 'eal') { const b = vals.slice(); for (let pass = 0; pass < 2; pass++) { const src = pass ? vals.slice() : b; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (T.water[i]) continue; let s2 = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s2 += src[i + dy * W + dx]; vals[i] = s2 / 9; } } }
    cache[ckey(key, S)] = vals;
  }
  for (let i = 0; i < N; i++) { const v = vals[i], o4 = i * 4, x = i % W, y = (i / W) | 0; let c, a = 200;
    if (T.water[i] && key !== 'veg') { out[o4 + 3] = 0; continue; }
    if (o.classes) { const k = o.classes[v]; if (!k) { out[o4 + 3] = 0; continue; } c = hex(k[0]); if (o.hatchClass && v >= o.hatchClass && ((x + y) % 4 === 0)) c = c.map(q => q * 0.55); }
    else { if (v < 0) { c = [200, 200, 200]; a = 90; } else { const t = (v - o.min) / (o.max - o.min); if ((key === 'flood' && v <= 0) || (key === 'fire' && v < 0.03) || (key === 'slip' && v < 0.03) || (key === 'eal' && v < 0.0004)) { out[o4 + 3] = 0; continue; } c = ramp(o.stops, t); if (o.hatch && t > o.hatch && ((x - y + 4000) % 4 === 0)) c = c.map(q => q * 0.5); } }
    out[o4] = c[0]; out[o4 + 1] = c[1]; out[o4 + 2] = c[2]; out[o4 + 3] = a; }
  return { rgba: out, vals };
}
export function legendHTML(key) {
  const o = OVERLAYS[key]; if (!o) return '';
  if (o.classes) return `<b>${o.name}</b>` + Object.values(o.classes).map(([c, l]) => `<div><i style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${c};vertical-align:-2px;margin-right:6px"></i>${l}</div>`).join('') + (o.hatchClass ? '<div style="color:#666">Hatched: hard or impossible to insure</div>' : '');
  const lab = o.labels || [o.fmt(o.min, 0), o.fmt((o.min + o.max) / 2, 0), o.fmt(o.max, 0)];
  return `<b>${o.name}</b><div class="ramp" style="background:${grad(o.stops)}"></div><div class="rlab">${lab.map(l => `<span>${String(l).split(' (')[0]}</span>`).join('')}</div>${o.hatch ? '<div style="color:#666">Hatched where values are high</div>' : ''}<div style="color:#666;margin-top:3px">Hover the map for exact values.</div>`;
}

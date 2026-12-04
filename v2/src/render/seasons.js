// The Snowy Mountains year and its weather, for display only: nothing here touches the simulation. Pure functions
// of the game day (360-day year, day 0 = 1 January), so the same day always looks the same and Node can test it.
//   seasonAt(day, snowQ)  smooth 0..1 strengths: snow line (m), spring flush, summer curing, autumn colour,
//                         bare branches, blossom, snow melt in the creeks
//   weatherAt(day, o)     the day's weather: clear, cloud, mist, rain, storm, snow, smoke haze, plus what the
//                         simulation is doing (fire, flood rain, hail, a fire-danger warning)
const TAB = {                       // value in the middle of each month, January first
  winter: [0, 0, 0, 0, .1, .55, .95, 1, .7, .25, 0, 0],            // how far the snow line has come down
  flush: [0, 0, 0, .1, .2, .3, .35, .5, .85, 1, .7, .25],           // green growth: autumn break, then the spring flush
  dry: [.9, 1, .75, .4, .15, .05, 0, 0, 0, .1, .4, .7],             // grass curing to gold
  autumn: [0, 0, .2, .8, 1, .3, 0, 0, 0, 0, 0, 0],                  // exotic trees turning red and gold
  bare: [0, 0, 0, 0, .25, .9, 1, 1, .35, 0, 0, 0],                  // leaves down
  blossom: [0, 0, 0, 0, 0, 0, 0, .1, .9, 1, .4, 0],                 // fresh leaf and blossom
  melt: [.1, .05, .05, .1, .2, .3, .35, .5, .9, 1, .6, .25],        // water in the creeks: snow melt peaks in October
};
const lerp = (a, b, t) => a + (b - a) * t;
function tab(name, day) { const t = TAB[name], f = (((day % 360) + 360) % 360) / 30 - 0.5, i = Math.floor(f), k = f - i; return lerp(t[(i + 12) % 12], t[(i + 13) % 12], k); }
export const SEASON_NAMES = ['Summer', 'Autumn', 'Winter', 'Spring'];
export function seasonAt(day, snowQ = 1) {
  const q = snowQ ?? 1, winter = tab('winter', day);
  return { winter, snowLine: 1700 - winter * 420 * q - (q > 1.1 ? 80 * winter : 0), snowK: Math.min(1, winter * 1.6), flush: tab('flush', day), dry: tab('dry', day),
    autumn: tab('autumn', day), bare: tab('bare', day), blossom: tab('blossom', day), melt: Math.min(1.3, tab('melt', day) * (0.75 + 0.25 * q)) };
}
// a hash of whole numbers to 0..1 (the weather must not use the simulation's random numbers)
function h(a, b) { let x = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; }
export const WX = {
  clear: { label: 'Clear', icon: '☀' }, cloud: { label: 'Cloudy', icon: '☁' }, mist: { label: 'Valley mist', icon: '🌫' }, rain: { label: 'Rain', icon: '🌧', amb: 'rain', level: 0.6 },
  storm: { label: 'Thunderstorm', icon: '⛈', amb: 'storm', level: 0.9 }, snow: { label: 'Snow falling', icon: '🌨' }, smoke: { label: 'Smoke haze', icon: '🌫' },
  hail: { label: 'Hailstorm', icon: '⛈', amb: 'storm', level: 1 }, flood: { label: 'Flooding rain', icon: '⛈', amb: 'storm', level: 1 }, fire: { label: 'Bushfire', icon: '🔥', amb: 'fire', level: 1 },
  firedanger: { label: 'Fire danger: hot and windy', icon: '🔥' }, wind: { label: 'Gale', icon: '💨' },
};
/** o: { seed, enso (-1 La Niña .. 1 El Niño), snowQ, event: 'fire'|'rain'|'hail'|'wind'|null, warned: 'fire'|'rain'|... } -> { kind, label, icon, amb, level } */
export function weatherAt(day, o = {}) {
  const pick = k => ({ kind: k, amb: null, level: 0, ...WX[k] });
  if (o.event === 'fire') return pick('fire'); if (o.event === 'rain') return pick('flood'); if (o.event === 'hail') return pick('hail'); if (o.event === 'wind') return pick('wind');
  if (o.warned === 'fire') return pick('firedanger'); if (o.warned === 'rain') return pick('rain');
  const m = Math.floor((((day % 360) + 360) % 360) / 30), spell = Math.floor(day / 3), r = h(spell, (o.seed | 0) + 17), r2 = h(day, (o.seed | 0) + 91), enso = o.enso || 0, q = o.snowQ ?? 1;
  const wet = 1 - 0.3 * enso;                                      // La Niña years are wetter, El Niño years drier and smokier
  if (m >= 5 && m <= 8) { const ps = (m === 8 ? 0.16 : m === 5 ? 0.22 : 0.36) * Math.min(1.4, q); if (r < ps) return pick('snow'); if (r < ps + 0.22) return pick('mist'); if (r < ps + 0.4) return pick('cloud'); return pick('clear'); }
  if (m >= 9 && m <= 10) { if (r < 0.2 * wet) return pick('rain'); if (r < 0.2 * wet + 0.06 && r2 < 0.5) return pick('storm'); if (r < 0.45) return pick('cloud'); return pick('clear'); }
  if (m === 11 || m <= 1) { if (r < 0.1 * wet) return pick(r2 < 0.6 ? 'storm' : 'rain'); if (r > 1 - 0.08 * (1 + enso)) return pick('smoke'); if (r < 0.22) return pick('cloud'); return pick('clear'); }
  if (r < 0.12 * wet) return pick('rain'); if (r < 0.3) return pick('mist'); if (r < 0.42) return pick('cloud'); return pick('clear');      // autumn: still days, mist on the lake
}

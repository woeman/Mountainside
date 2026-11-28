// Small shared helpers. Units: money in AUD, distances in metres, time in game days.
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// Seeded PRNG (mulberry32). State is a plain number so it can be saved.
export function makeRng(seed) {
  const r = { s: seed >>> 0 };
  r.next = () => {
    let t = (r.s = (r.s + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return r;
}
export const gauss = r => { const u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307 * v); };
export function poisson(lam, r) {
  if (lam <= 0) return 0;
  if (lam > 30) return Math.max(0, Math.round(lam + Math.sqrt(lam) * gauss(r)));
  const L = Math.exp(-lam); let k = 0, p = 1;
  do { k++; p *= r(); } while (p > L);
  return k - 1;
}
export const pickW = (items, w, r) => { let s = 0; for (const x of w) s += x; let u = r() * s; for (let i = 0; i < items.length; i++) { u -= w[i]; if (u <= 0) return items[i]; } return items[items.length - 1]; };

export function money(v, dp) {
  if (!isFinite(v)) return '—';
  const s = v < 0 ? '−' : '', a = Math.abs(v);
  if (a >= 1e9) return s + '$' + (a / 1e9).toFixed(dp ?? 2) + 'b';
  if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(dp ?? 2) + 'm';
  if (a >= 1e4) return s + '$' + Math.round(a / 1e3) + 'k';
  if (a >= 1e3) return s + '$' + (a / 1e3).toFixed(1) + 'k';
  return s + '$' + Math.round(a);
}
export const moneyFull = v => (v < 0 ? '−$' : '$') + Math.round(Math.abs(v)).toLocaleString('en-AU');
export const pct = (v, dp = 1) => isFinite(v) ? (v * 100).toFixed(dp) + '%' : '—';
export const fmt = (v, dp = 0) => isFinite(v) ? Number(v).toLocaleString('en-AU', { maximumFractionDigits: dp, minimumFractionDigits: dp }) : '—';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MON = MONTHS.map(m => m.slice(0, 3));
// Simulation calendar: 12 months of 30 days. Day 0 = 1 January 2027.
export const START_YEAR = 2027;
export const yearOf = d => START_YEAR + Math.floor(d / 360);
export const monthOf = d => Math.floor(d / 30) % 12;
export const dayOfMonth = d => (d % 30) + 1;
export const dateStr = d => `${dayOfMonth(d)} ${MON[monthOf(d)]} ${yearOf(d)}`;
export const monthStr = d => `${MONTHS[monthOf(d)]} ${yearOf(d)}`;
export function seasonOf(d) { const m = monthOf(d); return m === 11 || m <= 1 ? 'Summer' : m <= 4 ? 'Autumn' : m <= 7 ? 'Winter' : 'Spring'; }

export const b64ToBytes = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const uid = (S) => (S.nextId = (S.nextId || 1) + 1);

// Small DOM, formatting and chart helpers shared by the interface.
import { esc, money } from '../core/util.js';
import { portraitSVG, CAST, MOOD_TONE } from '../story/portraits.js';
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function el(tag, attrs = {}, html = '') { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e[k] = v; else e.setAttribute(k, v); } if (html) e.innerHTML = html; return e; }
export const face = (id, mood = 'neutral', size = 56) => { const t = MOOD_TONE[mood];
  return `<span class="portrait${t ? ' pmood' : ''}"${t ? ` style="--pm:${t}" data-mood="${mood}"` : ''} title="${CAST[id]?.name || ''}${t ? ' (' + mood + ')' : ''}">${portraitSVG(id, mood, size)}</span>`; };
export const nameOf = id => CAST[id]?.name || 'Rhys';
export const roleOf = id => CAST[id]?.role || '';
export const say = (id, mood, t, size = 48) => `<div class="say">${face(id, mood, size)}<div class="bub"><b>${nameOf(id)}</b>${t}</div></div>`;
export const kv = rows => `<div class="kv">${rows.filter(Boolean).map(([k, v, g, cls]) => `<span${g ? ` data-g="${g}"` : ''}>${k}${g ? ' <a class="gq" data-g="' + g + '" title="Explain">?</a>' : ''}</span><b class="${cls || ''}">${v}</b>`).join('')}</div>`;
export const badge = (t, kind = '') => `<span class="badge ${kind}">${esc(t)}</span>`;
export const bar = (f, col) => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, f * 100)).toFixed(1)}%;${col ? 'background:' + col : ''}"></i></div>`;
export const whoFromName = n => { if (!n) return 'rhys'; const k = String(n).toLowerCase(); return CAST[k] ? k : 'rhys'; };

// Line chart: series [{label, col, pts:[[x,y]...], dash}], x labels from fx, y from fy
export function lineChart(series, { w = 400, h = 150, fx = v => v, fy = v => money(v), y0 = null, logx = false, xl = '', yl = '', marks = [] } = {}) {
  const all = series.flatMap(s => s.pts); if (!all.length) return '<p class="sub">No data yet.</p>';
  const X = p => logx ? Math.log10(p) : p;
  let xmin = Math.min(...all.map(p => X(p[0]))), xmax = Math.max(...all.map(p => X(p[0]))), ymin = y0 ?? Math.min(...all.map(p => p[1])), ymax = Math.max(...all.map(p => p[1]));
  if (ymax === ymin) ymax = ymin + 1; if (xmax === xmin) xmax = xmin + 1; const pad = (ymax - ymin) * .06; ymax += pad; if (y0 == null) ymin -= pad;
  const L = 52, R = 8, Tp = 8, B = 22, sx = v => L + (X(v) - xmin) / (xmax - xmin) * (w - L - R), sy = v => Tp + (1 - (v - ymin) / (ymax - ymin)) * (h - Tp - B);
  let g = ''; for (let k = 0; k <= 3; k++) { const v = ymin + (ymax - ymin) * k / 3; g += `<line x1="${L}" x2="${w - R}" y1="${sy(v)}" y2="${sy(v)}" stroke="#e3dccd"/><text x="${L - 4}" y="${sy(v) + 4}" text-anchor="end" font-size="10" fill="#6b7177">${fy(v)}</text>`; }
  const xt = logx ? [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].filter(v => X(v) >= xmin - 1e-9 && X(v) <= xmax + 1e-9) : [0, 1, 2, 3, 4].map(k => (xmin + (xmax - xmin) * k / 4));
  for (const v of xt) { const x = logx ? sx(v) : L + (v - xmin) / (xmax - xmin) * (w - L - R); g += `<text x="${x}" y="${h - 6}" text-anchor="middle" font-size="10" fill="#6b7177">${fx(v)}</text>`; }
  if (0 > ymin && 0 < ymax) g += `<line x1="${L}" x2="${w - R}" y1="${sy(0)}" y2="${sy(0)}" stroke="#9a9283"/>`;
  for (const m of marks) { const x = sx(m.x); g += `<line x1="${x}" x2="${x}" y1="${Tp}" y2="${h - B}" stroke="${m.col || '#b6452c'}" stroke-dasharray="3 3"/><text x="${x + 3}" y="${Tp + 10}" font-size="10" fill="${m.col || '#b6452c'}">${esc(m.t)}</text>`; }
  for (const s of series) g += `<polyline fill="none" stroke="${s.col}" stroke-width="2.2" ${s.dash ? 'stroke-dasharray="5 4"' : ''} points="${s.pts.map(p => sx(p[0]).toFixed(1) + ',' + sy(p[1]).toFixed(1)).join(' ')}"/>`;
  const leg = series.length > 1 ? `<div class="legendrow">${series.map(s => `<span><i style="background:${s.col}"></i>${esc(s.label)}${s.dash ? ' (dashed)' : ''}</span>`).join('')}</div>` : '';
  return `<div class="chart"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(series.map(s => s.label).join(', '))}">${g}</svg>${leg}</div>`;
}
// Horizontal stacked share bar with labels (not colour-only: labels and counts shown)
export function shareBar(parts) {
  const tot = parts.reduce((s, p) => s + p.v, 0) || 1;
  return `<div style="display:flex;height:16px;border-radius:6px;overflow:hidden;margin:4px 0">${parts.map(p => `<i title="${esc(p.label)}: ${p.v}" style="width:${p.v / tot * 100}%;background:${p.col}"></i>`).join('')}</div><div class="legendrow">${parts.map(p => `<span><i style="background:${p.col}"></i>${esc(p.label)} ${Math.round(p.v / tot * 100)}%</span>`).join('')}</div>`;
}
export function damageIcon(dr) { // pictogram so damage isn't conveyed by colour alone
  const c = dr > 0.6 ? '#b6452c' : dr > 0.2 ? '#d98a2b' : '#3f7d57';
  return `<svg class="dmgicon" viewBox="0 0 42 42"><path d="M6 20 L21 8 L36 20 V36 H6Z" fill="none" stroke="${c}" stroke-width="3"/>${dr > 0.6 ? '<path d="M10 14 L32 36 M32 14 L10 36" stroke="#b6452c" stroke-width="3"/>' : dr > 0.2 ? '<path d="M14 22 L20 28 L17 33 M27 20 L24 27" stroke="#d98a2b" stroke-width="2.5" fill="none"/>' : '<path d="M14 26 L19 31 L29 20" stroke="#3f7d57" stroke-width="3" fill="none"/>'}</svg>`;
}

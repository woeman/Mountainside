// Mountainside: Jindabyne (V2 of High Stakes: Jindabyne) — application shell: loading, menus, game loop, events, campaign,
// Rhys, saving, settings and audio. Simulation lives in src/sim; rendering in src/render.
import './ui/style.css';
import './ui/theme_v2.css';
import './ui/theme_oz.css';
import * as T from './geo/terrain.js';
import { money, pct, fmt, dateStr, monthStr, monthOf, yearOf, seasonOf, esc, clamp, MONTHS } from './core/util.js';
import { SITES, TYPES, INSURERS } from './sim/catalog.js';
import { makeGeo, genLibrary, PERIL_NAME, FDR } from './sim/hazard.js';
import { runMC } from './sim/cat.js';
import { geoInput, makeCtx } from './sim/context.js';
import * as GM from './sim/game.js';
import { ENSO } from './sim/hazard.js';
import { World, worldPos } from './render/world.js';
import * as THREE from 'three';
import { ozNav, OZ_NAV_CSS } from './render/oz-nav.js';
import { CAST, portraitSVG } from './story/portraits.js';
import { CHAPTERS, has, chapter, fill, gapStep, setGapTarget, fireDay } from './story/campaign.js';
import { scan, why } from './guide/rhys.js';
import { GLOSSARY } from './guide/glossary.js';
import { OVERLAYS, computeOverlay, legendHTML } from './ui/overlays.js';
import * as P from './ui/panels.js';
import { score } from './sim/score.js';
import { goalModal, reportCard, tour, glossaryModal, installHelp, gradeChip } from './ui/help.js';
import { $, $$, el, face, say, kv, nameOf, roleOf, whoFromName } from './ui/kit.js';
import * as SC from './ui/scenes.js';
import { ACTS, actOf, actStatus, metrics, pathStatus, LANDMARKS, PATHS, DYNASTY, landmarkStep } from './sim/paths.js';
import { publish } from './story/chronicle.js';
import { ART, PORTRAITS } from './assets.js';
import { AUDIO } from './audio.js';
import { renderPreviews } from './render/preview.js';
import { estatePlan } from './geo/estate.js';
import { wantsLink, createBridge } from './linked/bridge.js';
import { rescue as linkRescue } from './linked/adapter.js';
import { overdraftRate as D_overdraftRate } from './sim/develop.js';
import { initPolish } from './ui/polish.js';

const LIB_SEED = 20270101, VERSION = '2.0.0', SAVE_NS = 'msv2-save-', V1_NS = 'hsj-save-';
const SPEEDS = [0, 1.5, 6, 24]; // game days per real second
// Opened inside the OzBot hub (the map of Australia) with ?linked=1: the hub hands us the company and the monthly economy.
const LINKED = wantsLink(); let LINK = null;
const ICON = { sites: 'M12 2C8 2 5 5 5 9c0 5 7 13 7 13s7-8 7-13c0-4-3-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z', maps: 'M9 3 3 5v16l6-2 6 2 6-2V3l-6 2-6-2zm0 2.2 6 2v11.6l-6-2V5.2z', heli: 'M3 6h18v2h-8v2.1c3 .5 5 2.6 5 4.9v1h2v2H4v-2h2v-1c0-2.3 2-4.4 5-4.9V8H3V6z', fin: 'M4 19h16v2H4v-2zm1-2V9h3v8H5zm5 0V5h3v12h-3zm5 0v-6h3v6h-3z', ins: 'M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3zm-1 14-4-4 1.4-1.4L11 13.2l5.6-5.6L18 9l-7 7z', claims: 'M6 2h9l5 5v15H6V2zm8 1.5V8h4.5L14 3.5zM8 12h10v2H8v-2zm0 4h10v2H8v-2z', mutual: 'M12 3 2 9h20L12 3zM4 11h3v7H4v-7zm6.5 0h3v7h-3v-7zM17 11h3v7h-3v-7zM2 20h20v2H2v-2z', region: 'M3 21V10l5-4 5 4v11H3zm11 0V8l4-3 3 2.5V21h-7zM6 14h4v2H6v-2z', rep: 'M4 4h16v16H4V4zm3 10v3h2v-3H7zm4-4v7h2v-7h-2zm4-3v10h2V7h-2z', menu: 'M3 6h18v2H3V6zm0 5h18v2H3v-2zm0 5h18v2H3v-2z', hq: 'M4 21V7l8-4 8 4v14h-6v-5h-4v5H4zm4-11v2h2v-2H8zm6 0v2h2v-2h-2z', news: 'M4 4h13v15a1 1 0 0 0 1 1H6a2 2 0 0 1-2-2V4zm3 3v4h7V7H7zm0 6v1.5h7V13H7zm0 3v1.5h7V16H7zm11-8h2v11a1 1 0 0 1-2 0V8z', cam: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm0 3 3 6H9l3-6zM2 11h2v2H2v-2zm18 0h2v2h-2v-2z' };
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;

// --------------------------------------------------------------- settings ----
const DEF_SET = { quality: 'high', reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, text: 'normal', camSpeed: 1, sound: 1, volume: 0.7, music: 0.5, ambience: 0.6, effects: 0.7, guide: 'hand', cockpit: 0, autosave: 1, autoPause: 1, jargon: 1 };
let SET = { ...DEF_SET }; try { Object.assign(SET, JSON.parse(localStorage.getItem('msv2-settings') || localStorage.getItem('hsj-settings') || '{}')); } catch (e) { }
const saveSet = () => { try { localStorage.setItem('msv2-settings', JSON.stringify(SET)); } catch (e) { } };
document.documentElement.dataset.text = SET.text; const applyBody = () => { document.body.classList.toggle('reduced', !!SET.reduced); document.body.classList.toggle('nojg', !SET.jargon); };

// ------------------------------------------------------------------ the app ----
const A = window.HSJ = { S: null, ctx: null, world: null, speed: 0, ui: null, cache: {}, ready: false, lib: null };
A.modAt = performance.now(); /* the program and its data are downloaded, parsed and unpacked (for tests/e2e/polish_perf.cjs) */
Object.defineProperty(A, 'SET', { get: () => SET });
A.goal = () => goalModal(A); A.reportCard = f => reportCard(A, f); A.tour = () => tour(A); A.glossary = () => glossaryModal(A);
const newUI = () => ({ selSite: null, panel: null, tab: null, overlay: null, flags: {}, uw: null, planCover: null, tpl: {}, plan: null });
A.ui = newUI();
// screenshot helper (tests/e2e/ground_shots.cjs): own both Mountainside stages and put display-only houses on the
// first n lots, the last few still under construction. Not used by the game; it changes the save it runs on.
A.debugOwnMountainside = (n = 40) => { const S = A.S; if (!S) return; for (const id of ['harrys-hill', 'mountainside-2']) S.sites[id].owned = 1;
  estatePlan().lots.slice(0, n).forEach((l, k) => { if (S.props.some(p => Math.abs(p.gx - l.gx) < 0.3 && Math.abs(p.gy - l.gy) < 0.3)) return;
    S.props.push({ id: S.nextId++, owner: 'player', type: k % 9 === 4 ? 'townhouse' : 'house', kind: 'home', gx: l.gx, gy: l.gy, rot: l.rot, devSlope: T.slope[T.idx(l.gx, l.gy)], std: 'std', mit: {}, status: k >= n - 5 ? 'construction' : 'done', progress: 0.3 + 0.12 * (k % 5), dmg: 0, debug: true }); });
  A.world.syncProps(S); };

function skeleton() {
  document.body.innerHTML = `<div id="app"><div id="view"></div><div class="labels" id="labels"></div>
  <div id="top" hidden></div><div id="tools" hidden></div><aside id="panel" aria-live="polite"></aside><div id="toasts" aria-live="polite"></div><div id="legend"></div><div id="tip"></div><div id="ovmenu"></div>
  <div id="objt" hidden aria-live="polite"></div><div id="cat" role="alert"></div><div id="rhys" hidden></div><div id="dlg" role="dialog" aria-live="polite"></div><div id="modal" role="dialog" aria-modal="true"></div><div id="menu" class="off"></div>
  <div id="loading" style="background:linear-gradient(90deg,rgba(12,16,15,.9),rgba(12,16,15,.35)),url('${ART.dawn.src}') ${ART.dawn.focus}/cover,#0f1413"><div class="lt">Mountainside<small>Jindabyne</small></div><div id="ldmsg">Loading the real terrain of Jindabyne…</div><div class="bar"><i id="ldbar" style="width:3%"></i></div><small style="opacity:.6">Elevation: Copernicus GLO-30 · Land cover: ESA WorldCover · Map data: © OpenStreetMap contributors via Overture Maps</small></div></div>`;
}
let LD0 = 0; /* where the bar starts: the web build's page has already filled the first 72% while the files came down */
const loadMsg = (t, f) => { $('#ldmsg').textContent = t; if (f != null) $('#ldbar').style.width = Math.round((LD0 + (1 - LD0) * f) * 100) + '%'; };

// ------------------------------------------------------------- worker / MC ----
let worker = null, mcId = 0; const mcWait = new Map();
function initLibrary() {
  return new Promise((res) => {
    const fallback = () => { loadMsg('Building the catastrophe event library (this browser has no worker support, so it runs here)…', .3);
      setTimeout(() => { const G = makeGeo(geoInput()); const lib = genLibrary(G, LIB_SEED, p => { }); A.localLib = lib; res(lib); }, 30); };
    try {
      const src = typeof __WORKER_SRC__ !== 'undefined' ? __WORKER_SRC__ : null; if (!src) return fallback();
      worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      worker.onerror = e => { console.warn('worker failed', e); worker = null; fallback(); };
      worker.onmessage = e => { const m = e.data;
        if (m.type === 'progress') loadMsg('Simulating 400 bushfires, 80 storms, 160 hailstorms and 50 windstorms across the real terrain…', 0.15 + m.p * 0.65);
        else if (m.type === 'lib') res(m.lib);
        else if (m.type === 'mc') { const w = mcWait.get(m.id); mcWait.delete(m.id); w && w.ok(m.res); }
        else if (m.type === 'error') { const w = mcWait.get(m.id); if (w) { mcWait.delete(m.id); w.no(m.msg); } else { console.error(m.msg); fallback(); } } };
      worker.postMessage({ type: 'init', geo: geoInput(), seed: LIB_SEED });
    } catch (e) { console.warn(e); fallback(); }
  });
}
A.mc = req => new Promise((ok, no) => {
  if (worker) { const id = ++mcId; mcWait.set(id, { ok, no }); worker.postMessage({ type: 'mc', id, ...req }); }
  else setTimeout(() => { try { ok(runMC(A.localLib || A.ctx.lib, { ...req, Y: Math.min(req.Y, 6000) })); } catch (e) { no(String(e)); } }, 20);
});

// ------------------------------------------------------------------ audio ----
const AU = {};
function audioInit() { AUDIO.init(SET); if (AUDIO.c?.state === 'suspended') AUDIO.c.resume(); }
A.sound = kind => { if (!SET.sound) return; AUDIO.sfx(kind); }; A.audio = AUDIO;

// ------------------------------------------------------------------ toasts ----
A.toast = (t, kind = 'info', who = null) => { const d = el('div', { class: 'toast ' + kind }, `${who ? face(whoFromName(who), kind === 'alarm' ? 'alarmed' : kind === 'good' ? 'enthusiastic' : 'neutral', 30) : ''}<span>${t}</span>`); $('#toasts').prepend(d); while ($('#toasts').children.length > 5) $('#toasts').lastChild.remove(); setTimeout(() => d.remove(), kind === 'alarm' ? 9000 : 6000); };

// ------------------------------------------------------------------ panels ----
const PANELS = { site: () => P.sitePanel(A, A.ui.selSite), plan: () => P.planPanel(A, A.ui.selSite), finance: () => P.financePanel(A), insurance: () => P.insurancePanel(A), claims: () => P.claimsPanel(A), mutual: () => P.mutualPanel(A), region: () => P.regionPanel(A), reports: () => P.reportsPanel(A), sites: () => P.sitesPanel(A) };
let cur = null;
A.render = () => {
  const ui = A.ui, root = $('#panel'); if (!ui.panel) { root.classList.remove('open'); cur = null; A.world?.setSiteHighlight(null); return; }
  const sc = $('.pb', root)?.scrollTop || 0; const p = cur = PANELS[ui.panel]?.(); if (!p) { ui.panel = null; return A.render(); }
  root.innerHTML = `<div class="ph"><div><h2>${esc(p.title)}</h2><div class="sub">${p.sub || ''}</div></div><button class="x" data-close aria-label="Close panel">×</button></div>${p.tabs ? `<div class="tabs" role="tablist">${p.tabs.map(([k, l]) => `<button role="tab" class="${k === p.tab ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>` : ''}<div class="pb">${p.body}</div>${p.foot ? `<div class="ph" style="border-top:1px solid var(--line);border-bottom:0;display:block">${p.foot}</div>` : ''}`;
  root.classList.add('open'); $('.pb', root).scrollTop = sc;
  $('[data-close]', root).onclick = () => A.closePanel();
  $$('[data-tab]', root).forEach(b => b.onclick = () => p.setTab(b.dataset.tab));
  $$('[data-act]', root).forEach(b => b.onclick = e => { e.preventDefault(); A.sound('click'); p.acts?.[b.dataset.act]?.(b.dataset.v, e); refreshHUD(); campaignTick(); /* a step that this press completes ticks straight away */ });
  $$('[data-in]', root).forEach(i => { const f = p.inputs?.[i.dataset.in]; if (!f) return; const ev = i.type === 'range' ? 'change' : 'change'; i.addEventListener(ev, e => f(i.value, e)); if (i.type === 'range') i.addEventListener('input', () => { const lab = i.nextElementSibling; }); });
  p.mount?.(root); if (ui.selSite && (ui.panel === 'site' || ui.panel === 'plan')) A.world.setSiteHighlight(ui.selSite); else A.world.setSiteHighlight(null);
  $$('#tools button').forEach(b => b.classList.toggle('on', b.dataset.p === ui.panel));
};
A.openPanel = (name, tab) => { const ui = A.ui; if (tab) { if (name === 'mutual') ui.mutTab = tab; if (name === 'finance') ui.finTab = tab; if (name === 'insurance') ui.insTab = tab; } ui.panel = name; A.render(); campaignTick(); };
A.closePanel = () => { A.ui.panel = null; A.render(); };
A.openSite = (id, panel = 'site') => { const s = GM.siteById(A.S, id); if (!s) return; A.ui.selSite = id; if (panel === 'site') A.world.flyTo(s.x, s.y, 2200, 0.85); A.ui.panel = panel; A.render(); campaignTick(); };
A.refreshPins = () => { const S = A.S; for (const s of [...SITES, ...S.custom]) { const lk = S.mode === 'campaign' && s.ch > S.unlocked.ch; if (lk) { A.world.removeSiteMark(s.id); continue; } const st = S.projects.some(p => p.siteId === s.id && p.stage !== 'done') ? 'building' : S.sites[s.id]?.owned ? 'owned' : ''; A.world.addSiteMark(s, st + (s.id.startsWith('custom') ? ' custom' : '')); } };
A.autoInsure = list => { const n = P.autoInsure(A, list); A.render(); return n; };

// ---------------------------------------------------------------- overlays ----
A.setOverlay = key => { const ui = A.ui; ui.overlay = key || null; $('#ovmenu').classList.remove('on');
  if (!key) { A.world.setOverlay(null); $('#legend').classList.remove('on'); ui.ovVals = null; campaignTick(); return; }
  const r = computeOverlay(key, A.S, A.ctx); ui.ovVals = r.vals; A.world.setOverlay(r.rgba); $('#legend').innerHTML = legendHTML(key) + `<div style="margin-top:4px"><a href="#" id="ovoff">Hide map</a> · <span class="sub">Modelled for the game, not a real hazard assessment.</span></div>`; $('#legend').classList.add('on'); $('#app').style.setProperty('--legH', $('#legend').offsetHeight + 'px'); $('#ovoff').onclick = e => { e.preventDefault(); A.setOverlay(null); }; campaignTick(); };
function overlayMenu() {
  const S = A.S, m = $('#ovmenu'); if (m.classList.contains('on') && m.dataset.k === 'ov') { m.classList.remove('on'); return; } m.dataset.k = 'ov';
  const groups = {}; for (const [k, o] of Object.entries(OVERLAYS)) { const ok = o.g === 'Insurance' ? (k === 'fire' ? has(S, 'overlays') : has(S, 'insuranceMaps')) : o.g === 'Development' ? has(S, 'plan') : true; (groups[o.g] = groups[o.g] || []).push([k, o, ok]); }
  m.innerHTML = Object.entries(groups).map(([g, l]) => `<div class="grp"><b>${g}</b><div class="chips">${l.map(([k, o, ok]) => `<button class="chip ${A.ui.overlay === k ? 'on' : ''}" data-ov="${k}" ${ok ? '' : 'disabled title="Unlocks later"'}>${o.name.replace(/ \(.*\)/, '')}</button>`).join('')}</div></div>`).join('') + `<button class="chip" data-ov="">No map</button>`;
  $$('[data-ov]', m).forEach(b => b.onclick = () => { A.sound('click'); A.setOverlay(b.dataset.ov); }); m.classList.add('on');
}

// ------------------------------------------------------------ camera views ----
const LIGHT = { plan: [0.46, 'Planning daylight', 'Fixed midday light, easiest for reading the terrain.'], live: [null, 'Living light', 'The sun moves from morning to evening as you play.'], dawn: [0.05, 'Dawn', 'Low warm light from the east.'], dusk: [0.955, 'Dusk', 'Long shadows and the first lit windows.'], night: [1.07, 'Night', 'Lit windows and street lights only.'] };
A.camPreset = k => { const W = A.world, S = A.S, sel = A.ui.selSite && GM.siteById(S, A.ui.selSite);
  if (k === 'overview') W.flyTo(262, 400, 16000, 0.75, 0.4, 2.4); if (k === 'town') W.flyTo(281, 430, 4200, 0.95, 0.6, 2.2);
  if (k === 'site') { const t = sel || (S.projects[S.projects.length - 1] && GM.siteById(S, S.projects[S.projects.length - 1].siteId)); if (t) W.flyTo(t.x, t.y, 1500, 0.9, null, 2); else A.toast('Select a site first.', 'info'); }
  if (k === 'close') { const c = W.controls.target; W.flyTo(T.wx2gx ? T.wx2gx(c.x) : 262, T.wz2gy ? T.wz2gy(c.z) : 400, 420, 1.18, null, 1.6); } };
A.setLight = k => { const W = A.world, l = LIGHT[k]; if (!l) return; W.todAuto = l[0] == null; if (l[0] != null) W.tod = l[0]; SET.light = k; saveSet(); };
function camMenu() { const m = $('#ovmenu'); if (m.classList.contains('on') && m.dataset.k === 'cam') { m.classList.remove('on'); return; } m.dataset.k = 'cam';
  m.innerHTML = `<div class="grp"><b>Camera</b><div class="chips">${[['overview', 'Whole lake'], ['town', 'Jindabyne town'], ['site', 'Selected site'], ['close', 'Close-up here']].map(([k, l]) => `<button class="chip" data-cam="${k}">${l}</button>`).join('')}</div><small class="sub">Any drag or scroll cancels a camera move.</small></div>
  <div class="grp"><b>Light</b><div class="chips">${Object.entries(LIGHT).map(([k, l]) => `<button class="chip ${(SET.light || 'live') === k ? 'on' : ''}" data-li="${k}" title="${l[2]}">${l[1]}</button>`).join('')}</div></div>`;
  $$('[data-cam]', m).forEach(b => b.onclick = () => { A.sound('click'); A.camPreset(b.dataset.cam); m.classList.remove('on'); });
  $$('[data-li]', m).forEach(b => b.onclick = () => { A.sound('click'); A.setLight(b.dataset.li); camMenu(); camMenu(); }); m.classList.add('on'); }

// --------------------------------------------------------------- helicopter ----
A.flyHeli = (kind, arg) => {
  const W = A.world, up = (gx, gy, h) => { const p = worldPos(gx, gy); p.y = Math.max(p.y, T.LAKE - 900) + h; return p; };
  let pts = [];
  if (kind === 'lake') pts = [[262, 430], [311, 374], [356, 334], [320, 260], [310, 160], [305, 100], [240, 130], [195, 168], [215, 260], [245, 340], [262, 409]].map(([x, y]) => up(x, y, 420));
  else if (kind === 'site') { const s = arg; for (let k = 0; k <= 16; k++) { const a = k / 16 * 6.283; pts.push(up(s.x + Math.cos(a) * 22, s.y + Math.sin(a) * 22, 260)); } }
  else if (kind === 'fire') { const f = A.ctx.lib.fires[arg?.libIdx ?? A.S.events.find(e => e.id === arg?.id)?.lib ?? 0]; if (!f) return; const cw = A.ctx.G.CW; let sx = 0, sy = 0, n = 0; for (const c of f.cells) { sx += (c % cw) * 3; sy += ((c / cw) | 0) * 3; n++; } const cx = sx / n, cy = sy / n, ig = [(f.ig % cw) * 3, ((f.ig / cw) | 0) * 3];
    const R = Math.min(90, Math.sqrt(f.areaHa * 1e4) / 30 * 0.7 + 15); pts = [up(ig[0], ig[1], 400)]; for (let k = 0; k <= 10; k++) { const a = k / 10 * 6.283; pts.push(up(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 380)); } }
  if (pts.length < 2) return; A.closePanel(); W.heliFollow = true; W.cockpit = !!SET.cockpit; A.toast(kind === 'fire' ? "Chris: hold on, I'll take us over the burnt ground." : "Chris: hang on to something.", 'info', 'chris'); A.sound('click');
  const was = A.speed; setSpeed(0); A.inHeli = true;
  W.path(pts, kind === 'lake' ? 55 : 30, () => { A.inHeli = false; A.ui.flags.heliFlown = 1; campaignTick(); setSpeed(was); });
};

// -------------------------------------------------------------- dialogue ----
A.dialogue = (lines, done) => {
  if (!lines?.length) return done?.(); const d = $('#dlg'); let i = 0; const was = A.speed; setSpeed(0); A.inDlg = true;
  const show = () => { if (i >= lines.length) { d.classList.remove('on'); d.innerHTML = ''; A.inDlg = false; setSpeed(was && A.S?.mode !== 'campaign' ? was : 0); done?.(); return; }
    const [who, mood, txt] = lines[i]; d.innerHTML = `<div class="dline">${face(who, mood, 92)}<div style="flex:1"><div class="who">${nameOf(who)} <i>· ${roleOf(who)}</i></div><div class="txt">${fill(txt, A.S, A.ui)}</div><div class="acts"><button class="btn" id="dnext">${i < lines.length - 1 ? 'Next' : 'Continue'}</button>${lines.length > 1 ? '<button class="btn sec" id="dskip">Skip</button>' : ''}</div></div></div>`;
    d.classList.add('on'); $('#dnext').onclick = () => { i++; show(); }; const sk = $('#dskip'); if (sk) sk.onclick = () => { i = lines.length; show(); }; $('#dnext').focus(); };
  show();
};

// ------------------------------------------------------------------- modal ----
A.modal = (title, html, mount) => { const m = $('#modal'); m.innerHTML = `<div class="mbox"><div class="ph"><h2>${title}</h2><button class="x" data-mclose aria-label="Close">×</button></div><div class="pb">${html}</div></div>`; m.classList.add('on'); $('[data-mclose]', m).onclick = () => A.closeModal(); mount?.(m); };
A.closeModal = () => { $('#modal').classList.remove('on'); $('#modal').innerHTML = ''; };
A.explain = key => { const g = GLOSSARY[key]; if (!g) return; const S = A.S;
  A.modal(g.title, `${say('rhys', 'neutral', g.rhys, 56)}<details class="layers" open><summary>${nameOf(g.who)} explains properly</summary><div class="lv">${g.pro}</div></details><details class="layers"><summary>The technical detail</summary><div class="lv">${typeof g.tech === 'function' ? g.tech(S) : g.tech}</div></details><p class="sub">Every explanation has three layers: plain English from Rhys, the expert's version, and the technical detail with live numbers.</p>`); };

// ----------------------------------------------------------------- the HUD ----
function buildChrome() {
  const tools = [['hq', 'HQ', 'tHQ', 'inspect'], ['sites', 'Sites', 'tSites', 'inspect'], ['maps', 'Maps', 'tMaps', 'overlays'], ['heli', 'Helicopter', 'tHeli', 'heli'], ['finance', 'Finance', 'tFin', 'plan'], ['insurance', 'Insurance', 'tIns', 'insurance'], ['claims', 'Claims', 'tClaims', 'claims'], ['mutual', 'Mutual', 'tMutual', 'mutual'], ['region', 'Region', 'tRegion', 'roxanne'], ['news', 'Chronicle', 'tNews', 'inspect'], ['reports', 'Reports', 'tRep', 'inspect'], ['cam', 'View', 'tCam', 'inspect'], ['menu', 'Menu', 'tMenu', 'inspect']];
  $('#tools').innerHTML = tools.map(([k, l, id, f]) => `<button id="${id}" class="${k === 'hq' ? 'hq' : ''}" data-p="${k}" data-f="${f}" title="${{ hq: 'Headquarters: portfolio, funding, risk, board', news: 'The Alpine Chronicle', cam: 'Camera views' }[k] || l}">${svg(ICON[k === 'finance' ? 'fin' : k === 'insurance' ? 'ins' : k === 'reports' ? 'rep' : k])}<span>${l}</span></button>`).join('');
  $$('#tools button').forEach(b => b.onclick = () => { audioInit(); A.sound('click'); const k = b.dataset.p;
    if (k === 'maps') return overlayMenu(); if (k === 'heli') return heliMenu(); if (k === 'menu') return pauseMenu();
    if (k === 'hq') { A.ui.flags.hqSeen = 1; return SC.hq(A); } if (k === 'news') { A.sound('paper'); return SC.chronicle(A); } if (k === 'cam') return camMenu();
    if (A.ui.panel === k) A.closePanel(); else A.openPanel(k); });
}
function heliMenu() { A.modal('Fly with Chris', `${say('chris', 'enthusiastic', "Where to? The lake circuit takes about a minute. Press Escape to jump out early.")}<div class="row"><button class="btn" data-h="lake">Lake circuit</button>${A.ui.selSite ? `<button class="btn sec" data-h="site">Circle ${esc(GM.siteById(A.S, A.ui.selSite).name)}</button>` : ''}${A.S.log.find(e => e.p === 'fire') ? '<button class="btn sec" data-h="fire">Over the last fire</button>' : ''}</div><label class="tg"><input type="checkbox" id="ck" ${SET.cockpit ? 'checked' : ''}><span>Cockpit view<small>Sit up front instead of following the helicopter.</small></span></label>`, m => {
  $('#ck', m).onchange = e => { SET.cockpit = e.target.checked ? 1 : 0; saveSet(); }; $$('[data-h]', m).forEach(b => b.onclick = () => { A.closeModal(); const k = b.dataset.h; if (k === 'lake') A.flyHeli('lake'); else if (k === 'site') A.flyHeli('site', GM.siteById(A.S, A.ui.selSite)); else { const e = A.S.log.find(e => e.p === 'fire'); A.flyHeli('fire', { id: e.id }); } }); }); }
let hudT = 0;
function refreshHUD() {
  const S = A.S; if (!S) return; const st = S.stats, E = S.econ, d = S.acc.dev.cash;
  const warn = S.events.filter(e => e.state === 'warned'), sc = score(S);
  const sea = seasonOf(S.day), seaC = { Summer: '#d9a65a', Autumn: '#ae4d35', Winter: '#d7e2e8', Spring: '#8fb07f' }[sea] || '#bd9959';
  $('#top').innerHTML = `<div class="tb"><div class="brand">Mountainside<small>Jindabyne</small></div></div>
  <div class="tb time"><div class="date">${dateStr(S.day)}<small class="season"><i style="background:${seaC}"></i>${ENSO[S.enso].name} outlook</small></div>${['Pause', '▶', '▶▶', '▶▶▶'].map((l, i) => `<button id="speed${i}" class="${A.speed === i ? 'on' : ''}" data-sp="${i}" aria-label="${i ? 'Speed ' + i : 'Pause'}" title="${i ? 'Speed ' + i + ' (key ' + i + ')' : 'Pause (Enter)'}">${l}</button>`).join('')}<button data-act="nm" title="Run to the start of next month">Next month</button></div>
  <div class="tb stats"><button class="stat score" id="hudScore" data-g="score" aria-label="Jindabyne Score ${sc.total} out of 100, grade ${sc.grade[1]}. Click for what it means"><small>Score</small><b>${sc.total} ${gradeChip(sc)}</b></button><div class="stat ${d < 0 ? 'bad' : ''}" data-g="cash"><small>Cash</small><b>${money(d)}</b></div><div class="stat" data-g="netWorth"><small>Net worth</small><b>${money(st.netWorth || d)}</b></div><div class="stat hide-sm" data-g="debt"><small>Debt</small><b>${money(st.debt || 0)}</b></div>
  ${has(S, 'tourism') ? `<div class="stat hide-sm" data-g="tourists"><small>Tourists</small><b>${fmt(E.tourists)}</b></div>` : ''}${has(S, 'roxanne') ? `<div class="stat hide-sm" data-g="rent"><small>Weekly rent</small><b>${money(E.rentWk)}</b></div>` : ''}
  ${has(S, 'market') ? `<div class="stat hide-sm ${st.protectionGap > .15 ? 'bad' : ''}" data-g="gap"><small>Uninsured homes</small><b>${pct(st.protectionGap || 0, 0)}</b></div>` : ''}${S.mutual ? `<div class="stat ${GM.capOf(S) < 0 ? 'bad' : ''}" data-g="mutualCap"><small>Mutual capital</small><b>${money(GM.capOf(S))}</b></div>` : ''}</div>
  ${warn.length ? `<div class="tb" style="background:#7a1f10;color:#fff"><b>⚠ ${warn.map(e => e.p === 'fire' ? FDR[e.c] + ' fire danger' : e.p === 'rain' ? 'Heavy rain warning' : e.p === 'hail' ? 'Storm warning' : 'Wind warning').join(' · ')}</b></div>` : ''}
  ${A.polish ? A.polish.chipHTML(S) : ''}<div class="spacer"></div><div class="tb hide-sm"><label class="sub" for="gsel" data-g="guidance">Guidance</label><select id="gsel" aria-label="Guidance mode"><option value="hand">Hold my hand</option><option value="nudge">Give me a nudge</option><option value="mate">I've got this, mate</option></select></div>`;
  $('#gsel').value = S.guide; $('#gsel').onchange = e => { S.guide = e.target.value; SET.guide = S.guide; saveSet(); A.toast({ hand: "Rhys: right, I'll walk you through everything.", nudge: "Rhys: I'll point you in the right direction when you need it.", mate: "Rhys: no worries. I'll only pipe up if something's on fire." }[S.guide], 'info', 'rhys'); renderRhys(true); };
  $$('[data-sp]').forEach(b => b.onclick = () => { audioInit(); setSpeed(+b.dataset.sp); });
  $('[data-act="nm"]').onclick = () => runTo(30 - (S.day % 30)); $('#hudScore').onclick = e => { e.stopPropagation(); A.goal(); };
  $$('#tools button').forEach(b => { const f = b.dataset.f; b.hidden = !has(S, f) && !(f === 'plan' && S.projects.length); });
  A.polish?.refreshGoal();
}
function setSpeed(i) { A.speed = i; A.world && (A.world.timeScale = Math.max(1, SPEEDS[i] / 2)); $$('[data-sp]').forEach(b => b.classList.toggle('on', +b.dataset.sp === i)); }

// ------------------------------------------------------------------- Rhys ----
let lastRhys = '', rhysIdx = 0;
function renderRhys(force) {
  const S = A.S, ui = A.ui, R = $('#rhys'); if (!S) return; const mode = S.guide;
  let recs = scan(S, ui, A); if (mode === 'mate') recs = recs.filter(r => r.pri >= 8 && !r.campaign); A.recs = recs;
  const ch = S.mode === 'campaign' ? chapter(S) : null, st = ch?.steps[S.campaign.step];
  const top = recs.filter(r => !r.campaign)[0], obj = recs.find(r => r.campaign);
  const show = obj && mode !== 'mate' ? (top && top.pri > 9 ? top : obj) : top;
  const key = JSON.stringify([show?.id, show?.t, mode, ch?.n, S.campaign.step, ui.rhysMin, ui.rhysSay, recs.length]); if (!force && key === lastRhys) return; lastRhys = key;
  let h = '';
  renderTracker(ch, st);
  const said = ui.rhysSay; const card = said || show;
  if (card) { const who = card.who || 'rhys', txt = said ? said.t : (mode === 'nudge' && card.campaign ? card.obj + '. ' + (card.t.split('. ')[0] + '.') : card.t);
    h += `<div class="rcard">${face(who, card.mood || 'neutral', 56)}<div class="rtext"><div class="nm">${nameOf(who)}${recs.length > 1 && !said ? ` <span class="badge">${recs.length} ideas</span>` : ''}</div><p>${txt}</p><div class="rbtns">${!said && card.act ? `<button class="pri" id="rAct">${esc(card.act.label)}</button>` : ''}${!said && card.auto ? '<button class="pri" id="rAuto">Do it for me</button>' : ''}${said ? '<button id="rOk">OK</button>' : ''}</div>
    <div class="rbtns" style="margin-top:4px">${[['what', 'What should I do?'], ['where', 'Show me where'], ['explain', 'Explain this']].filter(([k]) => !(k === 'where' && !said && card.act?.label === 'Show me where')).map(([k, l]) => `<button data-r="${k}">${l}</button>`).join('')}<button class="tog" id="rMore" aria-expanded="${!!ui.rhysMore}">${ui.rhysMore ? 'Fewer' : 'More…'}</button></div>
    <div class="rbtns more" style="margin-top:4px">${[['goal', "What's the point?"], ['why', 'Why is this happening?'], ['mean', 'Jargon buster'], ['rec', 'Recommend'], ['cmp', 'Compare sites'], ['fix', 'Help me fix this'], ['nums', 'Show me the numbers'], ['do', 'Do this for me'], ['alone', 'Leave me alone']].map(([k, l]) => `<button data-r="${k}">${l}</button>`).join('')}</div></div></div>`; }
  else h += `<div class="rcard">${face('rhys', 'neutral', 40)}<div class="rtext"><div class="nm">Rhys</div><p>All quiet. Ask me anything.</p><div class="rbtns">${['goal', 'what', 'explain', 'mean', 'cmp', 'nums'].map(k => `<button data-r="${k}">${{ goal: "What's the point?", what: 'What should I do?', explain: 'Explain this', mean: 'What does this mean?', cmp: 'Compare', nums: 'Show me the numbers' }[k]}</button>`).join('')}</div></div></div>`;
  R.innerHTML = h; R.classList.toggle('min', !!ui.rhysMin); R.classList.toggle('open', !!ui.rhysMore); R.hidden = !$('#menu').classList.contains('off');
  const mo = $('#rMore', R); if (mo) mo.onclick = () => { ui.rhysMore = !ui.rhysMore; renderRhys(true); };
  const on = (id, f) => { const b = $(id, R); if (b) b.onclick = () => { audioInit(); A.sound('click'); f(); }; };
 on('#rAct', () => { card.act.fn(); refreshHUD(); }); on('#rAuto', () => { card.auto(); refreshHUD(); renderRhys(true); }); on('#rOk', () => { ui.rhysSay = null; renderRhys(true); });
  $$('.portrait', R).forEach(p => p.onclick = () => { ui.rhysMin = !ui.rhysMin; renderRhys(true); });
  $$('[data-r]', R).forEach(b => b.onclick = () => { audioInit(); rhysButton(b.dataset.r, show, recs); });
  // hand mode: highlight the current campaign target
  $$('.hlx-auto').forEach(e => e.classList.remove('hlx', 'hlx-auto'));
  if (mode === 'hand' && st?.where?.el) { const e = $(st.where.el); if (e) e.classList.add('hlx', 'hlx-auto'); }
  if (mode === 'hand' && st?.where?.site && !A.ui.panel) A.world.siteMarks.get(st.where.site)?.d.classList.add('hl');
}
// ------------------------------------------------------------ objective tracker ----
let lastTrack = '';
function renderTracker(ch, st, force) {
  const S = A.S, O = $('#objt'); if (!S || !O) return; const min = !!A.ui.objMin;
  let h = SC.trackerHTML(S, ch, st, min);
  if (S.mode === 'campaign' && st?.manual && !S.campaign.wrap) h = h.replace('</b></div></div>', `</b><button class="btn sm go" id="objNext" style="margin-top:6px">Next</button></div></div>`);
  h = `<button class="omin" id="objMin" aria-label="${min ? 'Expand objectives' : 'Collapse objectives'}">${min ? '+' : '–'}</button>` + h;
  if (!force && h === lastTrack) return; lastTrack = h; O.innerHTML = h; O.classList.toggle('min', min); O.hidden = !$('#menu').classList.contains('off');
  const nx = $('#objNext', O); if (nx) nx.onclick = () => { audioInit(); A.sound('click'); advanceStep(); };
  $('#objMin', O).onclick = () => { A.ui.objMin = !A.ui.objMin; renderTracker(ch, st, true); };
  $$('[data-o="amb"]', O).forEach(b => b.onclick = () => { audioInit(); SC.hq(A, 'ambition'); });
}
const sayR = (who, t, mood = 'neutral') => { A.ui.rhysSay = { who, t, mood }; A.ui.rhysMin = false; renderRhys(true); };
function rhysButton(k, show, recs) {
  const S = A.S, ui = A.ui;
  if (k === 'goal') return A.goal();
  if (k === 'what') { const r = show || recs[0]; if (!r) return sayR('rhys', S.projects.length ? "Let time run and keep an eye on the cash. Or pick a new site with the Sites button." : "Have a look at the sites around the lake. The Sites button lists them all."); ui.rhysSay = null; rhysIdx = (rhysIdx + 1) % Math.max(1, recs.length); const r2 = recs[rhysIdx] || r; return sayR(r2.who, (r2.obj ? `<b>${esc(r2.obj)}.</b> ` : '') + r2.t, r2.mood); }
  if (k === 'explain') { A.explainMode = true; document.body.style.cursor = 'help'; return sayR('rhys', "Click anything with a number or a <b>?</b> on it and I'll explain it. Or press What does this mean? for the full list."); }
  if (k === 'where') { const r = show?.where ? show : recs.find(x => x.where) || show; if (r?.where) return A.showWhere(r.where); if (r?.act) return r.act.fn(); return sayR('rhys', "Nothing in particular to point at right now."); }
  if (k === 'why') { const w = why(S); return sayR(w.who, w.t, 'thoughtful'); }
  if (k === 'mean') return A.glossary();
  if (k === 'rec') { const r = recs.find(r => !r.campaign && r.act) || recs.find(r => r.act); if (r) return sayR(r.who, `My recommendation: ${r.t}`, r.mood); const best = SITES.filter(s => (S.mode !== 'campaign' || s.ch <= S.unlocked.ch) && !S.sites[s.id].owned)[0]; return sayR('harry', best ? `Have a look at ${best.name}. ${best.pitch}` : "Keep doing what you're doing.", 'enthusiastic'); }
  if (k === 'cmp') return A.modal('Compare the sites', P.compareHTML(A));
  if (k === 'fix') { const r = recs.find(r => r.pri >= 7 && !r.campaign && (r.act || r.auto)); if (!r) return sayR('rhys', "Nothing's broken. Enjoy it while it lasts.", 'amused'); r.act?.fn(); return sayR(r.who, r.t, r.mood); }
  if (k === 'nums') { if (ui.panel === 'plan' && has(S, 'finance')) { ui.planTab = 'finance'; A.render(); } else if (ui.panel === 'mutual') { ui.mutTab = 'model'; A.render(); } else A.openPanel('finance'); return sayR('leila', "Here are the numbers. Anything with a ? next to it, I can explain.", 'neutral'); }
  if (k === 'do') { const r = show; if (r?.auto) { r.auto(); return sayR('rhys', 'Done.', 'relieved'); } if (r?.campaign && doStep()) return; if (r?.act) { r.act.fn(); return; } return sayR('rhys', "I can't do that one for you, but I can show you where.", 'neutral'); }
  if (k === 'alone') { if (show && !show.campaign) S.snooze[show.id] = S.day + 90; ui.rhysMin = true; ui.rhysSay = null; renderRhys(true); A.toast('Rhys: righto. Click my face if you want me back.', 'info', 'rhys'); }
}
// "Show me where": fly to the place, open whatever screen holds the control, and ring the control or the map tag.
// It only points. It never does the step itself, so in "Hold my hand" the player still makes every move.
const pulsePin = id => { const d = A.world.siteMarks.get(id)?.d; if (!d) return; d.classList.add('hl'); clearTimeout(d._hl); d._hl = setTimeout(() => d.classList.remove('hl'), 6000); };
A.showWhere = w => {
  const ui = A.ui, S = A.S; if (!w || !S) return;
  if (w.fly) A.world.flyTo(...w.fly);
  const site = w.site && GM.siteById(S, w.site);
  if (site && !w.el) { A.world.flyTo(site.x, site.y, 2200, 0.85); pulsePin(w.site); return; }
  if (w.el) {
    const siteEls = ['#btnBuy', '#btnPlan', '#btnLiam', '#siteFacts'], planEls = { '#planType': 'design', '#planStd': 'design', '#planMargin': null, '#btnAlex': 'insure', '#planCover': 'insure', '#btnLodge': null };
    const sid = w.site || ui.selSite || Object.keys(S.sites).find(k => S.sites[k].owned) || 'harrys-hill';
    // the control lives in a site's panel: make sure it is that site's panel, not the one that happens to be open
    if (siteEls.includes(w.el) && (ui.panel !== 'site' || ui.selSite !== sid)) A.openSite(sid);
    else if (w.el in planEls && (ui.panel !== 'plan' || ui.selSite !== sid || (planEls[w.el] && (ui.planTab || 'design') !== planEls[w.el]))) { if (planEls[w.el]) ui.planTab = planEls[w.el]; if (S.sites[sid]?.owned) A.openSite(sid, 'plan'); else A.openSite(sid); }
    else if (w.el === '#mutPrice' && !$(w.el)) A.openPanel('mutual', 'price');
    else if (site) A.world.flyTo(site.x, site.y, 2200, 0.85);
    const e = $(w.el);
    if (e) { e.scrollIntoView({ block: 'center', behavior: SET.reduced ? 'auto' : 'smooth' }); e.classList.add('hlx'); setTimeout(() => { if (!e.classList.contains('hlx-auto')) e.classList.remove('hlx'); }, 4000); }
    else if (site) pulsePin(w.site); }
};
// "Do this for me" for campaign steps that are a single action
function doStep() {
  const S = A.S, ui = A.ui, st = chapter(S).steps[S.campaign.step]; if (!st) return false; const id = st.id, site = ui.selSite || st.where?.site;
  const click = sel => { const e = $(sel); if (e && !e.disabled) { e.click(); return true; } return false; };
  const map = { select: () => A.openSite(st.where.site), scout: () => A.openSite('kalkite-slopes'), buy: () => { A.openSite('harrys-hill'); return click('#btnBuy'); }, open: () => ch().n === 8 ? A.openPanel('insurance') : A.openSite(site || 'harrys-hill', 'plan'), liam: () => { A.openSite(st.where.site); return click('#btnLiam'); },
    compare1: () => { A.openSite('tyrolean-ridge'); click('#btnLiam'); }, compare2: () => { A.openSite('cobbin-flats'); click('#btnLiam'); }, ask: () => { ui.selSite = 'harrys-hill'; ui.planTab = 'insure'; A.openSite('harrys-hill', 'plan'); click('#btnAlex'); },
    cover: () => { const q = Object.entries(ui.qs || {}).filter(([, v]) => v).sort((a, b) => a[1].annual - b[1].annual)[0]; if (q) { ui.planCover = { ins: q[0] }; A.render(); } }, lodge: () => click('#btnLodge'), heli: () => A.flyHeli('lake'), overlay: () => A.setOverlay('fire'), prep: () => A.setOverlay('fire'),
    insureAll: () => A.autoInsure(S.props.filter(p => p.owner === 'player' && p.status !== 'sold' && p.status !== 'construction' && !p.pol)), report: () => A.openPanel('claims'), found: () => { A.openPanel('mutual'); click('[data-act="found"]'); }, price: () => { A.openPanel('mutual', 'price'); click('[data-act="apply"]'); }, tower: () => A.openPanel('mutual', 'reins'), fund: () => SC.hq(A, 'funding'), feas: () => { ui.planTab = 'finance'; A.openSite('kalkite-slopes', 'plan'); } };
  const ch = () => chapter(S); const f = map[id]; if (!f) return false; f(); campaignTick(); return true;
}

// ---------------------------------------------------------------- campaign ----
function campaignTick() {
  const S = A.S; if (!S || S.mode !== 'campaign' || A.inDlg || A.inScene) return;
  if (S.campaign.wrap) { if (actStatus(S).ok) completeAct(); else { renderRhys(); renderTracker(chapter(S), null); } return; }
  const ch = chapter(S), st = ch.steps[S.campaign.step];
  if (!st) return; if (!st.manual && st.check && st.check(S, A.ui)) advanceStep(); else renderRhys();
}
// After a chapter's outro: carry on within the act, or close the act once its milestones are met.
function nextChapter(ch) {
  const S = A.S, nxt = ch.next ?? ch.n + 1, act = ACTS.find(a => a.ch.includes(ch.n));
  if (act && !act.ch.includes(nxt) && act.n < 6) { S.campaign.wrap = act.n; renderRhys(true); if (actStatus(S).ok) completeAct(); else { A.toast(`Chapter done. To finish Act ${SC.ROMAN[act.n]}, meet the milestones in the objectives panel.`, 'info', 'rhys'); renderTracker(chapter(S), null, true); } return; }
  startChapter(nxt);
}
function completeAct() {
  const S = A.S, act = actOf(S), rec = S.campaign.acts[act.n] || {}; S.campaign.wrap = 0; rec.done = S.day; S.campaign.acts[act.n] = rec;
  if (act.reward) act.reward.apply(S); AUDIO.sfx('milestone'); setSpeed(0); saveGame('auto', true);
  SC.actSummary(A, act, rec, () => beginAct(ACTS.find(a => a.n === act.n + 1)));
}
function beginAct(act, firstCh) {
  const S = A.S; if (!act) return; S.campaign.acts[act.n] = S.campaign.acts[act.n] || { d0: S.day, nw0: metrics(S).nw, dw0: metrics(S).dwellings };
  if (act.n === 5) { const k = S.campaign.path; S.campaign.landmark = LANDMARKS[k] ? k : 'magnate'; }
  const go = n => { S.campaign.ch = n; S.campaign.step = 0; startChapter(n); };
  SC.briefing(A, act, () => {
    if (act.n === 4 && !firstCh) return routeChoice(go);
    if (firstCh && act.ch.indexOf(firstCh) > 0) S.campaign.acts[act.n].late = 1;
    go(firstCh || act.ch[0]); });
}
function routeChoice(go) {
  const S = A.S;
  SC.scene(A, { art: 'boardroom', shade: 'full', kicker: 'Act IV · Board decision', title: 'Who carries the risk?', close: false,
    body: `<div class="sgrid one"><div class="sdoc"><p>The big insurers are pulling back from the bush edge. The board has two proposals. Both can work; they cost different people different things.</p>
    <button class="option" data-rt="mutual"><b>Found High Country Mutual</b><small>Start a local insurer with capital from the company. You set its prices, buy its reinsurance every July and must keep it solvent. Harry and Kristine are for it; Leila worries about the capital.</small></button>
    <button class="option" data-rt="retrofit"><b>A Safer Mountain: retrofit partnership</b><small>Fund the council's bushfire retrofit programme so homes become cheaper to insure and the market comes back. No insurer to run, but the money is a gift. Roxanne and Liam are for it; Harry thinks it's charity.</small></button>
    <p class="sub">You can still found the Mutual later on the retrofit path.</p></div></div>`,
    mount: el => $$('[data-rt]', el).forEach(b => b.onclick = () => { S.campaign.route = b.dataset.rt; SC.closeScene(A, () => { if (b.dataset.rt === 'retrofit') S.unlocked.ch = Math.max(S.unlocked.ch, 13); go(b.dataset.rt === 'retrofit' ? 16 : 11); }); }) });
}
A.after = () => { refreshHUD(); renderRhys(true); campaignTick(); };
function advanceStep() {
  const S = A.S, ch = chapter(S); S.campaign.step++; A.sound('good'); const st = ch.steps[S.campaign.step];
  if (st) { A.toast('✓ Done. Next: ' + st.obj, 'good', 'rhys'); renderRhys(true); if (S.guide === 'hand' && st.where && !st.manual) setTimeout(() => A.showWhere(st.where), 600); setTimeout(campaignTick, 50); return; }
  A.dialogue(ch.outro, () => nextChapter(ch));
}
// Chapter 9's fire belongs to summer (playtest M09). In December or January it comes in about four weeks, in
// February in two; from March to November it waits for 20 December. The opening lines say which, and why.
function fireIntro(S, ch, day) {
  const soon = day - S.day <= 30, nina = S.enso === 'nina', nino = S.enso === 'nino';
  ch.intro[0][2] = soon ? (nina ? "A wet spring grew grass to the fence tops, and a month of heat has dried it all off. The Rural Fire Service has put out a warning." : "It's been a dry summer. Really dry. The Rural Fire Service has put out a warning.")
    : (nina ? "It's been a wet year, and that worries the Rural Fire Service: all that grass will be dry by Christmas. They're telling everyone to get ready for summer." : nino ? "It's been dry for months, and summer hasn't started. The Rural Fire Service is telling everyone to get ready now." : "The Rural Fire Service is telling everyone to get ready for summer. The fuel is there. It only needs the weather.");
  ch.intro[1][2] = soon ? 'Hot north-westerlies, low humidity, the grass is cured. If anything starts, it will run uphill and with the wind.' : 'The bad days come after Christmas: hot north-westerlies, low humidity, cured grass. If anything starts then, it will run uphill and with the wind.';
  const st = ch.steps.find(x => x.id === 'fire'); if (st) st.t = soon ? 'Let time run. When the fire hits, Chris can fly over the damage.' : "Let time run into summer; there is time to build and insure before then. When the fire hits, Chris can fly over the damage.";
}
function startChapter(n) {
  const S = A.S, ch = CHAPTERS.find(c => c.n === n); if (!ch) return; S.campaign.ch = n; S.campaign.step = 0; if (n <= 15) S.unlocked.ch = Math.max(S.unlocked.ch, n);
  if (n >= 9) S.campaign.flags.noCat = 0;
  if (n === 6) S.campaign.flags.workerGrant = 1;
  if (n === 9 && !S.campaign.flags.firePlanned) { S.campaign.flags.firePlanned = 1; const ev = GM.scriptFire(S, A.ctx.lib, A.ctx); ev.day = fireDay(S.day); fireIntro(S, ch, ev.day); }
  if ((n === 13 || n === 16) && !S.campaign.flags.crisis) { S.campaign.flags.crisis = 1; S.campaign.flags.crisisDay = S.day; setGapTarget(S, S.stats.protectionGap); GM.insuranceCrisis(S); GM.priceMarket(S, A.ctx.G, A.ctx.lib); GM.marketStats(S); }
  if (n === 16) S.campaign.gap0 = Math.max(S.stats.protectionGap || 0.2, 0.16);
  if (n === 14) landmarkStep(S, ch);
  if (n === 13) gapStep(S, ch);
  if (n === 7) { A.ui.flags.winterSeen = 0; A.ui.flags.winterMonths = 0; }
  if (n === 10) { A.ui.flags.timViewed = 0; A.ui.claimEv = null; } // Tim's report on this fire, not one read years ago (playtest M15)
  A.refreshPins(); refreshHUD(); renderRhys(true); renderTracker(ch, ch.steps[0], true); A.toast(`Chapter ${n > 15 ? '' : n + ': '}${ch.title}`, 'good', ch.cast[0]);
  A.dialogue(ch.intro, () => { renderRhys(true); const st = ch.steps[0]; if (S.guide === 'hand' && st?.where) setTimeout(() => A.showWhere(st.where), 500); });
}

// -------------------------------------------------------------- the clock ----
// A game linked to the hub waits for the hub at the end of each month (`held`).
function stepOne(manual) {
  if (LINK && !LINK.mayStep(A.S, manual)) return { month: false, events: [], warnings: [], held: true };
  const S = A.S, out = GM.stepDay(S, A.ctx); A.polish?.daily();
  for (const ev of out.warnings) { const t = ev.p === 'fire' ? `${FDR[ev.c]} fire danger forecast. ${ev.c >= 2 ? 'Total fire ban. ' : ''}Insurers have stopped selling new cover until it passes.` : ev.p === 'rain' ? 'Severe weather warning: heavy rain on the way.' : ev.p === 'hail' ? 'Severe thunderstorm warning: large hail possible.' : 'Damaging wind warning for the alpine area.';
    GM.note(S, t, 'warn', ev.p === 'fire' ? 'Liam' : 'Rhys'); A.toast(t, 'warn', ev.p === 'fire' ? 'liam' : 'rhys'); A.sound('alarm'); catBanner(ev, 'warn', ev.p === 'fire' ? `${FDR[ev.c]} fire danger in two days. Cover can't be bought until it passes.` : 'Expected within two days.'); if (SET.autoPause && S.guide !== 'mate' && ev.p === 'fire') setSpeed(0); if (ev.p !== 'fire') A.world.setWeather(ev.p === 'hail' ? 'hail' : ev.p === 'rain' ? 'rain' : null); }
  for (const ev of out.events) { const acc = GM.strike(S, A.ctx.G, A.ctx.lib, ev); present(ev, acc); }
  if (out.month) { onMonth(); if (LINK) LINK.monthDone(S); }
  return out;
}
function runTo(days) { for (let i = 0; i < days; i++) { const o = stepOne(true); if (o.held || o.events.length) break; } refreshHUD(); renderRhys(); A.world.syncProps(A.S); }
function onMonth() {
  const S = A.S, ui = A.ui, { G, lib } = A.ctx;
  // completed buildings: bind the cover chosen when the plans were lodged
  for (const pr of S.projects) { if (!pr.cover) continue; const list = pr.units.map(id => S.props.find(p => p.id === id)).filter(u => u && u.owner === 'player' && (u.status === 'complete') && !u.pol && !u.autoTried); if (!list.length) continue; list.forEach(u => u.autoTried = 1); const n = P.autoInsure(A, list), li = A.lastInsure || {}, nm = k => k === 'mutual' ? 'the Mutual' : INSURERS[k]?.name || k, took = Object.keys(li.by || {}).map(nm).join(' and '), said = (li.declined || []).includes(pr.cover.ins);
    if (n) GM.note(S, `${pr.name}: ${n} completed building${n > 1 ? 's' : ''} insured with ${took} for ${money(li.cost)} a year${said ? `. ${nm(pr.cover.ins)} quoted when the plans were lodged but would not take the finished buildings${li.why ? ' (' + li.why + ')' : ''}, so they went to the cheapest insurer still quoting` : ', as arranged'}.`, said ? 'warn' : 'good', 'Alex');
    if (n < list.length) GM.note(S, `${pr.name}: ${list.length - n} finished building${list.length - n > 1 ? 's are' : ' is'} not insured. ${li.noCash ? "We could not pay the premium: the account is at the bank's overdraft limit. " : ''}${li.noQuote ? 'No insurer would quote. ' : ''}Open Insurance to put it right.`, 'alarm', 'Alex'); }
  // Chapter 7's winter counts only once the rentals are held: two winter months with them on the books (playtest M15).
  if (S.campaign.ch === 7 && S.campaign.step >= 1 && [6, 7, 8].includes(monthOf(S.day))) { ui.flags.winterMonths = (ui.flags.winterMonths || 0) + 1; if (ui.flags.winterMonths >= 2) ui.flags.winterSeen = 1; }
  for (const [id, , , f] of P.ACHIEVEMENTS) if (!S.ach[id] && f(S)) { S.ach[id] = S.day; const a = P.ACHIEVEMENTS.find(x => x[0] === id); A.toast(`★ Achievement: ${a[1]}`, 'good'); A.sound('good'); }
  // failure: a temporary shortfall is survivable; six months overdrawn while owing more than we own is not.
  // Worked out before anything is shown, so the month a rescue (or the end) arrives has no stale "Out of cash" notice.
  // Project milestones from this month's close (approval, a delay, a cost blow-out, finished, sold out) are said aloud,
  // at most three, so a long build is not a silent wait (playtest, "what is dull" 1).
  { let k = 0; for (const n of S.notes) { if (n.d !== S.day || k >= 3) break; if (/plans lodged/.test(n.t) || !['Ollie', 'Harry'].includes(n.who) || !S.projects.some(p => n.t.startsWith(p.name))) continue;
    A.toast(esc(n.t), ['alarm', 'warn', 'good'].includes(n.kind) ? n.kind : 'info', n.who.toLowerCase()); k++; } }
  S.campaign.neg = S.acc.dev.cash < 0 ? (S.campaign.neg || 0) + 1 : 0;
  const broke = S.campaign.neg >= 6 && (S.stats.netWorth || 0) < 0, odLim = GM.overdraftLimit(S), atLimit = S.acc.dev.cash < 0 && -S.acc.dev.cash >= odLim - 1;
  for (const d of S.decisions) { if (d.seen) continue; d.seen = 1;
    if (d.k === 'reinsurance' && S.mutual) { if (S.guide !== 'mate' || true) setSpeed(0); A.toast("Kristine: it's 1 July. The Mutual's reinsurance needs renewing.", 'alarm', 'kristine'); }
    // Overdrawn: one notice when it starts and one when the bank's limit is reached, not a modal every month.
    if (d.k === 'insolvency' && !broke && (S.campaign.neg === 1 || (atLimit && !S.campaign.limitSeen))) { setSpeed(0); if (atLimit) S.campaign.limitSeen = 1;
      const unsold = S.projects.filter(p => p.stage === 'complete' && p.plan.tenure === 'sell' && !p.priceCut).length, held = S.props.filter(p => p.owner === 'player' && p.status === 'complete' && p.tenure !== 'sell').length, wait = Math.ceil((720 - (S.day - (S.lastRaise ?? -1e9))) / 30);
      const opts = [unsold ? `cut prices on unsold stock (${unsold} project${unsold > 1 ? 's' : ''})` : null, held ? `sell one of the ${held} propert${held > 1 ? 'ies' : 'y'} we hold` : null, wait <= 0 ? 'raise $2m from investors' : null, S.projects.some(p => GM.workoutOffer(S, p)?.ok) ? 'ask the bank to fund the rest of a stalled build (it costs a fee and a dearer rate)' : null].filter(Boolean);
      A.modal(atLimit ? "At the bank's limit" : 'Overdrawn', `${say('leila', 'alarmed', `We have ${money(S.acc.dev.cash)} in the bank, so we're living on the overdraft. The bank charges ${pct(D_overdraftRate(S), 2)} a year on it. ${atLimit ? `We've reached its limit of ${money(odLim)}: it has stopped paying our bills, so building work, premiums and repairs wait until money comes in.` : `At ${money(odLim)} it stops paying our bills and the builders go home.`} ${opts.length ? 'What we can do now: ' + opts.join(', ') + '.' : `Nothing can be sold or raised right now${wait > 0 ? ` (investors will talk again in ${wait} month${wait > 1 ? 's' : ''})` : ''}. Money comes in as buildings sell and rents are paid, so let time run and watch the cash.`} Six months overdrawn while owing more than we own ${S.link ? 'hands the company to new owners' : 'ends the company'}.`)}<div class="row"><button class="btn" onclick="HSJ.closeModal();HSJ.openPanel('finance')">Open finance</button></div>`); }
    if (d.k === 'mutual-insolvent' && S.mutual && !S.mutual.dead) { setSpeed(0); A.modal('The Mutual is insolvent', `${say('kristine', 'alarmed', `The Mutual's capital is ${money(GM.capOf(S))}: it owes more than it has. Either Harry's company puts in more capital, or the Mutual is wound up and its policyholders lose their cover.`)}<div class="row"><button class="btn" id="mInj">Inject capital to restore 100% solvency</button><button class="btn warn" id="mWind">Wind it up</button></div>`, m => {
      $('#mInj', m).onclick = () => { const need = Math.max(1e6, -GM.capOf(S) + 2e6); if (S.acc.dev.cash < need) { A.toast(`We need ${money(need)} and have ${money(S.acc.dev.cash)}.`, 'alarm', 'leila'); return; } GM.transfer(S, 'dev', 'mutual', need, 'capital', 'Emergency capital injection'); A.closeModal(); A.toast('Capital injected.', 'good', 'kristine'); };
      $('#mWind', m).onclick = () => { windUp(); A.closeModal(); }; }); }
    if (d.k === 'mutual-regulator' && S.mutual && !S.mutual.dead) { A.toast('The regulator has placed the Mutual under administration after two years below its capital requirement.', 'alarm', 'kristine'); windUp(); }
  }
  S.decisions = S.decisions.filter(d => !d.seen || (d.k === 'reinsurance' && S.mutual?.rnPending));
  A.world.colourTerrain(S.day, S.econ.snowQ?.q, A.scorch); if (A.scorch) for (let i = 0; i < A.scorch.length; i++) A.scorch[i] = A.scorch[i] * 0.93;
  /* the day's weather and the season on the land now come from ui/polish.js (render/seasons.js), every game day */
  A.world.syncProps(S); A.refreshPins();
  if (monthOf(S.day) === 0 && S.day > 0) { const sc = score(S), prev = S.history.filter(x => x.sc != null).find(x => x.d >= S.day - 372 && x.d <= S.day - 348); const dlt = prev ? sc.total - prev.sc : 0;
    A.toast(`New year, ${yearOf(S.day)}. Jindabyne Score ${sc.total} (grade ${sc.grade[1]})${prev ? `, ${dlt >= 0 ? 'up' : 'down'} ${Math.abs(dlt)} on last year` : ''}. Open Reports for your report card.`, dlt < 0 ? 'warn' : 'good', 'rhys'); }
  if (yearOf(S.day) >= 2050 && !S.rc2050 && !S.link /* a company linked to the hub has no last year */) { S.rc2050 = 1; setSpeed(0); AUDIO.sfx('milestone'); later(() => SC.epilogue(A, { pick: k => { if (k === 'card') A.reportCard(true); if (k === 'menu') { saveGame('auto', true); menu(); } } })); }
  // The Alpine Chronicle comes out at the end of every month
  const ed = publish(S); if (ed.lead.w >= 40 && S.guide !== 'mate') A.toast(`<b>The Alpine Chronicle:</b> ${esc(ed.lead.h)}. <a href="#" onclick="HSJ.sound('paper');HSJ.chronicle();return false">Read it</a>`, 'info');
  // the annual review and board meeting every January
  if (monthOf(S.day) === 0 && S.day > 30 && S.guide !== 'mate' && !S.rc2050) later(() => SC.annualReview(A, () => A.after()));
  if (S.acc.dev.cash >= 0) S.campaign.limitSeen = 0;
  if (S.campaign.neg === 4 && (S.stats.netWorth || 0) < 0) A.toast(`We've been overdrawn for four months and owe more than we own. Two more months like this and ${S.link ? 'new owners take the company over' : 'the company is finished'}.`, 'alarm', 'leila');
  // In the hub the town keeps its developer: new owners buy a failed company out of trouble.
  if (S.link && broke) {
    setSpeed(0); AUDIO.motif('sombre'); const amt = linkRescue(S); GM.stats(S, T);
    later(() => A.modal('New owners', `${say('leila', 'alarmed', `We could not pay our debts, and we owed more than we owned. New investors have put in <b>${money(amt)}</b> and taken most of the shares. Harry keeps his desk, and so do you. Let's not need them twice.`)}<div class="row"><button class="btn" onclick="HSJ.closeModal();HSJ.openPanel('finance')">Open finance</button></div>`)); }
  else if (broke && !S.campaign.failed) { S.campaign.failed = S.day; setSpeed(0); AUDIO.motif('sombre'); later(() => SC.collapse(A, { pick: k => { if (k === 'load') savesModal(true); if (k === 'new') guideModal(g => newGame({ mode: 'campaign', guide: g })); if (k === 'menu') menu(); } })); }
  A.world.mist = seasonOf(S.day) === 'Winter' ? 1 : seasonOf(S.day) === 'Autumn' ? 0.35 : 0;
  AUDIO.setState({ season: seasonOf(S.day).toLowerCase(), building: S.projects.some(p => p.stage === 'construction') ? 1 : 0 });
  if (ui.overlay && ['market', 'landval'].includes(ui.overlay) || (['eal', 'insurable'].includes(ui.overlay) && monthOf(S.day) === 0)) A.setOverlay(ui.overlay);
  if (ui.panel && !['plan', 'mutual'].includes(ui.panel)) A.render();
  if (SET.autosave && S.day % 90 === 0 && !S.link) saveGame('auto', true);
  campaignTick();
}
// scenes wait until no dialogue, catastrophe or other scene is showing
const pending = []; function later(f) { pending.push(f); }
function flushPending() { if (!pending.length || A.inDlg || A.inScene || presenting || $('#modal').classList.contains('on')) return; pending.shift()(); }
A.chronicle = i => SC.chronicle(A, i);
function windUp() { const S = A.S, m = S.mutual; m.dead = 1; for (const p of S.props) if (p.pol?.ins === 'mutual') { p.pol = null; p.renew = (S.day + 1 + p.id % 60) % 360; } GM.note(S, 'High Country Mutual has been wound up. Its policyholders must find new cover.', 'alarm', 'Kristine'); }

// ----------------------------------------------------------- catastrophes ----
const queue = []; let presenting = false;
function present(ev, acc) { queue.push([ev, acc]); if (!presenting) nextPresent(); }
function nextPresent() {
  const it = queue.shift(); if (!it) { presenting = false; return; } presenting = true; const [ev, acc] = it, S = A.S, W = A.world, lib = A.ctx.lib;
  const mine = acc.player.length, big = acc.gross > 2e6 || mine > 0 || ev.scripted;
  const title = GM.evTitle(lib, ev);
  if (ev.p === 'fire') { const f = lib.fires[ev.lib]; ev.libIdx = ev.lib; makeScorch(f);
    if (!acc.n && !ev.scripted) { A.toast(`${title}. It burnt bush and grazing land only; no buildings were damaged.`, 'info', 'chris'); finishEvent(ev, acc); return; }
    if (!big && S.guide === 'mate') { A.toast(`${title}: ${acc.n} buildings damaged.`, 'warn', 'liam'); finishEvent(ev, acc); return; }
    setSpeed(0); A.sound('fire'); A.closePanel(); const cw = A.ctx.G.CW, ig = [(f.ig % cw) * 3, ((f.ig / cw) | 0) * 3]; W.flyTo(ig[0], ig[1], 7000, 0.95);
    AUDIO.setState({ fire: 1 });
    let t = 0; const dur = SET.reduced ? 0.5 : 9; W.showFire(f, A.ctx.G, 0); A.toast(`${title}. It started ${nearestPlace(ig[0], ig[1])}.`, 'alarm', 'liam'); catBanner(ev, 'strike', `Started ${nearestPlace(ig[0], ig[1])}. Spreading with the wind.`);
    const tick = () => { if (A.S !== S || !A.scorch) { W.showFire(null); AUDIO.setState({ fire: 0 }); return; } /* a new or loaded game ends the animation */ t += 1 / 30; W.fireData.progress = Math.min(1.15, t / dur); A.world.colourTerrain(S.day, S.econ.snowQ?.q, scorchUpTo(f, t / dur)); if (t < dur) setTimeout(tick, 33); else { W.showFire(null); AUDIO.setState({ fire: 0 }); A.world.colourTerrain(S.day, S.econ.snowQ?.q, A.scorch); summary(ev, acc, title); } };
    setTimeout(tick, 600); return; }
  if (ev.p === 'rain' || ev.p === 'hail' || ev.p === 'wind') { if (A.polish) A.polish.eventWeather(ev.p); else { W.setWeather(ev.p); setTimeout(() => W.setWeather(null), 9000); } }
  if (big && S.guide !== 'mate') { setSpeed(0); summary(ev, acc, title); } else { if (acc.n) A.toast(`${title}: ${acc.n} buildings damaged, ${money(acc.gross)} of damage.`, 'warn', 'tim'); finishEvent(ev, acc); }
}
function summary(ev, acc, title) {
  catBanner(null); AUDIO.setState({ mood: null });
  SC.lossReport(A, ev, acc, title, { fly: ev.p === 'fire' && has(A.S, 'heli'), done: () => finishEvent(ev, acc),
    pick: k => { if (k === 'tim') { A.ui.claimEv = ev.id; A.openPanel('claims'); } finishEvent(ev, acc); if (k === 'fly') A.flyHeli('fire', ev); } });
}
// the red banner at the top of the screen for warnings and events in progress
function catBanner(ev, kind, text) { const b = $('#cat'); if (!ev) { b.classList.remove('on'); b.innerHTML = ''; return; }
  const name = { fire: 'Bushfire', rain: 'Flood', hail: 'Hailstorm', wind: 'Damaging winds' }[ev.p] || 'Severe weather';
  b.innerHTML = `<b>${kind === 'warn' ? '⚠ ' + name + ' warning' : name}</b><span>${text}</span>${kind === 'warn' ? '<button id="catIns">Check our cover</button>' : ''}`; b.classList.add('on');
  const ci = $('#catIns', b); if (ci) ci.onclick = () => { A.openPanel('insurance'); }; }
function finishEvent(ev, acc) { catBanner(null); if (ev && ev.p === 'fire') A.ui.flags.fireSeen = 1; /* after the loss report, so chapter 9 does not close before it is read */ A.world.syncProps(A.S); refreshHUD(); renderRhys(true); campaignTick(); setTimeout(nextPresent, 300); }
function nearestPlace(gx, gy) { let b = null, d = 1e9; for (const p of T.PLACES) { const k = Math.hypot(p.x - gx, p.y - gy); if (k < d) { d = k; b = p; } } return d < 40 ? `near ${b.n}` : `about ${Math.max(1, Math.round(d * 0.03))} km from ${b.n}`; }
function makeScorch(f) { if (!A.scorch) A.scorch = new Uint8Array(T.N); }
function scorchUpTo(f, pr) { const cw = A.ctx.G.CW, maxT = f.hours * 10, s = A.scorch; for (let p = 0; p < f.cells.length; p++) { if (f.arr[p] / maxT > pr) continue; const k = f.cells[p], cx = (k % cw) * 3, cy = ((k / cw) | 0) * 3, v = Math.min(255, 120 + f.I[p] * 160); for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) { const x = cx + dx, y = cy + dy; if (x < T.W && y < T.H) { const i = y * T.W + x; if (s[i] < v) s[i] = v; } } } return s; }

// -------------------------------------------------------------- saving ----
function saveGame(slot, quiet) { const S = A.S; if (!S) return; if (S.link) { if (!quiet) A.toast('This company is saved with the map of Australia. Go back to the map and save there.', 'info'); return; } S.uiFlags = A.ui.flags; S.savedAt = Date.now(); try { localStorage.setItem(SAVE_NS + slot, GM.serialise(S)); if (!quiet) A.toast(`Saved to ${slot === 'auto' ? 'autosave' : 'slot ' + slot}.`, 'good'); } catch (e) { A.toast('Could not save: browser storage is full or unavailable. Use Export instead.', 'alarm'); } }
function slots(ns = SAVE_NS) { return ['auto', '1', '2', '3'].map(k => { try { const t = localStorage.getItem(ns + k); if (!t) return [k, null]; const j = JSON.parse(t); return [k, { day: j.day, mode: j.mode, ch: j.campaign?.ch, at: j.savedAt, cash: j.acc?.dev?.cash }]; } catch (e) { return [k, null]; } }); }
function loadText(txt, fromV1) { if (!A.ctx && A.whenLib) return A.whenLib(() => loadText(txt, fromV1)); /* the catastrophe library is still being built */ try { const S = GM.deserialise(txt); startGame(S); A.toast(fromV1 ? 'Version 1 game opened. Save it to keep it in Mountainside.' : 'Game loaded.', 'good'); } catch (e) { A.toast('That save could not be loaded: ' + e.message, 'alarm'); } }
function savesModal(fromMenu) {
  const sl = slots(); A.modal('Saved games', `<table class="t"><tr><th>Slot</th><th>Game</th><th></th></tr>${sl.map(([k, s]) => `<tr><td>${k === 'auto' ? 'Autosave' : 'Slot ' + k}</td><td>${s ? `${dateStr(s.day)} · ${s.mode === 'campaign' ? 'Campaign ch ' + s.ch : s.mode} · ${money(s.cash)}<br><small>${new Date(s.at).toLocaleString()}</small>` : '<span class="sub">Empty</span>'}</td><td>${s ? `<button class="btn sm" data-ld="${k}">Load</button>` : ''} ${A.S && k !== 'auto' && !fromMenu ? `<button class="btn sm sec" data-sv="${k}">Save here</button>` : ''}</td></tr>`).join('')}</table>
  <div class="row">${A.S && !fromMenu ? '<button class="btn sec" id="exp">Export save file</button>' : ''}<label class="btn sec">Import save file<input type="file" id="imp" accept=".json,application/json" hidden></label></div><p class="sub">Saves are versioned (format ${GM.SAVE_VERSION}) and stored in this browser. Export to keep a copy or move it to another computer.</p>
  ${slots(V1_NS).some(([, s]) => s) ? `<h3>Games from High Stakes: Jindabyne (version 1)</h3><p class="sub">These open as a copy in Mountainside. The original saves are not changed.</p><table class="t">${slots(V1_NS).filter(([, s]) => s).map(([k, s]) => `<tr><td>${k === 'auto' ? 'Autosave' : 'Slot ' + k}</td><td>${dateStr(s.day)} · ${s.mode === 'campaign' ? 'Campaign ch ' + s.ch : s.mode} · ${money(s.cash)}</td><td><button class="btn sm sec" data-v1="${k}">Open in V2</button></td></tr>`).join('')}</table>` : ''}`, m => {
    $$('[data-ld]', m).forEach(b => b.onclick = () => { A.closeModal(); loadText(localStorage.getItem(SAVE_NS + b.dataset.ld)); });
    $$('[data-v1]', m).forEach(b => b.onclick = () => { A.closeModal(); loadText(localStorage.getItem(V1_NS + b.dataset.v1), true); });
    $$('[data-sv]', m).forEach(b => b.onclick = () => { saveGame(b.dataset.sv); savesModal(); });
    const ex = $('#exp', m); if (ex) ex.onclick = () => { A.S.uiFlags = A.ui.flags; const blob = new Blob([GM.serialise(A.S)], { type: 'application/json' }); const a = el('a', { href: URL.createObjectURL(blob), download: `mountainside-${dateStr(A.S.day).replace(/ /g, '-')}.json` }); document.body.appendChild(a); a.click(); a.remove(); };
    $('#imp', m).onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { A.closeModal(); loadText(t); }); }; });
}

// ----------------------------------------------------------------- menus ----
const SCENARIOS = [
  { id: 'std', name: 'Standard', d: 'The default world: modest warming, a normal insurance market.', sc: {} },
  { id: 'dry', name: 'The Dry Decade', d: 'El Niño keeps coming back and the climate warms fast. Fire is the story.', sc: { fireF: 1.6, climateTrend: 0.03 } },
  { id: 'wet', name: 'Wet Years', d: 'Floods, landslips and hail. Creek lines and cuttings are the danger.', sc: { rainF: 1.7, hailF: 1.5 } },
  { id: 'crisis', name: 'Insurance Crisis', d: 'Meridian has already left, Southern Alpine is repricing and reinsurance is dear. Can a Mutual fill the gap?', sc: { insuranceCrisis: 1 }, mutual: 1 },
  { id: 'boom', name: 'Boom Town', d: 'Tourism is booming, money is cheap and nobody can find a builder.', sc: { tourDrift: 0.004, econ: { cash: 0.025, labour: 0.75 }, cciDrift: 0.003 } },
  { id: 'tight', name: 'Tight Money', d: 'High interest rates and a slow market. Margins are thin.', sc: { econ: { cash: 0.065 }, priceTilt: -0.08 } },
  { id: 'quiet', name: 'Gentle Mountain', d: 'Catastrophes are rare. Learn the development side in peace.', sc: { catF: 0.35 } },
];
function menu() {
  setSpeed(0); if (A.inScene) SC.closeScene(A); const sl = slots().filter(([, s]) => s).sort((a, b) => b[1].at - a[1].at)[0];
  const info = sl ? `${sl[1].mode === 'campaign' ? 'Campaign' : 'Sandbox'} · ${dateStr(sl[1].day)} · ${money(sl[1].cash)} cash` : null;
  SC.mainMenu(A, { save: info, inGame: !!A.S, pick: k => { audioInit(); A.sound('click');
    if (k === 'new') guideModal(g => newGame({ mode: 'campaign', guide: g }));
    if (k === 'cont' && sl) loadText(localStorage.getItem(SAVE_NS + sl[0]));
    if (k === 'sandbox') sandboxModal(); if (k === 'load') savesModal(true);
    if (k === 'sc') scenariosModal(); if (k === 'set') settingsModal(); if (k === 'how') howModal(); if (k === 'cred') creditsModal();
    if (k === 'back') { $('#menu').classList.add('off'); A.world.setMenuFly(false); showChrome(true); AUDIO.setState({ mood: null }); } } });
  showChrome(false); $('#panel').classList.remove('open'); AUDIO.setState({ mood: 'menu' });
  // the title screen opens on the painted dawn, then dissolves into a live flyover of the real landscape
  A.polish?.menuSeason(); A.polish?.visible();
  A.world.setMenuFly(true); if (!SET.reduced) setTimeout(() => $('#menu').classList.add('live'), 1200);
}
function showChrome(on) { $('#top').hidden = $('#tools').hidden = $('#rhys').hidden = !on; $('#objt').hidden = !on || !A.S; }
function sandboxModal() { A.modal('Sandbox', `<p class="sub">Everything is unlocked from the start. Choose an ambition to get targets, or just build.</p><div class="grid2"><button class="card" data-sb="g" style="text-align:left"><b>Guided sandbox</b><br><small>The standard world, with Rhys on hand to help.</small></button><button class="card" data-sb="a" style="text-align:left"><b>Advanced sandbox</b><br><small>Set the seed, starting capital, climate and catastrophe settings yourself.</small></button></div>`, m => $$('[data-sb]', m).forEach(b => b.onclick = () => { A.closeModal(); if (b.dataset.sb === 'g') newGame({ mode: 'sandbox', guide: 'hand' }); else advancedModal(); })); }
function guideModal(go) { A.modal('How much help would you like?', `${say('rhys', 'enthusiastic', "I'm Rhys. I'll be your guide. I know nothing about insurance, but I know a man who does. How much do you want me hanging around? You can change this any time from the top bar.", 64)}
  <div class="grid2"><button class="card" data-gm="hand" style="text-align:left"><b>Hold my hand</b><br><small>Step-by-step instructions, highlighted buttons, explanations before every big decision. Recommended for a first game.</small></button><button class="card" data-gm="nudge" style="text-align:left"><b>Give me a nudge</b><br><small>Objectives and short hints. I'll show you where things are when you ask.</small></button><button class="card" data-gm="mate" style="text-align:left"><b>I've got this, mate</b><br><small>Minimal help. I'll only speak up for emergencies.</small></button></div>`, m => $$('[data-gm]', m).forEach(b => b.onclick = () => { A.closeModal(); go(b.dataset.gm); })); }
function scenariosModal() { A.modal('Scenarios', `<p class="sub">Each scenario is a sandbox with different conditions. Everything is unlocked.</p>${SCENARIOS.map(s => `<div class="card" style="margin:6px 0"><b>${s.name}</b><br><small>${s.d}</small><br><button class="btn sm" data-s="${s.id}" style="margin-top:6px">Play</button></div>`).join('')}<h3>Or start the campaign at a later chapter</h3><select id="chs">${CHAPTERS.map(c => `<option value="${c.n}">Chapter ${c.n}: ${c.title}</option>`).join('')}</select> <button class="btn sm" id="chgo">Start</button><p class="sub">Starting later gives you the cash and land you would usually have by then, but not the buildings.</p>`, m => {
  $$('[data-s]', m).forEach(b => b.onclick = () => { const s = SCENARIOS.find(x => x.id === b.dataset.s); A.closeModal(); newGame({ mode: 'sandbox', guide: SET.guide === 'hand' ? 'nudge' : SET.guide, scenario: s.sc, scenName: s.name, mutual: s.mutual }); });
  $('#chgo', m).onclick = () => { const n = +$('#chs', m).value; A.closeModal(); newGame({ mode: 'campaign', guide: SET.guide, chapter: n }); }; }); }
function advancedModal() { A.modal('Advanced Sandbox', `<p class="sub">Set up the world. All features are unlocked.</p><div class="grid2">
  <label>Random seed<br><input id="as_seed" type="number" value="${(Math.random() * 1e6) | 0}"></label><label>Starting capital<br><select id="as_cap"><option value="2500000">$2.5m</option><option value="4500000" selected>$4.5m</option><option value="10000000">$10m</option><option value="25000000">$25m</option></select></label>
  <label>Climate warming (hazard increase a year)<br><input id="as_cl" type="range" min="0" max="0.05" step="0.005" value="0.012"></label><label>Catastrophe frequency<br><input id="as_cat" type="range" min="0.2" max="3" step="0.1" value="1"></label>
  <label>Bushfire multiplier<br><input id="as_fire" type="range" min="0.3" max="3" step="0.1" value="1"></label><label>Flood and storm multiplier<br><input id="as_rain" type="range" min="0.3" max="3" step="0.1" value="1"></label>
  <label><input id="as_crisis" type="checkbox"> Start in an insurance crisis</label><label>Guidance<br><select id="as_g"><option value="hand">Hold my hand</option><option value="nudge" selected>Give me a nudge</option><option value="mate">I've got this, mate</option></select></label></div><div class="row"><button class="btn go" id="as_go">Start</button></div>`, m => {
  $('#as_go', m).onclick = () => { const v = id => $(id, m); const sc = { capital: +v('#as_cap').value, climateTrend: +v('#as_cl').value, catF: +v('#as_cat').value, fireF: +v('#as_fire').value, rainF: +v('#as_rain').value, insuranceCrisis: v('#as_crisis').checked ? 1 : 0 }; A.closeModal(); newGame({ mode: 'sandbox', guide: v('#as_g').value, seed: +v('#as_seed').value, scenario: sc, scenName: 'Custom' }); }; }); }
A.openSettings = () => settingsModal(); /* for the Settings screenshot and the radio volume check */
function settingsModal() { A.modal('Settings', `<div class="grid2"><label>Graphics quality<br><select id="s_q"><option value="low">Low (older laptops)</option><option value="medium">Medium</option><option value="high">High</option></select><br><small class="sub">Applies when the page is reloaded.</small></label>
  <label>Text size<br><select id="s_t"><option value="normal">Normal</option><option value="large">Large</option><option value="xl">Extra large</option></select></label>
  <label>Camera speed<br><input id="s_c" type="range" min="0.3" max="2.5" step="0.1" value="${SET.camSpeed}"></label><label>Master volume<br><input id="s_v" type="range" min="0" max="1" step="0.05" value="${SET.volume}"></label>
  <label>Music (the radio)<br><input id="s_mu" type="range" min="0" max="1" step="0.05" value="${SET.music}"></label><label>Ambience (wind, lake, birds, building sites)<br><input id="s_am" type="range" min="0" max="1" step="0.05" value="${SET.ambience}"></label><label>Interface and alerts<br><input id="s_fx" type="range" min="0" max="1" step="0.05" value="${SET.effects}"></label>
  <label class="tg"><input type="checkbox" id="s_snd" ${SET.sound ? 'checked' : ''}><span>Sound on<small>Untick to mute everything.</small></span></label><label class="tg"><input type="checkbox" id="s_r" ${SET.reduced ? 'checked' : ''}><span>Reduced motion<small>Instant camera moves, no animated fire front or pulsing highlights.</small></span></label>
  <label class="tg"><input type="checkbox" id="s_ap" ${SET.autoPause ? 'checked' : ''}><span>Pause on warnings<small>Stop the clock when a fire warning is issued.</small></span></label><label class="tg"><input type="checkbox" id="s_as" ${SET.autosave ? 'checked' : ''}><span>Autosave<small>Every three game months.</small></span></label><label class="tg"><input type="checkbox" id="s_jg" ${SET.jargon !== 0 ? 'checked' : ''}><span>Underline jargon<small>Dotted underline on technical terms; hover for a plain meaning.</small></span></label></div>
  <h3>Keyboard</h3><p class="sub">Enter: play and pause · 1, 2, 3: speed · W A S D: move · J L: turn · I K: tilt · + and −: zoom · Space: click what is under the pointer · B: headquarters · N: the Chronicle · V: camera views · M: maps · F: finance · O: insurance · C: claims · U: Mutual · R: Rhys · H: help · Esc: close / exit helicopter · Ctrl+S: save.</p>`, m => {
  $('#s_q', m).value = SET.quality; $('#s_t', m).value = SET.text;
  const ch = () => { SET.quality = $('#s_q', m).value; SET.text = $('#s_t', m).value; SET.camSpeed = +$('#s_c', m).value; SET.volume = +$('#s_v', m).value; SET.music = +$('#s_mu', m).value; SET.ambience = +$('#s_am', m).value; SET.effects = +$('#s_fx', m).value; SET.sound = $('#s_snd', m).checked ? 1 : 0; SET.reduced = $('#s_r', m).checked; SET.autoPause = $('#s_ap', m).checked ? 1 : 0; SET.autosave = $('#s_as', m).checked ? 1 : 0; SET.jargon = $('#s_jg', m).checked ? 1 : 0; document.body.classList.toggle('nojg', !SET.jargon);
    document.documentElement.dataset.text = SET.text; if (A.world) { A.world.camSpeed = SET.camSpeed; A.world.reduced = SET.reduced; } AUDIO.init(SET); AUDIO.set(SET); applyBody(); saveSet(); };
  $$('select,input', m).forEach(i => i.onchange = ch);
  /* the Music slider is the radio's volume (oz-ui.js): one music source, one volume, live while dragging. Framed by the hub it is the hub's radio. */
  const mu = $('#s_mu', m), radio = A.polish?.OzUI.radio; if (radio) { mu.value = radio.volume; mu.oninput = () => { SET.music = +mu.value; try { radio.setVolume(SET.music); } catch (err) { } }; } }); }
function howModal() { A.modal('How to Play', `${say('rhys', 'neutral', "Short version: buy land, plan something sensible, insure it, build it, and try to stay in business when the mountain does mountain things.", 56)}
  <div class="card"><b>The campaign</b><br>Five acts from 2027 to 2050: <i>The First Million</i>, <i>The Alpine Boom</i>, <i>The Mountain Burns</i>, <i>The Protection Gap</i> and <i>The Last Frontier</i>, then free play to 2050. Each act opens with a briefing and closes when its milestones are met. Your next step and the act's milestones are always in the panel at the top left.</div>
  <div class="card"><b>Your ambition</b><br>Choose what the company is for: Property Magnate, Insurance Titan, Community Builder, Resilience Architect, or all four at once (Mountainside Dynasty). Each has published targets; the board judges you on them in 2050. Change it in Headquarters.</div>
  <div class="card"><b>Headquarters and the board</b><br>HQ (key B) shows the portfolio, funding, insurance, risk and the board. Every January there is an annual review and one board resolution: hold cash, market, pay a dividend, fund the town's resilience fund or recapitalise the Mutual. Directors disagree, for reasons drawn from your numbers.</div>
  <div class="card"><b>The goal</b><br>Grow Harry's business (measured by net worth) <i>and</i> leave the town safer, insured and housed. The <b>Jindabyne Score</b> in the top bar combines both, out of 100 with a grade from A to E. In 2050 you get a final report card. Running short of cash is survivable; being overdrawn for six months while owing more than you own ends the company. <button class="btn sm" onclick="HSJ.goal()">Explain the score</button></div>
  <div class="card"><b>Jargon</b><br>Dotted-underlined words are jargon: hover for a plain-English meaning, click for more. Every number in the top bar works the same way. <button class="btn sm sec" onclick="HSJ.glossary()">Jargon buster</button></div>
  <div class="grid2"><div class="card"><b>Moving around</b><br>Drag to slide the map, scroll or pinch to zoom (on a trackpad two fingers slide it), Shift-drag (or Option, Ctrl, Cmd, or right-drag) to turn and tilt. Or W A S D to move, J L (or Q E) to turn, I K to tilt, + and − to zoom, and Space to click whatever is under the pointer. The buttons bottom right do the same. These are the same controls as the map of Australia. Click a glowing ring or a yellow tag to inspect a site.</div>
  <div class="card"><b>Time</b><br>The clock is paused until you start it. Use the arrows in the top bar or keys 1, 2, 3. Enter plays and pauses. "Next month" jumps ahead. The game pauses itself for warnings and catastrophes.</div>
  <div class="card"><b>Developing</b><br>Buy land, open the planner, choose what to build, how many, how well, and whether to sell or keep it. Liam prices the engineering, Ollie the build, Leila the finance.</div>
  <div class="card"><b>Insurance</b><br>The bank won't lend without insurance. Alex underwrites your plan; mitigation (BAL-29, defensible space, drainage) changes the modelled damage, and so the price.</div>
  <div class="card"><b>Catastrophes</b><br>Bushfires spread across the real terrain with the wind and slope. Heavy rain floods creek lines and destabilises steep cuttings. Hail and wind hit wide areas. Tim's report shows exactly what your policies paid and why.</div>
  <div class="card"><b>The Mutual</b><br>Later you can found your own insurer for the region: set prices, buy reinsurance each July, and keep it solvent through a one-in-two-hundred-year year.</div></div>
  <h3>Rhys's buttons</h3><p class="sub">What should I do? cycles through suggestions. Explain this lets you click any number. Show me where points to it. Why is this happening? explains the latest change. Recommend, Compare, Help me fix this, Show me the numbers and Do this for me do what they say. Leave me alone hides Rhys until you click his face.</p>`); }
function creditsModal() { A.modal('Credits and Data Sources', `<h3>Real data used for the landscape</h3><table class="t"><tr><th>What</th><th>Source</th><th>Licence</th></tr>
  <tr><td>Elevation (resampled to a 30 m grid, GDA94 / MGA zone 55)</td><td>Copernicus DEM GLO-30, tile S37 E148 (© DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA)</td><td>Copernicus DEM licence (free use with attribution)</td></tr>
  <tr><td>Satellite image on the terrain</td><td>Copernicus Sentinel-2 L2A, 4 March 2024 (contains modified Copernicus Sentinel data 2024), via the AWS Open Data sentinel-cogs bucket</td><td>Copernicus open data licence</td></tr>
  <tr><td>Land cover and tree cover</td><td>ESA WorldCover 10 m 2021 v200 (© ESA WorldCover project 2021, contains modified Copernicus Sentinel data)</td><td>CC BY 4.0</td></tr>
  <tr><td>Roads, building footprints, lake outline, place names</td><td>© OpenStreetMap contributors, distributed by the Overture Maps Foundation (release 2026-11-18)</td><td>ODbL 1.0</td></tr>
  <tr><td>Lake level</td><td>The flat water surface in the elevation model (about 906 m)</td><td>Derived</td></tr></table>
  <h3>Derived from that data</h3><p class="sub">Slope, aspect, lake views, drainage lines and height above drainage, distance to roads, fuel classes and site boundaries are computed from the layers above.</p>
  <h3>Simulated, not real</h3><p class="sub">Every insurer, premium, hazard score, catastrophe event, land price, construction cost, character and development site is fictional or a game estimate. Hazard maps are illustrative models built for the game. They are not hazard assessments, valuations or insurance advice, and nothing here describes any real property or owner. The 1 July reinsurance renewal is a game convention. Southern Alpine General, Meridian Risk, Summit Specialty and High Country Mutual are fictional companies with no connection to any real insurer.</p>
  <h3>Simplifications</h3><p class="sub">Bushfire spread runs on a 90 m grid with a simplified spread model. Flooding uses height above drainage and contributing area rather than hydraulic modelling. Landslip susceptibility uses gradient and drainage only (no geology). National park boundaries and zoning are not modelled.</p>
  <h3>Artwork</h3><p class="sub">Four atmospheric paintings supplied for Mountainside (alpine dawn, boardroom at twilight, alpine dusk, bushfire aftermath). They are illustrations, not pictures of real places or events in the game; the aftermath painting appears only with bushfire reports and never shows the modelled fire's footprint. Building pictures in the catalogue are renders of the game's own 3D models. Portraits are procedural.</p>
  <h3>Fonts</h3><p class="sub">Cinzel and Alegreya Sans (SIL Open Font Licence), loaded from Google Fonts when online, with system fonts as fallback.</p>
  <h3>The Alpine Chronicle</h3><p class="sub">A fictional newspaper written from events in your game. It reports no real news.</p>
  <h3>Made with</h3><p class="sub">Three.js (MIT licence). The radio plays Alpine Country, Will Turton's Kurrajong Downs score (made with Suno); inside OzBot it is the hub's radio. Wind, birds, building sites and effects are synthesised in the browser. Insurance, pricing and portfolio mechanics adapted from the earlier prototype Harbourline Mutual. Characters, portraits, story and code are original to this game.</p><p class="sub">Mountainside version ${VERSION}, based on High Stakes: Jindabyne 1.0.</p>`); }
function pauseMenu() { setSpeed(0); A.modal('Menu', `<div class="mlist" style="width:auto"><button class="btn" data-pm="hq">Headquarters</button><button class="btn sec" data-pm="amb">Our ambition</button><button class="btn sec" data-pm="news">The Alpine Chronicle</button><button class="btn sec" data-pm="goal">What's the point?</button><button class="btn sec" data-pm="card">Report card so far</button><button class="btn sec" data-pm="tour">Show me around the screen</button><button class="btn sec" data-pm="gloss">Jargon buster</button>${A.S?.link ? '' : '<button class="btn sec" data-pm="save">Save or load</button>'}<button class="btn sec" data-pm="set">Settings</button><button class="btn sec" data-pm="how">How to play</button><button class="btn sec" data-pm="data">Data sources</button>${A.S?.link ? '<button class="btn sec" data-pm="map">Back to the map of Australia</button>' : '<button class="btn sec" data-pm="main">Main menu</button>'}</div>`, m => $$('[data-pm]', m).forEach(b => b.onclick = () => { const k = b.dataset.pm; if (k === 'hq') { A.closeModal(); SC.hq(A); } if (k === 'amb') { A.closeModal(); SC.hq(A, 'ambition'); } if (k === 'news') { A.closeModal(); SC.chronicle(A); } if (k === 'goal') A.goal(); if (k === 'card') A.reportCard(); if (k === 'tour') { A.closeModal(); A.tour(); } if (k === 'gloss') A.glossary(); if (k === 'save') savesModal(); if (k === 'set') settingsModal(); if (k === 'how') howModal(); if (k === 'data') creditsModal(); if (k === 'main') { A.closeModal(); saveGame('auto', true); menu(); } if (k === 'map') { A.closeModal(); LINK && LINK.exit(); } })); }

// ----------------------------------------------------------- starting games ----
function newGame(o) {
  if (!A.ctx && A.whenLib) return A.whenLib(() => newGame(o)); /* the catastrophe library is still being built: the loading bar comes back until it is ready */
  const S = GM.newState(T, { mode: o.mode, guide: o.guide, seed: o.seed, chapter: o.chapter, scenario: o.scenario, scenName: o.scenName });
  GM.migrateV2(S);
  if (o.chapter && o.chapter > 1) { // jump-start: land and money you'd have by then
    const eq = Math.min(o.chapter, 13); S.unlocked.ch = eq; S.campaign.ch = o.chapter; if (o.chapter === 16) S.campaign.route = 'retrofit'; GM.post(S, 'dev', 2e6 + eq * 6e5, 'capital', 'Earlier profits (chapter start)'); GM.post(S, 'external', -(2e6 + eq * 6e5), '', '');
    if (o.chapter >= 9) S.campaign.flags.noCat = 0; if (o.chapter >= 10) S.campaign.flags.fireSeason = 1; /* a later start has already been through chapter 9's fire */ if (o.chapter >= 6) S.campaign.flags.workerGrant = 1; }
  if (o.mode !== 'campaign') S.campaign.flags.workerGrant = 1;
  GM.initMarket(S, A.ctx.G, A.ctx.lib);
  if (o.mutual) { GM.foundMutual(S, 6e6); }
  startGame(S, true);
}
function startGame(S, fresh) {
  A.S = S; A.ui = newUI(); A.ui.flags = S.uiFlags || {}; A.cache = {}; A.scorch = null; queue.length = 0; presenting = false;
  if (!fresh) { GM.priceMarket(S, A.ctx.G, A.ctx.lib); GM.marketStats(S); }
  GM.stats(S, T); for (const id of [...A.world.siteMarks.keys()]) A.world.removeSiteMark(id);
  A.world.colourTerrain(S.day, S.econ.snowQ?.q); A.world.syncProps(S); A.refreshPins(); A.setOverlay(null);
  GM.migrateV2(S); pending.length = 0; if (A.inScene) SC.closeScene(A); catBanner(null);
  $('#menu').classList.add('off'); A.world.setMenuFly(false, true); showChrome(true); A.closeModal(); A.closePanel(); setSpeed(0); refreshHUD(); renderRhys(true);
  if (S.mode === 'campaign' && S.campaign.ch === 14) landmarkStep(S, chapter(S));
  if (S.mode === 'campaign' && S.campaign.ch === 13) gapStep(S, chapter(S));
  AUDIO.setState({ mood: null, season: seasonOf(S.day).toLowerCase(), building: S.projects.some(p => p.stage === 'construction') ? 1 : 0 });
  if (A.polish) { A.polish.lastDay = -1; A.polish.wx = null; A.polish.daily(); A.polish.refreshGoal(); A.polish.visible(); }
  A.world.flyTo(262, 420, 9000, 0.8, 0.4, 2.5);
  if (fresh && S.mode === 'campaign') setTimeout(() => SC.ambitionPicker(A, () => beginAct(actOf(S), S.campaign.ch > 1 ? S.campaign.ch : 0), true), 900);
  else if (fresh) setTimeout(() => A.dialogue([['rhys', 'enthusiastic', `Welcome to ${S.scenName === 'Standard' ? 'the sandbox' : S.scenName}. Everything's unlocked. ${S.mutual ? 'The Mutual is already open for business. ' : ''}Pick an ambition if you'd like targets, or just build. Start the clock when you're ready.`]], () => SC.ambitionPicker(A, () => A.after(), false)), 1200);
}

// ------------------------------------------------------------------- input ----
function bindInput() {
  const keys = {};
  /* The camera: the same controls as every other OzBot map (render/oz-nav.js). Buttons bottom right. */
  const pad = document.createElement('div'); pad.id = 'navPad'; pad.setAttribute('role', 'group'); pad.setAttribute('aria-label', 'Camera controls'); $('#app').appendChild(pad);
  /* The pad never sits on a panel: it slides left of the open side panel, sits above the map legend, and lies under panels, dialogue and modals. */
  const st = document.createElement('style'); st.textContent = OZ_NAV_CSS + '#navPad.oz-nav{position:fixed;left:auto;right:16px;bottom:110px;z-index:5;transition:right .28s ease,bottom .2s ease}#navPad .oz-nav-help{left:auto;right:0}body.menu-open #navPad{display:none}#legend.on~#navPad.oz-nav{bottom:calc(94px + var(--legH,96px))}#panel.open~#navPad.oz-nav{right:calc(min(440px,100vw - 24px) + 22px)}@media (max-width:640px){#panel.open~#navPad.oz-nav{display:none}}@media (pointer:coarse){#navPad.oz-nav{display:none}}body.reduced #navPad.oz-nav{transition:none}'; document.head.appendChild(st);
  const W = A.world, camFree = () => !!A.S && $('#menu').classList.contains('off') && !A.inScene && !A.inDlg && !A.inHeli && !$('#modal').classList.contains('on') && !W.menuFly && !W.pathAnim;
  W.nav = ozNav({ THREE, controls: W.controls, camera: W.camera, dom: W.renderer.domElement, pad, keysOn: camFree, home: () => W.flyTo(262, 420, 9000, 0.8, 0.4, 2.5) });
  const padShow = () => { pad.style.display = A.S && $('#menu').classList.contains('off') && !A.inScene ? '' : 'none'; const lg = $('#legend'); if (lg.classList.contains('on')) $('#app').style.setProperty('--legH', lg.offsetHeight + 'px'); }; setInterval(padShow, 500); padShow();
  addEventListener('keydown', e => {
    if (e.target.matches('input,select,textarea')) return; const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); saveGame('1'); return; }
    if ($('#dlg').classList.contains('on') && (k === 'enter' || k === ' ')) { e.preventDefault(); $('#dnext')?.click(); return; }
    if (k === 'escape' && A.inScene) { const c = $('#scene [data-sclose]'); if (c) c.click(); return; }
    if (A.inScene) return;
    if (k === 'escape') { if (A.world.pathAnim) { A.world.pathAnim.t = A.world.pathAnim.dur; return; } if ($('#modal').classList.contains('on')) return A.closeModal(); if ($('#ovmenu').classList.contains('on')) return $('#ovmenu').classList.remove('on'); if (A.explainMode) { A.explainMode = false; document.body.style.cursor = ''; return; } return A.closePanel(); }
    if (!A.S || !$('#menu').classList.contains('off')) return;
    if ('wasdqe'.includes(k) && k.length === 1) return; /* the camera keys belong to oz-nav.js */
    /* Enter plays and pauses; Space clicks whatever is under the pointer (render/oz-nav.js, the same on every OzBot map) */
    if (k === 'enter' && !e.target.closest?.('button, a')) { e.preventDefault(); setSpeed(A.speed ? 0 : (A.lastSpeed || 1)); }
    if (['1', '2', '3'].includes(k)) setSpeed(+k); if (k === '0') setSpeed(0);
    const tg = { m: '#tMaps', f: '#tFin', o: '#tIns', c: '#tClaims', u: '#tMutual', b: '#tHQ', n: '#tNews', v: '#tCam' }[k]; if (tg) { const b = $(tg); if (b && !b.hidden) b.click(); }
    if (k === 'r') { A.ui.rhysMin = !A.ui.rhysMin; renderRhys(true); } if (k === 'h') howModal();
  });
  addEventListener('keyup', e => { keys[e.key.toLowerCase()] = 0; });
  // explanations: any element with data-g
  document.addEventListener('click', e => { const g = e.target.closest('[data-g]'); if (g && (A.explainMode || e.target.classList.contains('gq') || g.classList.contains('jg') || (g.classList.contains('stat') && g.id !== 'hudScore') || g.tagName === 'LABEL')) { e.preventDefault(); e.stopPropagation(); A.explainMode = false; document.body.style.cursor = ''; A.explain(g.dataset.g); return; }
    if (A.explainMode && !e.target.closest('#rhys')) { A.explainMode = false; document.body.style.cursor = ''; const p = A.ui.panel; const k = { plan: 'margin', finance: 'lvr', insurance: 'premium', claims: 'excess', mutual: 'solvency', region: 'gap' }[p] || 'eal'; A.explain(k); e.preventDefault(); e.stopPropagation(); } }, true);
  A.world.on('site', id => { audioInit(); A.sound('click'); A.openSite(id); });
  A.world.on('click', (g) => { if (!A.S) return; const S = A.S; const s = [...SITES, ...S.custom].find(s => Math.hypot(s.x - g.gx, s.y - g.gy) <= s.r + 1 && !(S.mode === 'campaign' && s.ch > S.unlocked.ch)); if (s) return A.openSite(s.id); landPopup(g); });
  setInterval(() => { const W = A.world; if (!A.S || !W.mouse || !A.ui.overlay || !A.ui.ovVals) { $('#tip').style.display = 'none'; return; } const g = W.pick(W.mouse); if (!g || g.water) { $('#tip').style.display = 'none'; return; } const o = OVERLAYS[A.ui.overlay], v = A.ui.ovVals[g.i];
    const tip = $('#tip'); tip.innerHTML = `<b>${o.name}</b><br>${o.fmt(v, g.i)}<br><small>${Math.round(T.elev[g.i])} m · ${T.slope[g.i].toFixed(0)}° · ${T.LC_NAME[T.lc[g.i]] || ''}</small>`; tip.style.display = 'block'; tip.style.left = Math.min(innerWidth - 270, W.mouse.clientX + 14) + 'px'; tip.style.top = (W.mouse.clientY + 14) + 'px'; }, 120);
}
function landPopup(g) {
  const S = A.S, i = g.i; if (g.water) return A.toast('That\'s Lake Jindabyne. Ollie says no.', 'info', 'ollie');
  const near = T.PLACES.reduce((b, p) => Math.hypot(p.x - g.gx, p.y - g.gy) < Math.hypot(b.x - g.gx, b.y - g.gy) ? p : b);
  const canSurvey = (S.mode !== 'campaign' || S.unlocked.ch >= 15) && S.custom.length < 8;
  A.modal('This patch of land', `${kv([['Elevation', Math.round(T.elev[i]) + ' m'], ['Slope', T.slope[i].toFixed(1) + '°', 'slope'], ['Faces', T.compass(T.aspect[i])], ['Land cover', T.LC_NAME[T.lc[i]]], ['Lake views', Math.round(T.view[i] * 16) + ' of 16 bearings'], ['Height above drainage', T.hand[i].toFixed(1) + ' m'], ['Nearest road', Math.round(T.droad[i]) + ' m'], ['Near', near.n]])}
    ${canSurvey ? '<button class="btn" id="srv">Survey it as a development site</button><p class="sub">Creates a fictional site of about 3 hectares here. Already-built areas cannot be chosen.</p>' : '<p class="sub">Choosing your own sites unlocks in the sandbox and in chapter 15.</p>'}`, m => {
    const b = $('#srv', m); if (b) b.onclick = () => { const s = { id: 'custom-' + S.nextId++, name: `Parcel near ${near.n}`, x: Math.floor(g.gx) + .5, y: Math.floor(g.gy) + .5, r: 3, cap: 14, ch: 1, who: 'You', pitch: 'A parcel you picked yourself.', types: ['house', 'townhouse', 'chalet', 'worker', 'apartments', 'lodge', 'shops'] };
      const a = T.analyseSite(s); if (a.existing > 6 || a.waterShare > 0.3) { A.toast('Too much of that is already built on or underwater. Try somewhere else.', 'warn', 'liam'); return; }
      S.custom.push(s); S.sites[s.id] = { owned: 0, survey: {} }; A.closeModal(); A.refreshPins(); A.openSite(s.id); }; });
}

// -------------------------------------------------------------------- loop ----
let last = performance.now(), accDays = 0, hudAt = 0, rhysAt = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; const S = A.S;
  if (S && !A.inDlg && !A.inHeli && !A.inScene && !presenting && $('#menu').classList.contains('off')) {
    if (A.speed) A.lastSpeed = A.speed; accDays += dt * SPEEDS[A.speed]; let n = 0;
    while (accDays >= 1 && n < 40) { accDays -= 1; n++; const o = stepOne(); if (o.held || o.events.length) { accDays = 0; break; } }
    if (n) { if (now - hudAt > 250) { hudAt = now; refreshHUD(); } if (n && now - rhysAt > 900) { rhysAt = now; renderRhys(); } }
  } else accDays = 0;
  if (S && now - rhysAt > 1500) { rhysAt = now; renderRhys(); campaignTick(); flushPending(); A.polish?.daily(); A.polish?.refreshGoal(); AUDIO.setState({ running: A.speed > 0 && !A.inScene ? 1 : 0, day: (A.world.night || 0) < 0.5 ? 1 : 0, lake: 0.012 + 0.03 * clamp(1 - A.world.camera.position.y / 9000, 0, 1) }); }
  A.world.frame(dt, S); requestAnimationFrame(loop); if (!A.frameAt) A.frameAt = [performance.now()]; else if (A.frameAt.length < 3) A.frameAt.push(performance.now()); /* for tests/e2e/polish_perf.cjs */
}

// ---------------------------------------------------------- inside the OzBot hub ----
// The hub's frame opened this page. Ask it for the company, play it, and hand each finished month back (see linked/bridge.js).
function linkStart() {
  $('#loading').classList.remove('off'); loadMsg('Waiting for the map of Australia…', 1);
  LINK = createBridge({ ctx: () => A.ctx, game: () => A.S, pause: () => setSpeed(0), resume: () => runTo(1), toast: (t, k) => A.toast(t, k, 'rhys'),
    start: (S) => { $('#loading').classList.add('off'); S.uiFlags = S.uiFlags || {}; const first = !S.uiFlags.linkIntro; S.uiFlags.linkIntro = 1; startGame(S);
      if (first) setTimeout(() => A.dialogue([['rhys', 'enthusiastic', "Welcome to Jindabyne. You're running Harry's company now. Everything's unlocked."], ['roxanne', 'neutral', "One difference from a game on its own: the cash rate, inflation, building costs, the dollar and the weather outlook all come from the map of Australia. When the Reserve Bank moves, our loans move with it."], ['rhys', 'neutral', "When a month ends here, the whole country moves on a month. If the map needs a decision first, I'll tell you. Start the clock when you're ready."]], () => A.after()), 900);
      else { // what the manager did while the player was on the map (playtest M17)
        const from = S.uiFlags.leftNote, away = from != null && S.day > (S.uiFlags.leftDay ?? S.day) ? S.notes.filter(n => n.id >= from).reverse() : [];
        if (away.length) setTimeout(() => A.modal('While you were away', `<p class="sub">The manager ran the company from ${dateStr(S.uiFlags.leftDay)} to ${dateStr(S.day)}. Cash is ${money(S.acc.dev.cash)} and net worth ${money(GM.devNetWorth(S))}.</p><table class="t">${away.slice(-14).map(n => `<tr><td style="white-space:nowrap;vertical-align:top">${dateStr(n.d)}</td><td>${n.who ? `<b>${esc(n.who)}:</b> ` : ''}${esc(n.t)}</td></tr>`).join('')}</table>${away.length > 14 ? `<p class="sub">And ${away.length - 14} earlier note${away.length - 14 > 1 ? 's' : ''}, in the notes list.</p>` : ''}`), 600);
        else A.toast(`Back in Jindabyne. It is ${dateStr(S.day)}.`, 'info', 'rhys'); } },
    rates: () => refreshHUD() });
  LINK.ready();
  // Opened with ?linked=1 but nobody answers: carry on as the ordinary game.
  setTimeout(() => { if (LINK && !LINK.live) { LINK = null; $('#loading').classList.add('off'); menu(); } }, 10000);
}

// -------------------------------------------------------------------- boot ----
async function boot() {
  try { window.__bootObs?.disconnect(); } catch (e) { } /* the web build's page showed the same loading screen while the files came down (tools/build-web.mjs) */
  if (document.getElementById('ldbar')) LD0 = 0.72;
  skeleton(); initPolish(A); loadMsg('Building the 3D landscape…', 0.05);
  /* The catastrophe library (some seconds of simulation) is built by a worker on another processor core while the
     landscape is built here, and the title screen no longer waits for it: the first picture comes as soon as the
     landscape exists. Starting a game before the library is ready brings the loading bar back until it is.
     (Round 1 measured this as slower, in software rendering only, where the worker competes with the renderer for
     the same cores. With a graphics card it does not.) Inside OzBot the old order stands: the hub starts the game. */
  let libDone = false; const libP = initLibrary().then(lib => { A.lib = lib; A.ctx = makeCtx(lib); libDone = true; return lib; });
  A.whenLib = go => { if (libDone) return go(); $('#loading').classList.remove('off'); loadMsg('Preparing the catastrophe model…'); libP.then(() => { $('#loading').classList.add('off'); go(); }); };
  await new Promise(r => setTimeout(r, 30));
  try { A.world = new World($('#view'), { quality: SET.quality, reducedMotion: SET.reduced }); A.world.camSpeed = SET.camSpeed; A.world.labelLayer = A.world.labelLayer || $('#labels'); }
  catch (e) { loadMsg('This browser could not start 3D graphics (WebGL). Try a recent Chrome, Edge, Firefox or Safari.', 1); console.error(e); return; }
  A.worldAt = performance.now();
  const show = () => { buildChrome(); bindInput(); installHelp(A); applyBody(); A.world.controls.addEventListener("start", () => { A.world.anim = null; }); if (SET.light) A.setLight(SET.light); $("#loading").classList.add("off"); requestAnimationFrame(loop); };
  if (!LINKED) { show(); menu(); }
  if (!libDone) loadMsg('Preparing the catastrophe model…', 0.12);
  await libP; loadMsg('Ready.', 1);
  A.ready = true; A.readyAt = performance.now(); /* for tests/e2e/polish_perf.cjs */
  if (LINKED) { show(); linkStart(); }
  A.world.on('thunder', () => A.sound('thunder'));
  setTimeout(() => A.world.lazyTextures(), 900); /* building photo textures arrive after the first frames */
  /* in the web build the paintings and portraits are files: fetch them quietly once the game is up, so the first dialogue does not wait for a face */
  setTimeout(() => { const urls = [...Object.values(ART).map(a => a.src), ...Object.values(PORTRAITS).flatMap(p => [p.face, p.card])].filter(u => u && !u.startsWith('data:')); let i = 0;
    const next = () => { if (i >= urls.length) return; const im = new Image(); im.onload = im.onerror = next; im.src = urls[i++]; }; next(); next(); }, 6000);
  setTimeout(() => { try { A.previews = renderPreviews(Object.keys(TYPES)); if (A.ui.panel === 'plan') A.render(); } catch (e) { console.warn('Catalogue previews unavailable', e); } }, 1500);
}
A.runTo = runTo; A.setSpeed = setSpeed; A.startChapter = startChapter; A.newGame = newGame; A.saveGame = saveGame; A.loadText = loadText;
A.test = { face, say }; // used by the browser tests to check portraits at their real sizes
boot();

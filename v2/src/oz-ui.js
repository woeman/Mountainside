// OzBot shared look and kit: one file every game in OzBot loads, so the hub, Kurrajong Downs, Bullwaddy Station and
// Mountainside share a look, a radio and a goal banner. Keep the copies identical: edit this one (hub/theme/oz-ui.js
// in woeman/ozbot), then run tools/sync-ui.sh. ES module (each game's bundler takes it in); it also sets window.OzUI so a framed game can reach the hub's radio.
//
//   OzUI.theme()                     inject the shared stylesheet once (tokens + .oz-* components). Safe to call twice.
//   OzUI.radio                       the one radio. Inside a game framed by the hub it is the HUB's radio (same site),
//                                    so music carries on when you open or leave a business. Standalone it is local.
//   OzUI.radio.configure({ stations })  set the stations (do it once, before mount). Ignored when the hub owns the radio.
//   OzUI.radio.mount(el?)            draw the radio widget into el (or a floating corner widget when el is omitted)
//   OzUI.radio.toggle() / next() / prev() / tune(stationId) / setVolume(0..1)
//   OzUI.radio.ambience(kind, level) weather sound bed under the music: "rain" | "storm" | "fire" | null, level 0..1.
//                                    The bed belongs to the radio: switched off, the radio is silent (bed too).
//   OzUI.radio.duck(on, ms = 400)    lower the music (cut-scenes, voice), easing over ms. OzUI.radio.active() -> true when it plays
//   OzUI.radio.mute(on)              hard silence without touching the saved settings (automated tests, a hidden tab)
//   OzUI.goal(el, { kicker, title, why })  big obvious goal banner. Returns { update({ value 0..1, label, status }) }
//                                    status: "ok" | "warn" | "bad" | "won" | "lost" colours the bar.
//   OzUI.season(month, south=true)   { name: "Summer", key: "summer", icon } for month 1..12 (southern hemisphere)
//   OzUI.inFrame()                   true when the hub frames this page
//
// Radio settings persist in localStorage "ozbot.radio.v1". Browsers block sound until the first click or key, so
// the radio starts on the first gesture if it was left on. Default: on, first station, volume 0.5.

const STORE = "ozbot.radio.v1";
const VERSION = 1;

// ------------------------------------------------------------------ the stylesheet
// Palette from the Commonwealth splash painting: eucalypt teal, deco gold, ochre, parchment, ink.
const CSS = `
:root{
  --oz-ink:#16201f; --oz-ink-2:#22302e; --oz-panel:rgba(18,30,29,.88); --oz-panel-solid:#14211f;
  --oz-line:rgba(214,178,98,.38); --oz-line-strong:#d6b262;
  --oz-gold:#d6b262; --oz-gold-hi:#f0d590; --oz-gold-lo:#9c7a35;
  --oz-teal:#2f6f68; --oz-teal-hi:#4d988e; --oz-ochre:#c0623a; --oz-ochre-hi:#de8458; --oz-gum:#8fae7d;
  --oz-cream:#f4ead2; --oz-cream-2:#d9ccb0; --oz-muted:#a59c88;
  --oz-ok:#7fbf6a; --oz-warn:#e3b04b; --oz-bad:#d9573f; --oz-won:#f0d590;
  --oz-r:10px; --oz-r-sm:6px; --oz-shadow:0 10px 30px rgba(0,0,0,.45), 0 1px 0 rgba(255,255,255,.04) inset;
  --oz-font-display:"Cinzel","Trajan Pro","Iowan Old Style",Georgia,serif;
  --oz-font:"Alegreya Sans","Avenir Next","Segoe UI",system-ui,sans-serif;
  --oz-ease:cubic-bezier(.2,.7,.2,1);
}
.oz-panel{background:var(--oz-panel);color:var(--oz-cream);border:1px solid var(--oz-line);border-radius:var(--oz-r);
  box-shadow:var(--oz-shadow);backdrop-filter:blur(8px) saturate(1.1);-webkit-backdrop-filter:blur(8px) saturate(1.1);font-family:var(--oz-font)}
.oz-deco{position:relative}
.oz-deco::before,.oz-deco::after{content:"";position:absolute;width:14px;height:14px;border:1.5px solid var(--oz-gold);pointer-events:none;opacity:.8}
.oz-deco::before{top:5px;left:5px;border-right:0;border-bottom:0}
.oz-deco::after{bottom:5px;right:5px;border-left:0;border-top:0}
.oz-h{font-family:var(--oz-font-display);letter-spacing:.06em;color:var(--oz-gold-hi);font-weight:700;margin:0}
.oz-kicker{font:600 11px/1.2 var(--oz-font);letter-spacing:.16em;text-transform:uppercase;color:var(--oz-gold)}
.oz-muted{color:var(--oz-muted)}
.oz-btn{font:600 14px/1 var(--oz-font);color:var(--oz-cream);background:linear-gradient(#2a3a37,#1d2a28);border:1px solid var(--oz-line);
  border-radius:var(--oz-r-sm);padding:8px 14px;cursor:pointer;transition:background .15s,border-color .15s,transform .08s;}
.oz-btn:hover{border-color:var(--oz-gold);background:linear-gradient(#33463f,#22322f)}
.oz-btn:active{transform:translateY(1px)}
.oz-btn:focus-visible{outline:2px solid var(--oz-gold-hi);outline-offset:2px}
.oz-btn--primary{color:#1b160a;background:linear-gradient(var(--oz-gold-hi),var(--oz-gold));border-color:var(--oz-gold-hi)}
.oz-btn--primary:hover{background:linear-gradient(#f7e2a8,var(--oz-gold-hi))}
.oz-btn--ghost{background:transparent}
.oz-btn--icon{padding:6px 8px;min-width:32px}
.oz-chip{display:inline-flex;align-items:center;gap:6px;font:600 12px/1 var(--oz-font);padding:4px 9px;border-radius:999px;
  background:rgba(214,178,98,.12);border:1px solid var(--oz-line);color:var(--oz-cream)}
.oz-meter{height:8px;border-radius:999px;background:rgba(255,255,255,.08);overflow:hidden;border:1px solid rgba(214,178,98,.25)}
.oz-meter>i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--oz-teal-hi),var(--oz-gold));transition:width .6s var(--oz-ease)}
.oz-meter[data-status=warn]>i{background:linear-gradient(90deg,#b8862c,var(--oz-warn))}
.oz-meter[data-status=bad]>i,.oz-meter[data-status=lost]>i{background:linear-gradient(90deg,#8e2f20,var(--oz-bad))}
.oz-meter[data-status=won]>i{background:linear-gradient(90deg,var(--oz-gold),var(--oz-won))}
.oz-goal{display:flex;align-items:center;gap:14px;padding:10px 16px 10px 14px;max-width:min(640px,calc(100vw - 32px))}
.oz-goal__icon{flex:none;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-size:18px;
  background:radial-gradient(circle at 35% 30%,var(--oz-gold-hi),var(--oz-gold-lo));color:#1b160a;box-shadow:0 0 0 2px rgba(214,178,98,.25)}
.oz-goal__body{flex:1;min-width:0}
.oz-goal__title{font:700 16px/1.2 var(--oz-font-display);letter-spacing:.04em;color:var(--oz-cream);margin:2px 0 6px}
.oz-goal__why{font:400 12.5px/1.35 var(--oz-font);color:var(--oz-cream-2);margin:6px 0 0}
.oz-goal__label{font:600 12px/1 var(--oz-font);color:var(--oz-gold-hi);white-space:nowrap}
.oz-goal__row{display:flex;align-items:center;gap:10px}.oz-goal__row .oz-meter{flex:1}
.oz-goal.is-collapsed .oz-goal__why{display:none}
.oz-radio{display:flex;align-items:center;gap:8px;padding:6px 8px 6px 10px;font-family:var(--oz-font);color:var(--oz-cream);user-select:none}
.oz-radio--float{position:fixed;right:14px;bottom:14px;z-index:9000}
.oz-radio__dial{display:flex;flex-direction:column;min-width:0;max-width:190px;cursor:pointer}
.oz-radio__station{font:700 11px/1.1 var(--oz-font);letter-spacing:.14em;text-transform:uppercase;color:var(--oz-gold)}
.oz-radio__track{font:500 12.5px/1.25 var(--oz-font);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--oz-cream)}
.oz-radio__eq{display:flex;gap:2px;align-items:flex-end;height:14px;width:16px}
.oz-radio__eq i{flex:1;background:var(--oz-gold);height:100%;border-radius:1px;transform:scaleY(.3);transform-origin:50% 100%}
.oz-radio.is-on .oz-radio__eq i{animation:oz-eq 1s ease-in-out infinite}
.oz-radio.is-on .oz-radio__eq i:nth-child(2){animation-delay:-.35s}.oz-radio.is-on .oz-radio__eq i:nth-child(3){animation-delay:-.7s}
@keyframes oz-eq{0%,100%{transform:scaleY(.25)}50%{transform:scaleY(1)}}
.oz-radio input[type=range]{width:64px;accent-color:var(--oz-gold)}
.oz-radio .oz-btn--icon{padding:4px 7px;min-width:28px;font-size:13px}
.oz-radio__menu{position:absolute;bottom:calc(100% + 6px);right:0;min-width:230px;padding:6px}
.oz-radio__menu button{display:block;width:100%;text-align:left;background:none;border:0;color:var(--oz-cream);padding:7px 10px;border-radius:6px;cursor:pointer;font:500 13px/1.25 var(--oz-font)}
.oz-radio__menu button:hover,.oz-radio__menu button[aria-current=true]{background:rgba(214,178,98,.15)}
.oz-radio__menu small{display:block;color:var(--oz-muted);font-size:11.5px}
@media (prefers-reduced-motion:reduce){.oz-radio.is-on .oz-radio__eq i{animation:none;transform:scaleY(.7)}.oz-meter>i{transition:none}}
`;

function theme() {
  if (typeof document === "undefined" || document.getElementById("oz-theme")) return;
  const s = document.createElement("style"); s.id = "oz-theme"; s.textContent = CSS;
  (document.head || document.documentElement).prepend(s);   // first, so each game's own CSS can still win
}

const SEASONS = [
  { key: "summer", name: "Summer", icon: "☀" }, { key: "autumn", name: "Autumn", icon: "🍂" },
  { key: "winter", name: "Winter", icon: "❄" }, { key: "spring", name: "Spring", icon: "🌼" },
];
/** month 1..12. Southern hemisphere: Dec-Feb summer, Mar-May autumn, Jun-Aug winter, Sep-Nov spring. */
function season(month, south = true) {
  const m = ((Math.round(month) - 1) % 12 + 12) % 12;      // 0 = Jan
  let i = Math.floor(((m + 1) % 12) / 3);                     // Dec,Jan,Feb -> 0
  if (!south) i = (i + 2) % 4;
  return SEASONS[i];
}

function inFrame() { try { return typeof window !== "undefined" && window.parent && window.parent !== window; } catch (e) { return false; } }
function parentUI() { try { return inFrame() && window.parent.OzUI && window.parent.OzUI.radio && window.parent.OzUI.radio.isHub ? window.parent.OzUI : null; } catch (e) { return null; } }

// ------------------------------------------------------------------ the radio
class Radio {
  constructor() {
    this.stations = []; this.isHub = false; this.listeners = new Set(); this.widgets = new Set();
    const saved = read();
    this.on = saved.on !== false; this.stationId = saved.station || null; this.volume = saved.volume ?? 0.5;
    this.idx = saved.idx || 0; this.ducked = false; this.started = false; this.failures = 0;
    this.amb = { kind: null, level: 0, el: null, cur: null };
    if (typeof Audio === "undefined") return;
    this.el = new Audio(); this.el.preload = "none";
    this.el.addEventListener("ended", () => this.next());
    this.el.addEventListener("error", () => { if (++this.failures < 6) setTimeout(() => this.next(), 300); else this.failures = 0; });
    this.el.addEventListener("playing", () => { this.failures = 0; this._emit(); });
    const gesture = () => { this.wake(); removeEventListener("pointerdown", gesture, true); removeEventListener("keydown", gesture, true); };
    addEventListener("pointerdown", gesture, true); addEventListener("keydown", gesture, true);
  }
  /** the first click or key anywhere (a framed game calls this on the hub's radio for its own clicks) */
  wake() { if (this.started) return; this.started = true; if (this.on) this._play(); this._ambApply(); }
  configure({ stations, hub = false } = {}) {
    if (stations) this.stations = stations.filter((s) => s.tracks && s.tracks.length);
    if (hub) this.isHub = true;
    if (!this.station()) { this.stationId = this.stations[0] ? this.stations[0].id : null; this.idx = 0; }
    this._emit(); return this;
  }
  station() { return this.stations.find((s) => s.id === this.stationId) || null; }
  track() { const s = this.station(); return s ? s.tracks[((this.idx % s.tracks.length) + s.tracks.length) % s.tracks.length] : null; }
  active() { return !!(this.on && this.el && !this.el.paused); }
  _vol() { return Math.max(0, Math.min(1, this.volume * (this.ducked ? 0.25 : 1))); }
  _play() {
    const t = this.track(); if (!t || !this.el) return;
    const url = new URL(t.src, document.baseURI).href;
    if (this.el.src !== url) this.el.src = url;
    if (!this._rampT) this.el.volume = this._vol();
    if (!this.started || this.muted) return; // wait for the first click or key; a muted radio loads nothing
    const p = this.el.play(); if (p && p.catch) p.catch(() => {});
    this._emit();
  }
  toggle(force) { this.on = force === undefined ? !this.on : !!force; if (this.on) this._play(); else if (this.el) this.el.pause(); this._ambApply(); this._save(); this._emit(); }
  next() { this.idx++; if (this.on) this._play(); this._save(); this._emit(); }
  prev() { this.idx = Math.max(0, this.idx - 1); if (this.on) this._play(); this._save(); this._emit(); }
  tune(id) { if (!this.stations.some((s) => s.id === id)) return; this.stationId = id; this.idx = Math.floor(Math.random() * 1000); this.on = true; this._play(); this._save(); this._emit(); }
  setVolume(v) { this.volume = Math.max(0, Math.min(1, +v)); this._ramp(0); this._ambApply(); this._save(); this._emit(); }
  duck(on, ms = 400) { on = !!on; if (on === this.ducked) return; this.ducked = on; this._ramp(ms); }
  /** Ease the music's volume to where it should be now (ms = 0: at once). A timer, not a frame callback, so it also finishes in a hidden tab. */
  _ramp(ms) {
    if (this._rampT) { clearInterval(this._rampT); this._rampT = null; }
    if (!this.el) return;
    const to = this._vol(), from = this.el.volume, t0 = Date.now();
    if (!(ms > 0) || this.el.paused || Math.abs(to - from) < 0.005) { this.el.volume = to; return; }
    this._rampT = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / ms), e = k * k * (3 - 2 * k);
      this.el.volume = Math.max(0, Math.min(1, from + (to - from) * e));
      if (k >= 1) { clearInterval(this._rampT); this._rampT = null; }
    }, 25);
  }
  /** Hard silence (music and weather bed) that is not saved: for automated tests and the like. */
  mute(on = true) { this.muted = !!on; if (this.el) this.el.muted = this.muted; if (this.amb.el) this.amb.el.muted = this.muted; }
  /** kind: "rain" | "storm" | "fire" | null. The bed needs `ambience` sources set in configure({ ambience }). */
  ambience(kind, level = 1) { this.amb.kind = kind; this.amb.level = Math.max(0, Math.min(1, level)); this._ambApply(); }
  setAmbienceSources(map) { this.ambSrc = map; this._ambApply(); }
  _ambApply() {
    if (!this.ambSrc || typeof Audio === "undefined") return;
    const src = this.amb.kind && this.ambSrc[this.amb.kind];
    if (!this.amb.el) { this.amb.el = new Audio(); this.amb.el.loop = true; this.amb.el.muted = !!this.muted; }
    const a = this.amb.el;
    if (!src || this.amb.level <= 0.01 || !this.started || this.muted || !this.on) { a.pause(); return; }   // radio off: no bed either
    const url = new URL(src, document.baseURI).href;
    if (a.src !== url) a.src = url;
    a.volume = Math.min(1, 0.6 * this.amb.level * Math.max(0.35, this.volume));
    const p = a.play(); if (p && p.catch) p.catch(() => {});
  }
  _save() { try { localStorage.setItem(STORE, JSON.stringify({ v: VERSION, on: this.on, station: this.stationId, volume: this.volume, idx: this.idx })); } catch (e) {} }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit() { for (const fn of this.listeners) { try { fn(this); } catch (e) { this.listeners.delete(fn); } } }
  mount(el) { return mountRadio(this, el); }
}
function read() { try { return JSON.parse(localStorage.getItem(STORE) || "{}") || {}; } catch (e) { return {}; } }

function mountRadio(radio, host) {
  theme();
  const doc = host ? host.ownerDocument : document;
  const box = doc.createElement("div");
  box.className = "oz-radio oz-panel" + (host ? "" : " oz-radio--float");
  box.setAttribute("role", "group"); box.setAttribute("aria-label", "Radio");
  box.innerHTML = `
    <button class="oz-btn oz-btn--icon oz-btn--ghost" data-a="power" title="Radio on or off" aria-pressed="false">⏻</button>
    <span class="oz-radio__eq" aria-hidden="true"><i></i><i></i><i></i></span>
    <div class="oz-radio__dial" data-a="menu" title="Change station"><span class="oz-radio__station"></span><span class="oz-radio__track"></span></div>
    <button class="oz-btn oz-btn--icon oz-btn--ghost" data-a="next" title="Next track">⏭</button>
    <input type="range" min="0" max="1" step="0.05" data-a="vol" aria-label="Radio volume" title="Volume">`;
  box.style.position = host ? "relative" : "";
  (host || doc.body).appendChild(box);
  const q = (s) => box.querySelector(s);
  let menu = null;
  function closeMenu() { if (menu) { menu.remove(); menu = null; } }
  function openMenu() {
    closeMenu(); menu = doc.createElement("div"); menu.className = "oz-radio__menu oz-panel";
    for (const s of radio.stations) {
      const b = doc.createElement("button"); b.setAttribute("aria-current", String(s.id === radio.stationId && radio.on));
      b.innerHTML = `${s.name}<small>${s.blurb || ""}</small>`; b.onclick = (e) => { e.stopPropagation(); radio.tune(s.id); closeMenu(); };
      menu.appendChild(b);
    }
    const off = doc.createElement("button"); off.textContent = "Turn the radio off"; off.onclick = (e) => { e.stopPropagation(); radio.toggle(false); closeMenu(); };
    menu.appendChild(off); box.appendChild(menu);
  }
  box.addEventListener("click", (e) => {
    const a = e.target.closest("[data-a]"); if (!a) return;
    e.stopPropagation();
    if (a.dataset.a === "power") radio.toggle();
    else if (a.dataset.a === "next") radio.next();
    else if (a.dataset.a === "menu") (menu ? closeMenu() : openMenu());
  });
  // keep the game's own key and pointer handlers (Space clicks, WASD) off the radio
  box.addEventListener("pointerdown", (e) => e.stopPropagation());
  box.addEventListener("keydown", (e) => e.stopPropagation());
  q("[data-a=vol]").addEventListener("input", (e) => radio.setVolume(e.target.value));
  doc.addEventListener("pointerdown", (e) => { if (menu && !box.contains(e.target)) closeMenu(); });
  function render() {
    const s = radio.station(), t = radio.track();
    box.classList.toggle("is-on", radio.on && !!t);
    q("[data-a=power]").setAttribute("aria-pressed", String(radio.on));
    q(".oz-radio__station").textContent = radio.on ? (s ? s.name : "No stations") : "Radio off";
    q(".oz-radio__track").textContent = radio.on ? (t ? t.title : "") : "Click to tune in";
    q("[data-a=vol]").value = radio.volume;
  }
  const off = radio.onChange(render); render();
  return { el: box, destroy() { off(); closeMenu(); box.remove(); } };
}

// ------------------------------------------------------------------ the goal banner
function goal(host, { kicker = "Your goal", title = "", why = "", icon = "★", collapsible = true } = {}) {
  theme();
  const doc = host.ownerDocument || document;
  const box = doc.createElement("div");
  box.className = "oz-goal oz-panel oz-deco"; box.setAttribute("role", "status");
  box.innerHTML = `<div class="oz-goal__icon" aria-hidden="true"></div>
    <div class="oz-goal__body"><div class="oz-kicker"></div><div class="oz-goal__title"></div>
    <div class="oz-goal__row"><div class="oz-meter"><i></i></div><span class="oz-goal__label"></span></div>
    <p class="oz-goal__why"></p></div>`;
  const q = (s) => box.querySelector(s);
  q(".oz-goal__icon").textContent = icon; q(".oz-kicker").textContent = kicker; q(".oz-goal__title").textContent = title; q(".oz-goal__why").textContent = why;
  if (collapsible) { box.style.cursor = "pointer"; box.title = "Click to show or hide the details"; box.addEventListener("click", () => box.classList.toggle("is-collapsed")); }
  host.appendChild(box);
  return {
    el: box,
    set({ kicker: k, title: t, why: w, icon: i } = {}) { if (k != null) q(".oz-kicker").textContent = k; if (t != null) q(".oz-goal__title").textContent = t; if (w != null) q(".oz-goal__why").textContent = w; if (i != null) q(".oz-goal__icon").textContent = i; },
    update({ value = 0, label = "", status = "ok" } = {}) {
      q(".oz-meter>i").style.width = `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
      q(".oz-meter").dataset.status = status; q(".oz-goal__label").textContent = label;
    },
    destroy() { box.remove(); },
  };
}

// ------------------------------------------------------------------ export
const parent = typeof window !== "undefined" ? parentUI() : null;
const radio = parent ? parent.radio : new Radio();
if (parent && typeof addEventListener !== "undefined") {   // a click inside the framed game also counts as the first gesture
  const g = () => { try { radio.wake(); } catch (e) {} removeEventListener("pointerdown", g, true); removeEventListener("keydown", g, true); };
  addEventListener("pointerdown", g, true); addEventListener("keydown", g, true);
}
export const OzUI = { version: VERSION, theme, radio, goal, season, inFrame, Radio, framedByHub: !!parent };
if (typeof window !== "undefined" && !window.OzUI) window.OzUI = OzUI;
export default OzUI;

// OzBot camera controls: one set of map controls for every map in the game. The hub's map (map/src/camera.js)
// follows the same rules with its own camera; the farm, the NT station and Mountainside each keep a copy of
// this file (js/oz-nav.js or src/render/oz-nav.js) wrapped around their three.js OrbitControls / MapControls.
// Keep the copies identical: edit this one, then copy it over (tools/sync-nav.sh in woeman/ozbot).
//
//   Drag ............................ move the map
//   Shift, Option, Ctrl or Cmd + drag  turn and tilt (right-drag too, for a mouse)
//   Trackpad: two-finger scroll ..... move the map;  pinch: zoom;  Shift + two-finger scroll: turn and tilt
//   Mouse wheel ..................... zoom
//   Touch: one finger moves, two fingers pinch to zoom and twist to turn
//   W A S D ......................... move the map
//   Left / Right arrows, Q / E ...... turn
//   Up arrow ........................ tilt toward the horizon;  Down arrow: look straight down
//   + / - ........................... zoom
//   Buttons (bottom left) ........... turn, tilt, zoom, face north, home view, help
//   (▲ and the Up arrow tip the view toward the horizon, the same as the hub's map)
//
// No right-click is needed anywhere, so a Mac trackpad does everything.
//
// Usage:  const nav = ozNav({ THREE, controls, camera, dom, home, keysOn, pad, panScale });  then nav.update(dt) every frame.
//   controls  OrbitControls or MapControls (three r150+)
//   dom       the canvas the controls listen on
//   home      () => void, puts the camera back to the game's starting view (the ⌂ button and the H key are not used:
//             games keep their own letter shortcuts; only the button homes)
//   keysOn    () => boolean, false while a dialog, a text box, a flight or a walk has the keys
//   pad       an element to put the on-screen buttons in, or null for no buttons
//   panScale  how far a keyboard press moves the map, as a share of the camera's distance per second (default 0.9)
export const OZ_NAV_VERSION = 1;

export function ozNav({ THREE, controls, camera, dom, home = null, keysOn = () => true, pad = null, panScale = 0.9 }) {
  const C = controls, keys = new Set(), hold = { yaw: 0, tilt: 0, zoom: 0 };
  C.screenSpacePanning = false;
  C.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  C.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
  if (C.keys) C.keys = { LEFT: '', UP: '', RIGHT: '', BOTTOM: '' }; // the arrows turn and tilt here, not pan
  // Any modifier + drag turns the map (OrbitControls itself only knows Shift, Ctrl and Cmd).
  const pick = e => { C.mouseButtons.LEFT = (e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN; };
  dom.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) { pick(e); if (e.altKey) e.preventDefault(); } }, true);
  dom.addEventListener('contextmenu', e => e.preventDefault());

  // ---- moving the camera by hand (keys, buttons, trackpad) ----
  const off = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const sph = new THREE.Spherical();
  function turn(dYaw, dTilt) {
    off.copy(camera.position).sub(C.target); sph.setFromVector3(off);
    sph.theta += dYaw;
    sph.phi = Math.max(C.minPolarAngle ?? 0, Math.min(C.maxPolarAngle ?? Math.PI, sph.phi + dTilt));
    sph.makeSafe(); off.setFromSpherical(sph); camera.position.copy(C.target).add(off); camera.lookAt(C.target);
  }
  function zoom(f) {
    off.copy(camera.position).sub(C.target); const r = off.length();
    const nr = Math.max(C.minDistance ?? 0, Math.min(C.maxDistance ?? Infinity, r * f));
    off.multiplyScalar(nr / r); camera.position.copy(C.target).add(off);
  }
  // Move along the ground: x to the camera's right, z away from the camera, in world units.
  const fwd = new THREE.Vector3(), right = new THREE.Vector3();
  function pan(x, z) {
    fwd.copy(C.target).sub(camera.position); fwd.y = 0; if (fwd.lengthSq() < 1e-9) fwd.set(0, 0, -1); fwd.normalize();
    right.crossVectors(fwd, up).normalize();
    const d = right.multiplyScalar(x).addScaledVector(fwd, z);
    C.target.add(d); camera.position.add(d);
  }
  const dist = () => camera.position.distanceTo(C.target);

  // ---- trackpad: two-finger scroll moves the map, pinch (ctrl + wheel) zooms; a mouse wheel zooms ----
  const isTrackpad = e => {
    if (e.deltaMode !== 0) return false;
    if (e.deltaX !== 0) return true;
    if (typeof e.wheelDeltaY === 'number' && e.wheelDeltaY !== 0) return e.wheelDeltaY !== -3 * e.deltaY ? false : Math.abs(e.wheelDeltaY) % 120 !== 0 || Math.abs(e.deltaY) < 40;
    return Math.abs(e.deltaY) < 40;
  };
  // Capture on the window so this runs before the controls' own wheel handler.
  window.addEventListener('wheel', e => {
    if (e.target !== dom || !C.enabled || e.ctrlKey || !isTrackpad(e)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.shiftKey || e.altKey) { turn(-e.deltaX * 0.004, -e.deltaY * 0.003); return; }
    const k = dist() * 0.0011; pan(e.deltaX * k, -e.deltaY * k);
  }, { capture: true, passive: false });
  // Safari's trackpad rotate gesture turns the map (pinch is already ctrl + wheel there).
  let g0 = null;
  dom.addEventListener('gesturestart', e => { e.preventDefault(); g0 = e.rotation || 0; });
  dom.addEventListener('gesturechange', e => { e.preventDefault(); if (g0 === null || !C.enabled) return; const r = e.rotation || 0; turn(-(r - g0) * Math.PI / 180, 0); g0 = r; });
  dom.addEventListener('gestureend', e => { e.preventDefault(); g0 = null; });

  // ---- keys ----
  const typing = e => e.target && e.target.matches && e.target.matches('input, textarea, select, [contenteditable="true"]');
  const MAP = { w: 1, a: 1, s: 1, d: 1, q: 1, e: 1, arrowleft: 1, arrowright: 1, arrowup: 1, arrowdown: 1, '+': 1, '=': 1, '-': 1, '_': 1 };
  addEventListener('keydown', e => {
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase(); if (!MAP[k] || !keysOn()) return;
    // Arrows only when no button or list in the page has the focus (they move through menus there).
    if (k.startsWith('arrow')) { const a = document.activeElement; if (a && a !== document.body && a !== dom && !a.contains?.(dom) && a.tagName !== 'CANVAS') return; e.preventDefault(); }
    keys.add(k);
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', () => keys.clear());

  // ---- on-screen buttons: the same pad as the hub's map ----
  if (pad) {
    pad.classList.add('oz-nav');
    const B = [['↺', 'Turn left (← or Q)', 'yaw', 1], ['▲', 'Tilt toward the horizon (↑)', 'tilt', 1], ['↻', 'Turn right (→ or E)', 'yaw', -1],
      ['−', 'Zoom out (−)', 'zoom', -1], ['N', 'Face north', 'north', 0], ['+', 'Zoom in (+)', 'zoom', 1],
      ['⌂', 'Home view', 'home', 0], ['▼', 'Look straight down (↓)', 'tilt', -1], ['?', 'How to move the map', 'help', 0]];
    const help = document.createElement('div'); help.className = 'oz-nav-help'; help.hidden = true; help.innerHTML = OZ_NAV_HELP;
    for (const [t, title, kind, dir] of B) {
      const b = document.createElement('button'); b.type = 'button';
      b.textContent = t; b.title = title; b.setAttribute('aria-label', title);
      let rep = null;
      const stop = () => { clearTimeout(rep); rep = null; hold.yaw = hold.tilt = hold.zoom = 0; };
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        if (kind === 'north') { off.copy(camera.position).sub(C.target); sph.setFromVector3(off); turn(-sph.theta, 0); return; }
        if (kind === 'home') { if (home) home(); return; }
        if (kind === 'help') { help.hidden = !help.hidden; return; }
        if (kind === 'yaw') turn(dir * Math.PI / 8, 0); else if (kind === 'tilt') turn(0, dir * 0.12); else zoom(dir > 0 ? 0.75 : 1 / 0.75);
        rep = setTimeout(() => { hold[kind] = dir; }, 350);
      });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop);
      b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.dispatchEvent(new PointerEvent('pointerdown')); setTimeout(stop, 0); } });
      pad.appendChild(b);
    }
    pad.appendChild(help);
  }

  return {
    keys, turn, zoom, pan,
    // Call once a frame, before controls.update().
    update(dt) {
      if (!C.enabled || !keysOn()) { if (keys.size) keys.clear(); }
      dt = Math.min(dt || 0, 0.1);
      let mx = 0, mz = 0;
      if (keys.has('w')) mz += 1; if (keys.has('s')) mz -= 1;
      if (keys.has('a')) mx -= 1; if (keys.has('d')) mx += 1;
      if (mx || mz) { const sp = dist() * panScale * dt; pan(mx * sp, mz * sp); }
      let yaw = hold.yaw * 1.2, tilt = hold.tilt * 0.8;
      if (keys.has('arrowleft') || keys.has('q')) yaw += 1.2;
      if (keys.has('arrowright') || keys.has('e')) yaw -= 1.2;
      if (keys.has('arrowup')) tilt += 0.8;
      if (keys.has('arrowdown')) tilt -= 0.8;
      if (yaw || tilt) turn(yaw * dt, tilt * dt);
      let z = hold.zoom;
      if (keys.has('+') || keys.has('=')) z += 1;
      if (keys.has('-') || keys.has('_')) z -= 1;
      if (z) zoom(Math.exp(-z * dt * 1.5));
      return !!(mx || mz || yaw || tilt || z);
    },
  };
}

export const OZ_NAV_HELP = '<b>Drag</b> to move the map. <b>Scroll</b> or <b>pinch</b> to zoom (on a trackpad, two fingers move the map).<br>'
  + '<b>Shift + drag</b> (or Option, Ctrl, Cmd) to turn and tilt.<br><b>W A S D</b> move · <b>← →</b> turn · <b>↑ ↓</b> tilt · <b>+ −</b> zoom';

// The buttons' look, the same as the hub's map pad. Games pass their own colours through CSS variables if they want (--oz-nav-bg and so on).
export const OZ_NAV_CSS = `
.oz-nav{position:absolute;left:12px;bottom:12px;padding:8px;display:grid;grid-template-columns:repeat(3,36px);gap:5px;z-index:30;user-select:none;-webkit-user-select:none;
  background:var(--oz-nav-panel,rgba(74,20,26,.94));border:1px solid var(--oz-nav-edge,rgba(201,166,91,.6));border-radius:10px}
.oz-nav button{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:7px;cursor:pointer;touch-action:none;
  font:600 15px/1 "Alegreya Sans","Segoe UI",system-ui,sans-serif;color:var(--oz-nav-ink,#f6ead0);background:rgba(246,234,208,.08);border:1px solid var(--oz-nav-edge,rgba(201,166,91,.6))}
.oz-nav button:hover{background:rgba(246,234,208,.2)}
.oz-nav button:active{background:var(--oz-nav-accent,#c9a65b);color:#2a1d12}
.oz-nav button:focus-visible{outline:2px solid var(--oz-nav-accent,#c9a65b);outline-offset:1px}
.oz-nav-help{position:absolute;left:0;bottom:calc(100% + 8px);width:300px;padding:10px 12px;border-radius:10px;font:14px/1.45 "Alegreya Sans","Segoe UI",system-ui,sans-serif;
  color:var(--oz-nav-ink,#f6ead0);background:var(--oz-nav-panel,rgba(74,20,26,.94));border:1px solid var(--oz-nav-edge,rgba(201,166,91,.6))}
.oz-nav-help[hidden]{display:none}
`;

// Native ground cover over all the open country: snow-grass tussocks, alpine heath, tea-tree, Billy buttons and
// snow daisies, and loose granite, so the land reads as plants and stone at every zoom instead of a soft texture.
// Species are the Monaro and Snowy Mountains ones: Poa tussock on the open hills and paddocks; heath shrubs
// (Epacris, Oxylobium, Bossiaea) thickening with height; tea-tree and Kunzea thickets along the forest edges and
// gullies below about 1,400 m; granite floaters through the grass, more on steep and bare ground. Nothing from
// the dry outback (no saltbush).
//
// Like the 3D grass (grass.js), everything is placed on the GPU: each layer is a fixed set of instances covering a
// square that repeats across the world, centred on the camera, so plants are anchored to the ground, cost nothing
// on the CPU, and the density can be very high. Each instance finds its ground height exactly on the terrain's
// triangles and asks the 10 m ground material map (ground.js) what grows there, so plants keep off water, roads,
// buildings, the estate's works, crops and farm yards. Three size classes, each with a model fitted to the
// distance it is seen from: small plants and stones close to the camera, shrubs out to a kilometre or so, and
// big shrub thickets several kilometres out, which is what breaks up the ground at the usual playing zoom.
// Display only; the simulation never reads it.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from '../geo/terrain.js';
import { makeRng } from '../core/util.js';
import { lump } from './scatter.js';

// ---- geometry: unit-size models, y up from 0. Attributes: position, normal, color (shading), sw (sway weight) ----
function attrs(g, colour, sway) {
  const P = g.attributes.position, n = P.count, col = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), c = colour(x, y, z, i); col.set(c, i * 3); s[i] = sway(x, y, z); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('sw', new THREE.BufferAttribute(s, 1)); if (g.attributes.uv) g.deleteAttribute('uv'); return g;
}
// a lumpy foliage mass; normals lean away from (cx, cy, cz) so a whole bush lights as one soft mass
function blob(r, x, y, z, seed, detail, flat, centre, soft = 0.55) {
  let g = new THREE.IcosahedronGeometry(r, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const vx = P.getX(i), vy = P.getY(i), vz = P.getZ(i), k = 1 + 0.3 * lump(vx / r, vy / r, vz / r, seed); P.setXYZ(i, vx * k, vy * k * flat, vz * k); }
  g.translate(x, y, z); g.computeVertexNormals(); const N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) { const dx = P.getX(i) - centre[0], dy = (P.getY(i) - centre[1]) * 1.2, dz = P.getZ(i) - centre[2], L = Math.hypot(dx, dy, dz) || 1;
    const nx = N.getX(i) * (1 - soft) + dx / L * soft, ny = N.getY(i) * (1 - soft) + dy / L * soft + 0.15, nz = N.getZ(i) * (1 - soft) + dz / L * soft, l2 = Math.hypot(nx, ny, nz) || 1; N.setXYZ(i, nx / l2, ny / l2, nz / l2); }
  return g;
}
const shade = (y0, y1) => (x, y) => { const k = 0.55 + 0.5 * Math.min(1, Math.max(0, (y - y0) / (y1 - y0))); return [k, k, k * 0.95]; };
const merged = gs => { if (gs.some(g => !g.index)) gs = gs.map(g => g.index ? g.toNonIndexed() : g); const m = mergeGeometries(gs, false); gs.forEach(g => g.dispose()); return m; };

// snow-grass tussock: a fountain of long, arching blades (two segments each) from a tight base
function tussockGeo(n, seed) {
  const r = makeRng(seed).next, pos = [], nor = [], col = [], sw = [], idx = [];
  for (let k = 0; k < n; k++) { const a = (k / n) * 6.283 + r() * 0.7, rad = r() * 0.12, bx = Math.cos(a) * rad, bz = Math.sin(a) * rad, ca = Math.cos(a), sa = Math.sin(a);
    const h = 0.55 + r() * 0.45, out = 0.25 + r() * 0.35, w = 0.035 + r() * 0.02, px = -sa * w, pz = ca * w, dark = 0.55 + r() * 0.25, b0 = pos.length / 3;
    // base left/right, middle left/right, drooping tip
    const mx = bx + ca * out * 0.45, mz = bz + sa * out * 0.45, my = h * 0.72, tx = bx + ca * out, tz = bz + sa * out, ty = h * (0.55 + r() * 0.3);
    pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, mx - px * 0.7, my, mz - pz * 0.7, mx + px * 0.7, my, mz + pz * 0.7, tx, ty, tz);
    for (let j = 0; j < 5; j++) { const t = [0, 0, 0.7, 0.7, 1][j]; nor.push(ca * 0.35, 1, sa * 0.35); const c = dark + (1.25 - dark) * t; col.push(c, c, c * 0.92); sw.push(t * t); }
    idx.push(b0, b0 + 1, b0 + 3, b0, b0 + 3, b0 + 2, b0 + 2, b0 + 3, b0 + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('sw', new THREE.Float32BufferAttribute(sw, 1)); g.setIndex(idx); g.normalizeNormals?.(); return g;
}
// heath shrub: a low rounded dome of several foliage masses
function heathGeo(lumps, detail, seed) {
  const r = makeRng(seed).next, c = [0, 0.32, 0], gs = [];
  gs.push(blob(0.3, 0, 0.3, 0, seed, detail, 0.75, c));
  for (let k = 0; k < lumps - 1; k++) { const a = k / (lumps - 1) * 6.283 + r() * 0.6, d = 0.18 + r() * 0.12; gs.push(blob(0.2 + r() * 0.08, Math.cos(a) * d, 0.18 + r() * 0.14, Math.sin(a) * d, seed + k * 1.9, detail, 0.7, c)); }
  return attrs(merged(gs), shade(0, 0.6), (x, y) => y * 0.6);
}
// tea-tree: a few thin grey stems carrying upright, open, elongated foliage masses
function teaTreeGeo(lumps, detail, stems, seed) {
  const r = makeRng(seed).next, c = [0, 0.6, 0], fol = [], st = [];
  for (let k = 0; k < stems; k++) { const a = k / stems * 6.283 + r(), lx = Math.cos(a) * 0.12, lz = Math.sin(a) * 0.12, L = 0.55;
    const g = new THREE.CylinderGeometry(0.008, 0.016, L, 3, 1, true); g.translate(0, L / 2, 0); g.rotateZ(-lx * 1.2); g.rotateX(lz * 1.2); st.push(g); }
  for (let k = 0; k < lumps; k++) { const a = k / lumps * 6.283 + r() * 0.8, d = k ? 0.1 + r() * 0.1 : 0; fol.push(blob(0.17 + r() * 0.06, Math.cos(a) * d, 0.5 + r() * 0.32, Math.sin(a) * d, seed + k * 2.3, detail, 1.45, c, 0.5)); }
  const crown = attrs(merged(fol), shade(0.25, 0.95), (x, y) => y); if (!st.length) return crown;
  const stem = merged(st.map(g => { g.deleteAttribute('uv'); return g; }));
  return merged([attrs(stem, () => [0.42, 0.38, 0.33], (x, y) => y * 0.3), crown]);
}
// a shrub patch for the far thickets: several low bushes of different sizes spread over a unit circle, so one
// instance reads as a clump of scrub (not one giant bush) from a kilometre or two away
function patchGeo(n, seed, tall) {
  const r = makeRng(seed).next, gs = [];
  for (let k = 0; k < n; k++) { const a = r() * 6.283, d = k ? 0.15 + Math.sqrt(r()) * 0.32 : 0, rad = (k ? 0.08 + r() * 0.08 : 0.15) * (tall ? 0.85 : 1), x = Math.cos(a) * d, z = Math.sin(a) * d;
    gs.push(blob(rad, x, rad * (tall ? 1.1 : 0.7), z, seed + k * 1.7, 0, tall ? 1.35 : 0.72, [x, 0, z], 0.6)); }
  return attrs(merged(gs), shade(0, tall ? 0.35 : 0.25), (x, y) => y);
}
// a small granite stone, half buried, with pale lichen on top
function stoneGeo(detail, seed) {
  let g = new THREE.IcosahedronGeometry(0.5, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const k = 1 + 0.22 * lump(x * 2, y * 2, z * 2, seed); x *= k * 1.2; z *= k; y = y * k * 0.6; if (y < -0.1) y = -0.1; P.setXYZ(i, x, y + 0.1, z); }
  g.computeVertexNormals();
  return attrs(g, (x, y, z) => { const li = Math.max(0, lump(x * 9, y * 9, z * 9, seed + 7)) * Math.min(1, y * 4), d = 0.7 + y * 0.8; return [d * (1 + li * 0.5), d * (1 + li * 0.5), d * (1 + li * 0.2)]; }, () => 0);
}
// wildflowers: a loose patch of Billy buttons (yellow drumsticks) and snow daisies (white), each a stalk and a head
function flowerGeo(n, seed) {
  const r = makeRng(seed).next, gs = [];
  for (let k = 0; k < n; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.5, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.22 + r() * 0.25, yel = r() < 0.55;
    const s = new THREE.CylinderGeometry(0.006, 0.01, h, 3, 1, true); s.translate(x, h / 2, z); s.deleteAttribute('uv');
    const head = yel ? new THREE.OctahedronGeometry(0.035, 0) : new THREE.CylinderGeometry(0.05, 0.03, 0.02, 6); head.translate(x, h, z); head.deleteAttribute('uv');
    gs.push(attrs(s, () => [0.09, 0.13, 0.05], (X, Y) => Y * 2), attrs(head, () => yel ? [0.95, 0.68, 0.06] : [1.1, 1.1, 1.0], () => 1)); }
  return merged(gs);
}

// ---- species: where each grows (GLSL from mw: pasture, tussock, bare soil, forest floor; elev m; slope rise/run;
// pad: 1 in a grazing paddock), how big, and its colour (sat: the satellite colour under it; v: per-plant random)
const SP = {
  tussock: { want: 'mw.g * 1.5 + mw.r * 0.75 - mw.b * 0.8 - mw.a * 0.6', paddock: 0.8, size: [0.7, 1.5], sink: 0.02, wind: 1, side: true,
    colour: 'mix(sat * vec3(1.15, 1.2, 0.85), mix(vec3(0.17, 0.2, 0.07), vec3(0.4, 0.32, 0.14), smoothstep(0.2, 0.6, mw.g / max(mw.r + mw.g, 0.01))), 0.5) * (0.8 + 0.45 * v)' },
  flowers: { want: '(mw.g * 0.9 + mw.r * 0.45 - mw.b - mw.a) * uFlower', paddock: 0.35, size: [0.8, 1.3], sink: 0, wind: 1.4, side: true, colour: 'vec3(1.0)' },
  stone: { want: 'mw.g * 0.32 + mw.r * 0.2 + mw.b * 1.1 + smoothstep(0.18, 0.5, slope) * 0.8 + smoothstep(1500.0, 1800.0, elev) * 0.3 - mw.a * 0.3', paddock: 0.9, size: [0.25, 1.4], sink: 0.12, wind: 0,
    colour: 'vec3(0.2, 0.195, 0.18) * (0.75 + 0.5 * v)' },
  heath: { want: '(mw.g * 0.75 + mw.r * 0.22 + mw.b * 0.35 + mw.a * 0.35) * (0.45 + 0.75 * smoothstep(1050.0, 1450.0, elev)) + smoothstep(0.2, 0.45, slope) * 0.2', paddock: 0.4, size: [0.8, 2.4], sink: 0.08, wind: 0.5,
    colour: 'mix(sat * 0.75, mix(vec3(0.045, 0.07, 0.028), vec3(0.075, 0.085, 0.05), smoothstep(1300.0, 1700.0, elev)), 0.62) * (0.75 + 0.5 * v)' },
  teatree: { want: '(mw.a * 1.1 + mw.g * 0.4 + mw.r * 0.2) * (1.0 - smoothstep(1250.0, 1500.0, elev)) * (0.6 + 0.4 * smoothstep(0.05, 0.25, slope))', paddock: 0.35, size: [1.6, 4.2], sink: 0.05, wind: 0.7,
    colour: 'mix(sat * 0.7, vec3(0.055, 0.068, 0.04), 0.6) * (0.75 + 0.5 * v)' },
};
// flowering through the year (Jan..Dec): heath and tea-tree from October, Billy buttons and daisies into summer
const BLOOM = [0.7, 0.4, 0.1, 0, 0, 0, 0, 0, 0.05, 0.35, 0.85, 1];

export class Shrubs {
  constructor(world) {
    this.world = world; const q = world.q, g = world.grass; this.layers = [];
    if (!g || !g.u) return;
    const k = { low: 0.35, mid: 0.6, medium: 0.6, high: 1 }[q] ?? 0.6, lowQ = q === 'low';
    this.u = { uHgt: g.u.uHgt, uMask: g.u.uMask, uMat: g.u.uMat, uImg: g.u.uImg, uFarm: g.u.uFarm, uGrid: g.u.uGrid, uTime: { value: 0 }, uWind: { value: 1 }, uFlower: { value: 0.6 },
      uElev: { value: new THREE.Vector2(world.wy(1000) - world.wy(900), world.wy(T.LAKE)) } };
    this.u.uElev.value.x /= 100;
    // [species, geometry, instances (high), tile size m, size scale, camera distance it shows to, centre: 0 near the camera, 1 on the target]
    const L = [];
    if (!lowQ) L.push(['tussock', tussockGeo(14, 5), 20000, 320, 1, 1000, 0], ['flowers', flowerGeo(5, 8), 6000, 240, 1, 600, 0], ['stone', stoneGeo(0, 2.1), 7000, 320, 1, 1000, 0]);
    L.push(['heath', heathGeo(3, 0, 3.3), 22000, 1500, 1, 2600, 1], ['teatree', teaTreeGeo(3, 0, 1, 4.4), 13000, 1500, 1, 2600, 1],
      // thickets: the same plants grown into clumps several metres across, out to a few kilometres (no stems: too
      // far away to see, and every triangle here is drawn tens of thousands of times)
      ['heath', patchGeo(4, 7.7, false), 15000, 6400, 14, 16000, 2], ['teatree', patchGeo(3, 9.1, true), 8000, 6400, 9, 16000, 2]);
    this.layers = L.map(([sp, geo, n, S, scale, maxD, centre], li) => this.layer(sp, geo, Math.round(n * k), S, scale, maxD, centre, li));
  }
  layer(spName, base, n, S, scale, maxD, centre, li) {
    const sp = SP[spName], g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const [key, a] of Object.entries(base.attributes)) g.setAttribute(key, a);
    const r = makeRng(1300 + li * 17).next, ia = new Float32Array(n * 4), side = Math.ceil(Math.sqrt(n)), cell = S / side;
    const ord = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [ord[i], ord[j]] = [ord[j], ord[i]]; }
    // shuffled, so drawing only the first part of the list thins the layer evenly (see update)
    for (let i = 0; i < n; i++) { const c = ord[i]; ia[i * 4] = (c % side + r()) * cell; ia[i * 4 + 1] = (((c / side) | 0) + r()) * cell; ia[i * 4 + 2] = r(); ia[i * 4 + 3] = r(); }
    g.setAttribute('inst', new THREE.InstancedBufferAttribute(ia, 4)); g.instanceCount = n;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: sp.side ? THREE.DoubleSide : THREE.FrontSide });
    const U = { ...this.u, uCam: { value: new THREE.Vector3() }, uS: { value: S }, uSc: { value: scale }, uFade: { value: 0 } };
    const big = scale > 4, drape = centre === 2, leafK = spName === 'heath' ? 7.0 / scale : 5.0 / scale, flowerC = spName === 'teatree' ? 'vec3(0.95, 0.93, 0.88)' : 'vec3(0.95, 0.8, 0.85)';
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 inst; attribute float sw; uniform sampler2D uHgt; uniform sampler2D uMask; uniform sampler2D uMat; uniform sampler2D uImg; uniform sampler2D uFarm;
        uniform vec3 uCam; uniform float uTime; uniform float uWind; uniform float uFade; uniform float uFlower; uniform vec4 uGrid; uniform float uS; uniform float uSc; uniform vec2 uElev;
        varying vec3 vSCol; varying vec3 vWP; varying float vFl;
        float hAt(ivec2 c) { return texelFetch(uHgt, clamp(c, ivec2(0), ivec2(int(uGrid.x) - 1, int(uGrid.y) - 1)), 0).r; }
        float groundY(vec2 wp) { vec2 g = wp / uGrid.z + uGrid.xy * 0.5 - 0.5; vec2 c = floor(g), f = g - c; ivec2 i = ivec2(c);
          float ha = hAt(i), hb = hAt(i + ivec2(0, 1)), hc = hAt(i + ivec2(1, 1)), hd = hAt(i + ivec2(1, 0));
          return f.x + f.y < 1.0 ? ha + (hd - ha) * f.x + (hb - ha) * f.y : hc + (hb - hc) * (1.0 - f.x) + (hd - hc) * (1.0 - f.y); }`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec2 base = uCam.xz + mod(inst.xy - uCam.xz + 0.5 * uS, uS) - 0.5 * uS;
        vec2 mapUv = (base / uGrid.z + uGrid.xy * 0.5) / uGrid.xy;
        vec4 mw = texture2D(uMat, mapUv); float blocked = texture2D(uMask, mapUv).r;
        float gy = groundY(base), elev = gy / uElev.x + 900.0;
        float slope = length(vec2(groundY(base + vec2(15.0, 0.0)) - gy, groundY(base + vec2(0.0, 15.0)) - gy)) / (uElev.x * 15.0);
        int fid = int(texture2D(uFarm, mapUv).r * 255.0 / 20.0 + 0.5);
        float want = (${sp.want}) * (fid >= 2 ? 0.0 : fid == 1 ? ${sp.paddock.toFixed(2)} : 1.0) - blocked * 3.0;
        if (gy < uElev.y + 0.8 || mapUv.x < 0.0 || mapUv.y < 0.0 || mapUv.x > 1.0 || mapUv.y > 1.0) want = -1.0;
        float dC = length(base - uCam.xz), R = 0.5 * uS, edge = 1.0 - smoothstep(R * 0.45, R * 0.97, dC);
        float alive = step(inst.z, clamp(want, 0.0, 1.0) * edge) * uFade;
        float v = inst.w;
        float sc = uSc * mix(${sp.size[0].toFixed(2)}, ${sp.size[1].toFixed(2)}, v * v) * alive * mix(0.55, 1.0, edge);
        float ang = inst.z * 53.0 + inst.w * 17.0, ca = cos(ang), sa = sin(ang);
        objectNormal.xz = mat2(ca, -sa, sa, ca) * objectNormal.xz;`)
        .replace('#include <begin_vertex>', `
        vec3 p = position; p.xz = mat2(ca, -sa, sa, ca) * p.xz; p.y *= 0.85 + 0.35 * fract(inst.w * 7.31 + inst.z * 3.7);
        float swy = sin(uTime * 1.5 + base.x * 0.06 + base.y * 0.045 + v * 6.0) * 0.05 + sin(uTime * 0.55 + base.x * 0.011 + base.y * 0.007) * 0.05;
        p.xz += vec2(swy, swy * 0.6) * sw * uWind * ${sp.wind.toFixed(2)} / max(uSc, 1.0);
        vec3 transformed = vec3(base.x, gy - ${sp.sink.toFixed(2)} * sc, base.y) + p * sc;
        ${drape ? '// a patch is wide: each bush in it sits on the ground under itself\n        transformed.y += groundY(transformed.xz) - gy;' : ''}
        vWP = transformed; vFl = sw * uFlower;
        vec3 sat = texture2D(uImg, vec2(mapUv.x, 1.0 - mapUv.y)).rgb;
        vSCol = ${sp.colour};`)
        .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(transformed, 1.0); gl_Position = projectionMatrix * mvPosition;')
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(transformed, 1.0);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSCol; varying vec3 vWP; varying float vFl;')
        .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= vSCol;
        ${spName === 'heath' || spName === 'teatree' ? `{ // leafy grain and, in season, flowers; both fade out with distance before they could shimmer
          float dd = length(vWP - cameraPosition), nearK = 1.0 - smoothstep(${big ? '120.0, 520.0' : '50.0, 260.0'}, dd);
          float hh = fract(sin(dot(floor(vWP * ${leafK.toFixed(2)}), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          diffuseColor.rgb *= mix(1.0, 0.6 + 0.75 * hh, nearK * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, ${flowerC} * 0.55, step(0.93, hh) * nearK * vFl); }` : ''}`); };
    m.customProgramCacheKey = () => `shrub-${spName}-${big ? 1 : 0}`;
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.visible = false; this.world.scene.add(mesh);
    return { mesh, U, maxD, centre, n, g, S };
  }
  setMonth(m) { if (this.u) this.u.uFlower.value = BLOOM[m] ?? 0; }
  update(cam, tgt, t, windK = 1) {
    if (!this.u) return; const ready = !!this.u.uMat.value, d = cam.distanceTo(tgt); this.u.uTime.value = t; this.u.uWind.value = windK;
    const dx = tgt.x - cam.x, dz = tgt.z - cam.z, L = Math.hypot(dx, dz) || 1, k = Math.min(L, 25 + d * 0.1);
    for (const Ly of this.layers) { const fade = ready ? 1 - Math.min(1, Math.max(0, (d - Ly.maxD * 0.75) / (Ly.maxD * 0.25))) : 0; Ly.U.uFade.value = fade; Ly.mesh.visible = fade > 0.01 && !this.hidden;
      if (!Ly.centre) Ly.U.uCam.value.set(cam.x + dx / L * k, 0, cam.z + dz / L * k);
      else { // centred ahead of the target: a tilted view sees much more ground beyond it than behind the camera
        const ahead = Ly.centre === 2 ? Math.min(Ly.S * 0.22, L * 0.6) : 0; Ly.U.uCam.value.set(tgt.x + dx / L * ahead, 0, tgt.z + dz / L * ahead); }
      // the thickets are only needed in full once the shrubs have gone; close in, a third of them is plenty
      if (Ly.centre === 2) Ly.g.instanceCount = Math.round(Ly.n * Math.min(1, Math.max(0.3, (d - 400) / 1400))); }
  }
  setVisible(v) { this.hidden = !v; if (!v) this.layers.forEach(l => l.mesh.visible = false); }
  get count() { return this.layers.reduce((s, l) => s + l.n, 0); }
}

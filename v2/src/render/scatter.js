// Level-of-detail instanced scatter for things that stand up out of the ground in their tens or hundreds of
// thousands: trees and rocks. Display only; the simulation never reads it.
//
// Instances are grouped into square chunks of the map. Each chunk keeps one set of per-instance attributes on
// the GPU (position + size, rotation + hashes + shape, colour) shared by up to three meshes, one per level of
// detail: a detailed model close to the camera, a simple one in the middle distance and a very cheap one far
// away. Which level draws an instance is decided per instance in the vertex shader from its distance to the
// camera, with a little per-instance jitter, so levels hand over tree by tree instead of chunk by chunk and
// nothing pops. Far away, instances are thinned out gradually (the survivors grow a little to keep the same
// cover) and then fade out completely where the terrain texture takes over. On the CPU we only switch whole
// chunks on and off when they are entirely outside a level's distance band, so the per-frame cost is tiny.
import * as THREE from 'three';

// GLSL injected into a MeshStandardMaterial (and its shadow depth material) for one level of detail.
// iP: world x, y, z, size   iQ: rotation (rad), level hash, thinning hash, shape   iC: linear colour
// uBand: x = start distance, y = end distance, z = jitter width; uThin: x = thinning start, y = fade-out start,
// z = fade-out end, w = fraction left at the fade-out start. uWind: x = time, y = strength. uCam: main camera.
// the season for every scatter (set by World.setSeason): x autumn colour, y bare branches, z blossom and fresh leaf
export const SEASON_U = { value: new THREE.Vector4(0, 0, 0, 0) };
function inject(sh, o, depth) {
  sh.uniforms.uSeason = SEASON_U; sh.uniforms.uBand = o.uBand; sh.uniforms.uThin = o.uThin; sh.uniforms.uCam = o.uCam; sh.uniforms.uWind = o.uWind;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 iP; attribute vec4 iQ; attribute vec3 iC; attribute vec2 tp; varying float vPart;
    uniform vec3 uBand; uniform vec4 uThin; uniform vec3 uCam; uniform vec2 uWind; uniform vec4 uSeason;
    ${o.vertexHead || ''}`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
    { float sN = sin(iQ.x), cN = cos(iQ.x); ${o.morphNormal || ''}
      objectNormal = vec3(cN * objectNormal.x + sN * objectNormal.z, objectNormal.y, -sN * objectNormal.x + cN * objectNormal.z); }`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
    {
      float sRot = sin(iQ.x), cRot = cos(iQ.x); vPart = tp.x;
      float dCam = distance(iP.xyz, uCam);
      float dj = dCam + (iQ.y - 0.5) * uBand.z;
      float keep = step(${o.bandStart || 'uBand.x'}, dj) * (1.0 - step(uBand.y, dj));
      // thinning with distance: the fraction kept falls from 1 to uThin.w, then to 0 across the fade-out
      float frac = mix(1.0, uThin.w, smoothstep(uThin.x, uThin.y, dCam)) * (1.0 - smoothstep(uThin.y, uThin.z, dCam));
      keep *= step(iQ.z, frac);
      float grow = inversesqrt(max(min(frac, 1.0), uThin.w));
      vec3 p = transformed;
      ${o.morph || ''}
      p *= iP.w * keep * (uThin.w < 1.0 ? grow : 1.0);
      ${o.wind ? `p.xz += vec2(sin(uWind.x * 1.3 + iP.x * 0.05 + iP.z * 0.03), cos(uWind.x * 1.1 + iP.z * 0.05)) * uWind.y * tp.y * tp.y * iP.w * 0.012;` : ''}
      transformed = vec3(cRot * p.x + sRot * p.z, p.y, -sRot * p.x + cRot * p.z) + iP.xyz;
    }`);
  if (!depth) sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
    ${o.colour || 'vColor.rgb *= iC;'}`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart;');
  // foliage texture only on the crown: trunks and limbs stay solid
  sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'vec4 preMap = diffuseColor;\n#include <map_fragment>\n#ifdef USE_MAP\nif (vPart < 0.5) diffuseColor = vec4(preMap.rgb, 1.0);\n#endif');
  if (o.fragment) sh.fragmentShader = o.fragment(sh.fragmentShader, depth);
}

export class Scatter {
  // opts: chunk (world metres), levels: [{ geo, near, far, shadow, dynamic, only: [shapes], glsl: { morph, colour, bandStart } }], material: {...MeshStandardMaterial options},
  // thin: [start, fadeStart, fadeEnd, keepFrac], jitter (m), wind (bool), morph/colour/vertexHead (GLSL), key
  constructor(scene, opts) {
    this.scene = scene; this.o = opts; this.chunks = new Map(); this.uCam = { value: new THREE.Vector3() }; this.uWind = { value: new THREE.Vector2(0, opts.wind ? 1 : 0) };
    this.uThin = { value: new THREE.Vector4(...opts.thin) };
    this.levels = opts.levels.map((L, li) => {
      const uBand = { value: new THREE.Vector3(L.near, L.far, opts.jitter || 0) }, u = { uBand, uThin: this.uThin, uCam: this.uCam, uWind: this.uWind, ...opts, ...(L.glsl || {}) };
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...opts.material, ...(L.material || {}) });
      // levels whose injected code is the same share one compiled program (three.js adds the material's own switches
      // to this key), so more rings of detail do not mean more shaders to compile before the first picture
      const sig = v => { const t = [v.morph, v.colour, v.bandStart, v.vertexHead, v.morphNormal, v.wind ? 1 : 0, v.fragment ? 'f' + li : ''].join('|'); let h = 0; for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
      m.onBeforeCompile = sh => inject(sh, u, false); m.customProgramCacheKey = () => `scatter-${opts.key}-${sig(u)}`;
      // a level may cast its shadow with a cheaper stand-in model (shadowGeo, see shadowProxy): the shadow map cannot
      // show the difference, and the shadow pass then draws a fraction of the triangles
      let dm = null; if (L.shadow) { const sm = L.shadowGeo ? L.shadowMaterial || {} : L.material || {}, ud = L.shadowGlsl ? { ...u, ...L.shadowGlsl } : u;
        dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: sm.map || null, alphaTest: sm.alphaTest || 0 }); dm.onBeforeCompile = sh => inject(sh, ud, true); dm.customProgramCacheKey = () => `scatter-d-${opts.key}-${sig(ud)}`; }
      return { pad: 60, ...L, mat: m, depthMat: dm, uBand };
    });
  }
  // add a chunk's instances. data: Float32Array stride 11: x y z size rot hashL hashT shape r g b
  addChunk(key, data, n) {
    if (!n) return; const P = new Float32Array(n * 4), Q = new Float32Array(n * 4), C = new Float32Array(n * 3);
    // instances are stored in order of their thinning hash, so a far chunk can draw only the first part of its
    // list: exactly the instances the shader would keep at that distance (see update)
    const ord = new Uint32Array(n); for (let i = 0; i < n; i++) ord[i] = i; ord.sort((a, b) => data[a * 11 + 6] - data[b * 11 + 6]);
    let cx = 0, cz = 0, cy = 0; for (let i = 0; i < n; i++) { const o = ord[i] * 11; P.set(data.subarray(o, o + 4), i * 4); Q.set(data.subarray(o + 4, o + 8), i * 4); C.set(data.subarray(o + 8, o + 11), i * 3); cx += data[o]; cy += data[o + 1]; cz += data[o + 2]; }
    cx /= n; cy /= n; cz /= n; let r = 0, maxS = 0; for (let i = 0; i < n; i++) { const o = i * 11; r = Math.max(r, Math.hypot(data[o] - cx, data[o + 1] - cy, data[o + 2] - cz)); maxS = Math.max(maxS, data[o + 3]); }
    const aP = new THREE.InstancedBufferAttribute(P, 4), aQ = new THREE.InstancedBufferAttribute(Q, 4), aC = new THREE.InstancedBufferAttribute(C, 3);
    const centre = new THREE.Vector3(cx, cy, cz), radius = r + maxS * 2.5, sphere = new THREE.Sphere(centre, radius);
    // static levels get one mesh per chunk; dynamic levels are gathered into one shared mesh (see refill)
    const meshes = this.levels.map(L => { if (L.dynamic) return null; const g = this.instGeo(L.geo, aP, aQ, aC, n); g.boundingSphere = sphere; return this.levelMesh(L, g); });
    this.chunks.set(key, { centre, radius, sphere, n, aP, aQ, aC, meshes });
  }
  instGeo(base, aP, aQ, aC, n) { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a);
    g.setAttribute('iP', aP); g.setAttribute('iQ', aQ); g.setAttribute('iC', aC); g.instanceCount = n; return g; }
  levelMesh(L, g) { const m = new THREE.Mesh(g, L.mat); m.castShadow = !!L.shadow && !L.shadowGeo; m.receiveShadow = true; if (L.depthMat) m.customDepthMaterial = L.depthMat; m.matrixAutoUpdate = false; m.visible = false; this.scene.add(m); return m; }
  // gather the instances that may fall in a dynamic level's band into its shared buffers. Only those are drawn,
  // so the detailed models never run the vertex shader for the thousands of trees further away.
  refill(L, cam) {
    if (!L.mesh) { const cap = L.dynamic, aP = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), aQ = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), aC = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      [aP, aQ, aC].forEach(a => a.setUsage(THREE.DynamicDrawUsage)); const g = this.instGeo(L.geo, aP, aQ, aC, 0); L.mesh = this.levelMesh(L, g); L.mesh.frustumCulled = false; L.cap = cap;
      if (L.shadow && L.shadowGeo) this.shadowProxy(L, aP, aQ, aC); }
    const g = L.mesh.geometry, P = g.attributes.iP.array, Q = g.attributes.iQ.array, C = g.attributes.iC.array, j = (this.o.jitter || 0) * 0.5 + L.pad, lo = Math.max(0, L.near - j), hi = Math.min(L.far, this.uThin.value.z) + j, lo2 = lo * lo, hi2 = hi * hi;
    let n = 0; const x = cam.x, y = cam.y, z = cam.z;
    for (const c of this.chunks.values()) { const d = c.centre.distanceTo(cam); if (d - c.radius > hi || d + c.radius < lo) continue; const cP = c.aP.array, cQ = c.aQ.array, cC = c.aC.array;
      for (let i = 0; i < c.n && n < L.cap; i++) { const o = i * 4, dx = cP[o] - x, dy = cP[o + 1] - y, dz = cP[o + 2] - z, dd = dx * dx + dy * dy + dz * dz; if (dd < lo2 || dd > hi2 || !cP[o + 3]) continue;
        if (L.only && !L.only.includes(Math.floor(cQ[o + 3] + 0.001))) continue; // a level that draws only some shapes (e.g. one tree species)
        const k = n * 4; P[k] = cP[o]; P[k + 1] = cP[o + 1]; P[k + 2] = cP[o + 2]; P[k + 3] = cP[o + 3]; Q[k] = cQ[o]; Q[k + 1] = cQ[o + 1]; Q[k + 2] = cQ[o + 2]; Q[k + 3] = cQ[o + 3]; C[n * 3] = cC[i * 3]; C[n * 3 + 1] = cC[i * 3 + 1]; C[n * 3 + 2] = cC[i * 3 + 2]; n++; } }
    g.instanceCount = n; for (const k of ['iP', 'iQ', 'iC']) { const a = g.attributes[k]; a.clearUpdateRanges?.(); a.addUpdateRange?.(0, n * a.itemSize); a.needsUpdate = true; }
    L.at = cam.clone(); L.mesh.visible = !this.hidden && n > 0; L.dirty = false; this.stats = { ...(this.stats || {}), ['dyn' + L.near]: n };
  }
  // The stand-in that casts a dynamic level's shadow: the same instances with a cheaper model. It has no instances
  // except while the shadow map is drawn, so the picture itself never draws it (three.js skips an empty draw).
  // (three.js copies the cut-out texture, alpha test and side for the shadow from the mesh's own material, so the
  // stand-in's material carries those and writes nothing itself.)
  shadowProxy(L, aP, aQ, aC) { const sm = L.shadowMaterial || {}, mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, map: sm.map || null, alphaTest: sm.alphaTest || 0, side: sm.side ?? THREE.FrontSide });
    const sg = this.instGeo(L.shadowGeo, aP, aQ, aC, 0), pm = new THREE.Mesh(sg, mat); pm.castShadow = true; pm.customDepthMaterial = L.depthMat; pm.frustumCulled = false; pm.matrixAutoUpdate = false;
    pm.onBeforeShadow = () => { sg.instanceCount = L.mesh.visible ? L.mesh.geometry.instanceCount : 0; }; pm.onAfterShadow = () => { sg.instanceCount = 0; }; this.scene.add(pm); L.proxy = pm; }
  // the share of instances the shader keeps at a distance (the same sum as in inject)
  fracAt(d) { const t = this.uThin.value, ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a || 1))); return k * k * (3 - 2 * k); }; return (1 + (t.w - 1) * ss(t.x, t.y, d)) * (1 - ss(t.y, t.z, d)); }
  // per frame: camera position for the shaders, refills for dynamic levels when the camera has moved far enough,
  // and whole-chunk switching for each static level's distance band
  update(cam, t, windK) {
    this.uCam.value.copy(cam); this.uWind.value.set(t, this.o.wind ? windK : 0); const fadeEnd = this.uThin.value.z, slack = (this.o.jitter || 0) * 0.5;
    for (const L of this.levels) if (L.dynamic) { if (L.dirty || !L.at || L.at.distanceTo(cam) > L.pad * 0.8) this.refill(L, cam); else L.mesh.visible = !this.hidden && L.mesh.geometry.instanceCount > 0; }
    for (const c of this.chunks.values()) { const d = c.centre.distanceTo(cam), dMin = Math.max(0, d - c.radius), dMax = d + c.radius;
      this.levels.forEach((L, li) => { if (L.dynamic) return; const m = c.meshes[li], vis = m.visible = !this.hidden && dMin < Math.min(L.far, fadeEnd) + slack && dMax > L.near - slack;
        // thinned with distance: draw only the instances that can survive at the chunk's nearest point
        if (vis) { const f = this.fracAt(dMin) + 0.002, Q = c.aQ.array; let lo = 0, hi = c.n; while (lo < hi) { const mid = (lo + hi) >> 1; if (Q[mid * 4 + 2] <= f) lo = mid + 1; else hi = mid; } m.geometry.instanceCount = lo; } }); }
  }
  setVisible(v) { this.hidden = !v; if (!v) { for (const c of this.chunks.values()) c.meshes.forEach(m => m && (m.visible = false)); this.levels.forEach(L => L.mesh && (L.mesh.visible = false)); } }
  // hide instances within radius (world metres) of a point, e.g. where a building is placed
  clearAround(x, z, r) { for (const c of this.chunks.values()) { if (Math.hypot(c.centre.x - x, c.centre.z - z) > c.radius + r) continue; const P = c.aP.array; let ch = 0;
      for (let i = 0; i < c.n; i++) if (P[i * 4 + 3] && Math.hypot(P[i * 4] - x, P[i * 4 + 2] - z) < r) { P[i * 4 + 3] = 0; ch = 1; } if (ch) { c.aP.needsUpdate = true; this.levels.forEach(L => L.dirty = true); } } }
  // recolour every instance: f(x, z, outRGB, i) returns nothing, writes outRGB
  recolour(f) { const o = [0, 0, 0]; for (const c of this.chunks.values()) { const P = c.aP.array, C = c.aC.array, Qa = c.aQ.array; for (let i = 0; i < c.n; i++) { o[0] = C[i * 3]; o[1] = C[i * 3 + 1]; o[2] = C[i * 3 + 2]; f(P[i * 4], P[i * 4 + 2], o, i, Qa[i * 4 + 3]); C[i * 3] = o[0]; C[i * 3 + 1] = o[1]; C[i * 3 + 2] = o[2]; } c.aC.needsUpdate = true; } this.levels.forEach(L => L.dirty = true); }
  get count() { let n = 0; for (const c of this.chunks.values()) n += c.n; return n; }
}

// small geometry helpers shared by the tree and rock builders ------------------------------------------------
// add a constant 'tp' attribute (part, height fraction) and a vertex colour to a non-indexed geometry
export function tag(g, part, rgb, hFrom = null) {
  g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, tp = new Float32Array(n * 2), col = new Float32Array(n * 3), P = g.attributes.position.array;
  for (let i = 0; i < n; i++) { tp[i * 2] = part; tp[i * 2 + 1] = hFrom ? hFrom(P[i * 3 + 1]) : 0; const c = typeof rgb === 'function' ? rgb(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) : rgb; col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
  g.setAttribute('tp', new THREE.BufferAttribute(tp, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g; }
// deterministic value noise on the unit sphere-ish, for lumpy crowns and rocks
export function lump(x, y, z, seed) { const s = Math.sin(x * 3.1 + seed) * Math.cos(y * 2.7 - seed * 1.3) + Math.sin(z * 3.7 + y * 1.9 + seed * 2.1) * 0.6 + Math.sin((x + z) * 6.3 + seed * 0.7) * 0.25; return s; }

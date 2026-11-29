// Real 3D grass in the fields and on the open hills near the camera. Every tuft is a clump of thin curved blades,
// placed entirely on the GPU: a fixed set of instances covers a square that repeats across the world (so tufts are
// anchored to the ground and never swim as the camera moves), each tuft finds its own ground height exactly on the
// terrain's triangles, and the 10 m material map decides what grows there: short green pasture, tall straw
// snow-grass tussock, or nothing on bare ground, roads, gardens' paths, buildings, forest floor and water.
// Colour comes from the satellite image under the tuft, so the grass matches the land it stands on. Two layers:
// a dense near layer of fine tufts and a sparser outer layer of larger clumps that keeps the fields textured at
// medium zoom. Display only.
import * as THREE from 'three';
import * as T from '../geo/terrain.js';
import { makeRng } from '../core/util.js';
import { groundMask } from './groundmask.js';

const { W, H, CELL } = T;

// one tuft: n blades radiating from a small base, each a 3-vertex tapered triangle curved by the vertex shader
function tuftGeometry(n, seed) {
  const r = makeRng(seed).next, pos = [], uvb = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.283 + r() * 0.8, rad = 0.03 + r() * 0.09, bx = Math.cos(a) * rad, bz = Math.sin(a) * rad;
    const h = 0.3 + r() * 0.25, lean = 0.05 + r() * 0.13, w = 0.012 + r() * 0.01, px = -Math.sin(a) * w, pz = Math.cos(a) * w;
    // base left, base right, tip; uvb: (along blade 0..1, lean, blade random)
    const rr = r();
    pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, bx + Math.cos(a) * lean, h, bz + Math.sin(a) * lean);
    uvb.push(0, lean, rr, 0, lean, rr, 1, lean, rr);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('blade', new THREE.Float32BufferAttribute(uvb, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  return g;
}

export class Grass {
  constructor(world) {
    this.world = world; const q = world.q;
    // terrain vertex heights (exact, the same numbers as the terrain mesh)
    const tp = world.tGeo.attributes.position, hd = new Float32Array(W * H);
    for (let v = 0; v < W * H; v++) hd[v] = tp.getY(v);
    const ht = new THREE.DataTexture(hd, W, H, THREE.RedFormat, THREE.FloatType); ht.minFilter = ht.magFilter = THREE.NearestFilter; ht.needsUpdate = true;
    // roads, buildings and their verges (10 m) where nothing grows
    const gm = groundMask(), md = new Uint8Array(gm.w * gm.h); for (let i = 0; i < md.length; i++) md[i] = gm.m[i] ? 255 : 0;
    const mt = new THREE.DataTexture(md, gm.w, gm.h, THREE.RedFormat); mt.magFilter = THREE.LinearFilter; mt.minFilter = THREE.LinearFilter; mt.needsUpdate = true; this.md = md; this.mt = mt; this.msub = gm.sub; this.mw = gm.w; this.mh = gm.h;
    this.u = { uHgt: { value: ht }, uMask: { value: mt }, uMat: world.ground.u.uGMat, uImg: { value: world.tMat.map }, uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uFade: { value: 1 },
      uGrid: { value: new THREE.Vector4(W, H, CELL, 0) },
      // the farms' crop paddocks (farms.js fills these in): a 10 m map of what is sown where, and the crops' colours
      uFarm: { value: null }, uCropC: { value: Array.from({ length: 9 }, () => new THREE.Color(0.2, 0.2, 0.1)) } };
    // on Low the textures above are still built (the native ground cover, shrubs.js, uses them) but no grass is drawn
    if (q === 'low') { this.off = true; return; }
    const hi = q === 'high';
    // [instances, repeat size m, blades per tuft, tuft scale, visible radius share]
    this.layers = [[hi ? 80000 : 40000, hi ? 160 : 120, 11, 1.0], [hi ? 50000 : 22000, hi ? 600 : 480, 9, 1.7]].map(([n, S, nb, sc], li) => this.layer(n, S, nb, sc, li));
  }
  layer(n, S, nb, sc, li) {
    const g = tuftGeometry(nb, 41 + li), r = makeRng(900 + li).next, ia = new Float32Array(n * 4);
    // stratified jitter so the tufts cover the square evenly
    const side = Math.ceil(Math.sqrt(n)), cell = S / side;
    for (let k = 0; k < n; k++) { const cx = k % side, cy = (k / side) | 0; ia[k * 4] = (cx + r()) * cell; ia[k * 4 + 1] = (cy + r()) * cell; ia[k * 4 + 2] = r(); ia[k * 4 + 3] = r(); }
    g.setAttribute('inst', new THREE.InstancedBufferAttribute(ia, 4)); g.instanceCount = n;
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: false });
    const U = { ...this.u, uS: { value: S }, uSc: { value: sc }, uLayer: { value: li } };
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 blade; attribute vec4 inst; uniform sampler2D uHgt; uniform sampler2D uMask; uniform sampler2D uMat; uniform sampler2D uImg;
        uniform vec3 uCam; uniform float uTime; uniform float uFade; uniform vec4 uGrid; uniform float uS; uniform float uSc; uniform float uLayer; varying vec3 vGCol;
        uniform sampler2D uFarm; uniform vec3 uCropC[9];
        float hAt(ivec2 c) { return texelFetch(uHgt, clamp(c, ivec2(0), ivec2(int(uGrid.x) - 1, int(uGrid.y) - 1)), 0).r; }
        // height exactly on the terrain mesh: the same two triangles per 30 m cell
        float groundY(vec2 wp) { vec2 g = wp / uGrid.z + uGrid.xy * 0.5 - 0.5; vec2 c = floor(g), f = g - c; ivec2 i = ivec2(c);
          float ha = hAt(i), hb = hAt(i + ivec2(0, 1)), hc = hAt(i + ivec2(1, 1)), hd = hAt(i + ivec2(1, 0));
          return f.x + f.y < 1.0 ? ha + (hd - ha) * f.x + (hb - ha) * f.y : hc + (hb - hc) * (1.0 - f.x) + (hd - hc) * (1.0 - f.y); }`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        // world position of this tuft: a fixed pattern repeating every uS metres, centred on the camera's ground point
        vec2 base = uCam.xz + mod(inst.xy - uCam.xz + 0.5 * uS, uS) - 0.5 * uS;
        vec2 mapUv = (base / uGrid.z + uGrid.xy * 0.5) / uGrid.xy;           // 0..1 east, 0..1 south
        vec4 mw = texture2D(uMat, mapUv); float blocked = texture2D(uMask, mapUv).r;
        float dC = length(base - uCam.xz), R = 0.5 * uS;
        // what grows here: pasture (short, green) or tussock (tall, straw); density from the material weights
        float want = mw.r * 0.95 + mw.g * 1.2 - mw.b * 0.6 - mw.a * 0.5 - blocked * 3.0;
        float tusK = smoothstep(0.25, 0.65, mw.g / max(mw.r + mw.g, 0.01));
        float edge = 1.0 - smoothstep(R * 0.55, R * 0.97, dC);
        // in a crop paddock the tufts become the crop: standing cereals tall and gold or green, canola taller with
        // yellow heads, lucerne short and dense, hay and stubble short straw; ploughed fallow and farm yards bare
        int fid = int(texture2D(uFarm, mapUv).r * 255.0 / 20.0 + 0.5); int ci = fid - 1;
        float cropK = 0.0, cropH = 1.0; vec3 cropC = vec3(0.0);
        if (fid >= 12 || ci == 6) want = -1.0;
        else if (ci >= 1) { cropK = 1.0; cropC = uCropC[ci]; want = ci == 7 || ci == 8 ? 0.85 : 1.3; cropH = ci == 4 ? 2.3 : ci == 5 ? 0.9 : ci >= 7 ? 0.42 : 1.9; }
        float alive = step(inst.z, clamp(want, 0.0, 1.0) * edge) * uFade;
        float sc = uSc * (0.6 + 0.8 * inst.w) * mix(mix(0.5, 1.15, tusK), cropH, cropK) * alive * mix(0.4, 1.0, edge);
        objectNormal = normalize(vec3(0.0, 1.0, 0.0) + 0.25 * vec3(position.x, 0.0, position.z) / max(length(position.xz), 0.05));`)
        .replace('#include <begin_vertex>', `
        float ang = inst.z * 40.0 + inst.w * 13.0; float ca = cos(ang), sa = sin(ang);
        vec3 p = position; p.xz = mat2(ca, -sa, sa, ca) * p.xz;
        float t = blade.x; p.y *= mix(mix(0.6, 1.3, tusK), 1.0, cropK); p.xz *= mix(1.0, 0.6, cropK * step(cropH, 1.5) * (1.0 - step(cropH, 0.5)));
        // curve the blade over (more at the tip), sway in the wind with a gust wave across the field
        float sway = sin(uTime * 1.7 + base.x * 0.07 + base.y * 0.05 + blade.z * 3.0) * 0.08 + sin(uTime * 0.6 + base.x * 0.013) * 0.06;
        p.xz += normalize(p.xz + 1e-4) * t * t * 0.08 + vec2(sway, sway * 0.6) * t * t * 0.6;
        p.y -= t * t * 0.05;
        vec3 transformed = vec3(base.x, groundY(base) - 0.04, base.y) + p * sc;
        // colour: the satellite colour under the tuft, pushed towards green pasture or straw tussock, darker at the
        // root and paler at the tip
        vec3 sat = texture2D(uImg, vec2(mapUv.x, 1.0 - mapUv.y)).rgb;
        vec3 past = vec3(0.12, 0.17, 0.05), straw = vec3(0.36, 0.29, 0.13), tone = mix(past, straw, tusK);
        vec3 c = mix(sat * vec3(1.15, 1.25, 0.85), tone, 0.3) * (0.85 + 0.35 * blade.z);
        vGCol = c * mix(0.88, 1.35, t) * mix(vec3(1.0), vec3(1.12, 1.06, 0.82), t * tusK);
        if (cropK > 0.5) { vec3 cc = cropC * (0.8 + 0.4 * blade.z) * mix(0.75, 1.3, t); if (cropH > 2.0) cc = mix(cc, vec3(0.42, 0.34, 0.02), smoothstep(0.75, 1.0, t)); vGCol = cc; }`)
        .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(transformed, 1.0); gl_Position = projectionMatrix * mvPosition;')
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(transformed, 1.0);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGCol;').replace('#include <color_fragment>', 'diffuseColor.rgb = vGCol;'); };
    m.customProgramCacheKey = () => 'grass-v2-' + li;
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.renderOrder = 1;
    this.world.scene.add(mesh); return mesh;
  }
  // stop grass growing on new ground works (estate streets, lot pads, the main street's paving): a disc r metres
  block(gx, gy, r) { if (!this.md) return; const k = this.msub, R = r / CELL * k, cx = gx * k, cy = gy * k;
    for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) if (x >= 0 && y >= 0 && x < this.mw && y < this.mh && (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= R * R) this.md[y * this.mw + x] = 255;
    this.dirty = true; }
  refreshMask() { if (this.dirty && this.mt) { this.mt.needsUpdate = true; this.dirty = false; } }
  update(cam, tgt, t) {
    if (this.off || !this.layers) return;
    const ready = !!this.u.uMat.value, d = cam.distanceTo(tgt), h = cam.y - tgt.y;
    // centre the grass between the camera's foot and where it looks, so the near ground is covered in tilted views
    const dx = tgt.x - cam.x, dz = tgt.z - cam.z, L = Math.hypot(dx, dz) || 1, k = Math.min(L, 25 + d * 0.1); // keep the dense near layer under the foreground
    this.u.uCam.value.set(cam.x + dx / L * k, 0, cam.z + dz / L * k); this.u.uTime.value = t;
    const fade = ready ? 1 - Math.min(1, Math.max(0, (d - 700) / 500)) : 0; this.u.uFade.value = fade;
    this.layers.forEach((m, i) => { m.visible = fade > 0.01 && (i === 1 || d < 900); });
    void h;
  }
}

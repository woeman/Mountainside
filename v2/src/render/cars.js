// Vehicle models shared by parked cars in driveways and car parks and by the traffic on the roads. One geometry
// per body style (hatch/sedan, 4WD/SUV with a roof rack, ute, small truck), with vertex colours: the body paint
// is white so each instance's colour tints it, glass, tyres and trim are dark. Lights are separate so they can
// glow at night. Units: metres, nose towards +z, wheels on y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hasMeshy, meshyGeometry, meshyTexture, meshySize } from './meshy.js';

function paint(g, rgb) { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = rgb[0]; a[i * 3 + 1] = rgb[1]; a[i * 3 + 2] = rgb[2]; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; }
const BODY = [1, 1, 1], GLASS = [0.035, 0.045, 0.055], TYRE = [0.02, 0.02, 0.02], TRIM = [0.06, 0.06, 0.065], RIM = [0.45, 0.45, 0.47];
function box(w, h, d, x, y, z, col, taper = 0) { const g = new THREE.BoxGeometry(w, h, d); if (taper) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) > 0) P.setX(i, P.getX(i) * (1 - taper)); g.computeVertexNormals(); } g.translate(x, y + h / 2, z); return paint(g, col); }
// a cabin with raked windscreen and rear window: a box whose top face is shorter than its base
function cabin(w, h, d, rakeF, rakeB, x, y, z, col) { const g = new THREE.BoxGeometry(w, h, d), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) if (P.getY(i) > 0) { P.setX(i, P.getX(i) * 0.9); P.setZ(i, P.getZ(i) > 0 ? P.getZ(i) - rakeF : P.getZ(i) + rakeB); }
  g.computeVertexNormals(); g.translate(x, y + h / 2, z); return paint(g, col); }
function wheel(x, z, r, w) { const t = new THREE.CylinderGeometry(r, r, w, 10); t.rotateZ(Math.PI / 2); t.translate(x, r, z); const h = new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 8); h.rotateZ(Math.PI / 2); h.translate(x, r, z); return [paint(t, TYRE), paint(h, RIM)]; }
const wheels = (tw, wb, r, w = 0.24) => [[-tw / 2, wb / 2], [tw / 2, wb / 2], [-tw / 2, -wb / 2], [tw / 2, -wb / 2]].flatMap(([x, z]) => wheel(x, z, r, w));

export function carGeometries() {
  // hatch / sedan
  const sedan = mergeGeometries([box(1.78, 0.62, 4.4, 0, 0.3, 0, BODY, 0.04), cabin(1.62, 0.6, 2.35, 0.55, 0.42, 0, 0.92, -0.2, GLASS), box(1.5, 0.06, 1.3, 0, 1.5, -0.25, BODY),
    box(1.8, 0.16, 0.2, 0, 0.26, 2.2, TRIM), box(1.8, 0.16, 0.2, 0, 0.26, -2.2, TRIM), ...wheels(1.56, 2.65, 0.32)]);
  // 4WD / SUV with roof rack (ski season!)
  const suv = mergeGeometries([box(1.92, 0.82, 4.7, 0, 0.38, 0, BODY, 0.03), cabin(1.8, 0.72, 3.0, 0.4, 0.12, 0, 1.2, -0.35, GLASS), box(1.66, 0.07, 2.3, 0, 1.92, -0.4, BODY), box(1.5, 0.12, 1.9, 0, 1.99, -0.45, TRIM),
    box(1.94, 0.22, 0.24, 0, 0.32, 2.36, TRIM), ...wheels(1.64, 2.8, 0.38, 0.28)]);
  // dual-cab ute with a tray
  const ute = mergeGeometries([box(1.88, 0.75, 5.3, 0, 0.42, 0, BODY, 0.02), cabin(1.78, 0.7, 2.4, 0.5, 0.05, 0, 1.17, 0.85, GLASS), box(1.6, 0.06, 1.5, 0, 1.87, 0.75, BODY),
    box(1.9, 0.5, 0.08, 0, 1.17, -0.42, BODY), box(0.08, 0.45, 1.9, -0.92, 1.17, -1.4, BODY), box(0.08, 0.45, 1.9, 0.92, 1.17, -1.4, BODY), box(1.9, 0.45, 0.08, 0, 1.17, -2.6, BODY), ...wheels(1.64, 3.2, 0.37, 0.28)]);
  // small delivery truck: cab plus a box body
  const truck = mergeGeometries([box(2.2, 1.1, 1.9, 0, 0.5, 2.7, BODY), cabin(2.1, 0.8, 1.5, 0.3, 0, 0, 1.6, 2.7, GLASS), box(2.3, 2.6, 5.2, 0, 0.75, -0.9, [0.92, 0.92, 0.9]),
    box(2.25, 0.25, 7.2, 0, 0.5, 0.2, TRIM), ...wheels(1.84, 4.4, 0.46, 0.34)]);
  return [sedan, suv, ute, truck];
}
// head and tail lights for one body style: small quads, front pairs warm white and rear pairs red
export function lightGeometry(kind) { const z = [2.21, 2.37, 2.66, 3.66][kind], zr = [-2.21, -2.36, -2.66, -3.52][kind], y = [0.72, 0.9, 0.95, 1.0][kind], hw = [0.62, 0.68, 0.66, 0.8][kind];
  const gs = []; for (const s of [-1, 1]) { const f = new THREE.PlaneGeometry(0.28, 0.14); f.translate(s * hw, y, z + 0.01); gs.push(paint(f, [1, 0.92, 0.75])); const r = new THREE.PlaneGeometry(0.26, 0.14); r.rotateY(Math.PI); r.translate(s * hw, y, zr - 0.01); gs.push(paint(r, [1, 0.05, 0.02])); }
  return mergeGeometries(gs); }
export const CAR_COLOURS = [0xf2f2f0, 0xeeeeee, 0x1b1d20, 0x9aa0a6, 0x6b7076, 0x8b1e1e, 0x23477a, 0xd8d2c4, 0x3c5a3c, 0x2a2c30, 0xc0c4c8, 0x4a5f73, 0xb5651d];

// ---- Meshy AI vehicles -------------------------------------------------------------------------------------
// When the Meshy models are embedded (src/data/meshy.js), each body style uses a textured, AI-generated model
// instead of the boxes above: hatch, SUV with ski racks, dual-cab ute and a light truck. Their paint is white in
// the texture, so the per-car colour tints only the bright painted panels; glass, tyres and trim keep their own
// colour. Each style has a detailed model near the camera and a simplified one further away.
const MESHY_CARS = ['hatch', 'suv', 'ute', 'truck', 'coach']; // the coach (kind 4) is optional: a truck stands in without it
export const meshyCars = () => MESHY_CARS.slice(0, 4).every(hasMeshy);
const meshyKind = k => meshyCars() && hasMeshy(MESHY_CARS[k]) ? k : k > 3 ? 3 : k;
const CMAT = [];
export function carMaterial(kind) {
  if (!meshyCars()) return CMAT[9] || (CMAT[9] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.55 }));
  kind = meshyKind(kind); if (CMAT[kind]) return CMAT[kind];
  const m = new THREE.MeshStandardMaterial({ map: meshyTexture(MESHY_CARS[kind]), roughness: 0.42, metalness: 0.25 });
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#if defined( USE_INSTANCING_COLOR ) || defined( USE_COLOR )
      { float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), sat = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vColor * 1.15, smoothstep(0.32, 0.62, lum) * (1.0 - smoothstep(0.08, 0.2, sat))); }
    #endif`); };
  m.customProgramCacheKey = () => 'meshy-car'; return CMAT[kind] = m;
}
// [near, far] geometry for one body style
let CG = null;
export function carLods(kind) {
  if (!meshyCars()) { const g = (CG || (CG = carGeometries()))[Math.min(kind, 3)]; return [g, g]; }
  kind = meshyKind(kind); return [meshyGeometry(MESHY_CARS[kind], 0), meshyGeometry(MESHY_CARS[kind], 1)];
}
// head/tail light quads sized to the Meshy model of each style
export function carLightGeometry(kind) {
  if (!meshyCars()) return lightGeometry(Math.min(kind, 3));
  kind = meshyKind(kind); const [w, h, l] = meshySize(MESHY_CARS[kind]), y = h * (kind >= 3 ? 0.25 : 0.42), hw = w * 0.33, gs = [];
  for (const s of [-1, 1]) { const f = new THREE.PlaneGeometry(0.26, 0.12); f.translate(s * hw, y, l / 2 + 0.03); gs.push(paint(f, [1, 0.92, 0.75])); const r = new THREE.PlaneGeometry(0.24, 0.12); r.rotateY(Math.PI); r.translate(s * hw, y + (kind >= 3 ? -0.2 : 0.05), -l / 2 - 0.03); gs.push(paint(r, [1, 0.05, 0.02])); }
  return mergeGeometries(gs);
}

// A set of models (here vehicles of the four body styles), each drawn with its detailed model within `near` metres of the
// camera and its simplified one beyond. Instances keep their own matrix and colour; sync() sorts them into the
// near and far meshes. Parked cars call it when the camera has moved; traffic every frame.
// ModelSet is the general form (any models: kinds = [{ lods: [near, far], mat }]); CarSet uses the four vehicles.
export class ModelSet {
  constructor(parent, caps, { shadow = false, near = 320, far = 2500, kinds } = {}) {
    this.near = near; this.far = far; // beyond `far` metres they are smaller than a pixel: not drawn at all
    this.kinds = caps.map((cap, k) => { cap = Math.max(1, cap); const [g0, g1] = kinds[k].lods, mat = kinds[k].mat;
      const mk = g => { const m = new THREE.InstancedMesh(g, mat, cap); m.count = 0; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); parent.add(m); return m; };
      return { cap, n: 0, M: new Float32Array(cap * 16), C: new Float32Array(cap * 3), meshes: [mk(g0), mk(g1)] }; });
    this.visible = true; this.at = null;
  }
  add(k, matrix, colour) { const K = this.kinds[k]; if (K.n >= K.cap) return -1; matrix.toArray(K.M, K.n * 16); colour.toArray(K.C, K.n * 3); this.at = null; return K.n++; }
  set(k, i, matrix) { matrix.toArray(this.kinds[k].M, i * 16); }
  sync(cam) {
    const n2 = this.near * this.near, f2 = this.far * this.far;
    for (const K of this.kinds) { const [a, b] = K.meshes; let na = 0, nb = 0;
      for (let i = 0; i < K.n; i++) { const o = i * 16, dx = K.M[o + 12] - cam.x, dy = K.M[o + 13] - cam.y, dz = K.M[o + 14] - cam.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > f2) continue; const m = d2 < n2 ? a : b, j = m === a ? na++ : nb++;
        m.instanceMatrix.array.set(K.M.subarray(o, o + 16), j * 16); m.instanceColor.array.set(K.C.subarray(i * 3, i * 3 + 3), j * 3); }
      a.count = na; b.count = nb; for (const m of K.meshes) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.visible = this.visible && m.count > 0; } }
    this.at = cam.clone();
  }
  // re-sort only when the camera has moved far enough (for vehicles that do not move)
  maybeSync(cam) { if (!this.at || this.at.distanceTo(cam) > this.near * 0.15) this.sync(cam); }
  setVisible(v) { if (v === this.visible) return; this.visible = v; for (const K of this.kinds) for (const m of K.meshes) m.visible = v && m.count > 0; }
  get meshes() { return this.kinds.flatMap(K => K.meshes); }
}
export class CarSet extends ModelSet {
  constructor(parent, caps, o = {}) { super(parent, caps, { ...o, kinds: caps.map((_, k) => ({ lods: carLods(k), mat: carMaterial(k) })) }); }
}

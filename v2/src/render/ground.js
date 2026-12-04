// Sharp close-up ground. The satellite image is 10 m per pixel, which smears at medium and close zoom: colours
// run into each other and grass, scrub and bare ground all look like the same blur. Two things fix that here:
//  1. a 10 m material map worked out from the satellite colour, the WorldCover class, the tree share, roads and
//     buildings: how much of each pixel is pasture, snow-grass tussock, bare soil and grit, or forest floor;
//  2. six procedural tiling textures (tools/prep_ground.py) with height maps, blended by height so the edges
//     between materials are crisp and ragged like real ground, not a gradient.
// The satellite colour stays the large-scale truth: the textures are applied as a ratio around their own mean,
// so a field keeps the colour it has in the image but now shows blades, straw, grit and stones up close.
import * as THREE from 'three';
import * as T from '../geo/terrain.js';
import { GROUND, GROUND_COL, GROUND_HGT } from '../data/ground.js';
import { groundMask } from './groundmask.js';

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// RGBA material weights for every satellite pixel: R grass (pasture, or lawn in town), G tussock and dry grass,
// B bare soil, gravel and grit, A forest floor (leaf litter). Granite comes from slope in the shader.
// separable box blur of an RGBA image (radius k), returned as Float32 RGB in RGBA layout
function boxBlur(px, w, h, k) {
  const a = new Float32Array(w * h * 4), b = new Float32Array(w * h * 4), n = 2 * k + 1;
  for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) { let s = 0; for (let x = -k; x <= k; x++) s += px[(y * w + Math.min(w - 1, Math.max(0, x))) * 4 + c];
    for (let x = 0; x < w; x++) { a[(y * w + x) * 4 + c] = s / n; s += px[(y * w + Math.min(w - 1, x + k + 1)) * 4 + c] - px[(y * w + Math.max(0, x - k)) * 4 + c]; } }
  for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let y = -k; y <= k; y++) s += a[(Math.min(h - 1, Math.max(0, y)) * w + x) * 4 + c];
    for (let y = 0; y < h; y++) { b[(y * w + x) * 4 + c] = s / n; s += a[(Math.min(h - 1, y + k + 1) * w + x) * 4 + c] - a[(Math.max(0, y - k) * w + x) * 4 + c]; } }
  return b;
}
export function materialMap(px, w, h) {
  const out = new Uint8Array(w * h * 4), sx = w / T.W, sy = h / T.H, gm = groundMask(), msub = gm.sub, N = T.W * T.H;
  // per-cell (30 m) priors from WorldCover, sampled bilinearly so the 30 m grid never shows as squares
  const pL = new Float32Array(N), pG = new Float32Array(N), pT = new Float32Array(N), pS = new Float32Array(N);
  for (let i = 0; i < N; i++) { const lc = T.lc[i], tf = T.treef[i] / 9;
    pL[i] = lc === 10 ? 0.35 + 0.6 * tf : tf * 0.5; pG[i] = lc === 40 ? 0.55 : lc === 50 ? 0.45 : 0; pT[i] = lc === 30 || lc === 20 || lc === 100 ? 0.7 : 0.35; pS[i] = lc === 60 ? 0.8 : 0; }
  const bil = (A, gx, gy) => { const x = Math.min(T.W - 1.001, Math.max(0, gx - 0.5)), y = Math.min(T.H - 1.001, Math.max(0, gy - 0.5)), x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * T.W + x0;
    return A[i] * (1 - fx) * (1 - fy) + A[i + 1] * fx * (1 - fy) + A[i + T.W] * (1 - fx) * fy + A[i + T.W + 1] * fx * fy; };
  // colour ratios come from a softened copy: the JPEG's chroma is stored in 16 px blocks, and a ratio such as
  // "how green" amplifies those blocks into squares; brightness keeps the full 10 m detail
  const bl = boxBlur(px, w, h, 4), wide = boxBlur(px, w, h, 7);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4, r = bl[o], g = bl[o + 1], b = bl[o + 2], gx = (x + 0.5) / sx, gy = (y + 0.5) / sy, i = T.idx(gx, gy);
    if (T.water[i]) { out[o + 2] = 255; continue; }
    const lumW = 0.3 * wide[o] + 0.59 * wide[o + 1] + 0.11 * wide[o + 2], lum = 0.3 * px[o] + 0.59 * px[o + 1] + 0.11 * px[o + 2], rel = lum / Math.max(lumW, 15), lumB = 0.3 * r + 0.59 * g + 0.11 * b, green = (g - r) / Math.max(lumB, 20), warm = (r - b) / Math.max(lumB, 20);
    const m = gm.m[((gy * msub) | 0) * gm.w + ((gx * msub) | 0)] || 0;
    // forest floor: where WorldCover has trees, or the pixel is the dark green-grey of a canopy
    // (and the darker-than-surroundings pixels in open country: single trees and shrub clumps, which otherwise blur
    // into dark smudges over the paddocks)
    let lit = Math.max(bil(pL, gx, gy) * (0.55 + 0.45 * sm(120, 60, lum)), sm(80, 38, lum) * (green > -0.12 ? 0.85 : 0.45), sm(0.86, 0.66, rel) * 0.95);
    // bare ground: bright, warm and not green (cleared scars, tracks, earthworks, granite sand) or WorldCover bare
    const soil = Math.max(sm(1.12, 1.32, rel) * sm(0.05, -0.08, green) * 0.8, sm(112, 160, lum) * sm(0.04, -0.1, green) * sm(0.18, 0.42, warm), bil(pS, gx, gy), m & 2 ? 0.25 : 0);
    // pasture: the greener grass, farmland, and gardens in town
    // (not on dark slopes: dark green there is scrub in shade, and pasture texture on it painted green streaks down the gullies)
    const grass = Math.max(sm(-0.13, 0.03, green), bil(pG, gx, gy)) * (1 - 0.75 * soil) * sm(42, 80, lumB);
    // tussock: straw-coloured grassland (most of the open hills in March), more of it higher up
    const tus = bil(pT, gx, gy) * sm(-0.01, -0.15, green) * (1 - soil) + (T.elev[i] > 1250 ? 0.25 : 0);
    lit *= 1 - 0.6 * soil;
    const tot = Math.max(1e-3, grass + tus + soil + lit);
    out[o] = 255 * grass / tot; out[o + 1] = 255 * tus / tot; out[o + 2] = 255 * soil / tot; out[o + 3] = 255 * lit / tot;
  }
  return out;
}

export class Ground {
  constructor(world) {
    this.world = world;
    this.u = { uGTex: { value: null }, uGMat: { value: null }, uGOn: { value: 0 }, uGMean: { value: GROUND.means.map(m => new THREE.Vector3(...m)) } };
    const a = new Image(), bI = new Image(); let n = 0; const done = () => { if (++n === 2) this.makeArray(a, bI); };
    a.onload = done; bI.onload = done; a.src = GROUND_COL; bI.src = GROUND_HGT;
  }
  makeArray(ci, hi) {
    const N = GROUND.tile, L = GROUND.layers, cv = document.createElement('canvas'); cv.width = ci.width; cv.height = ci.height;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(ci, 0, 0); const cp = cx.getImageData(0, 0, cv.width, cv.height).data;
    cx.drawImage(hi, 0, 0, cv.width, cv.height); const hp = cx.getImageData(0, 0, cv.width, cv.height).data;
    const data = new Uint8Array(N * N * 4 * L);
    for (let l = 0; l < L; l++) { const ox = (l % GROUND.cols) * N, oy = ((l / GROUND.cols) | 0) * N;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const s = ((oy + y) * cv.width + ox + x) * 4, d = ((l * N + y) * N + x) * 4; data[d] = cp[s]; data[d + 1] = cp[s + 1]; data[d + 2] = cp[s + 2]; data[d + 3] = hp[s]; } }
    const t = new THREE.DataArrayTexture(data, N, N, L); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = Math.min(8, this.world.renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
    this.u.uGTex.value = t; this.ready();
  }
  // called when the satellite pixels are available
  setImagery(px, w, h) {
    const mat = this.mat = materialMap(px, w, h); const t = new THREE.DataTexture(mat, w, h); t.flipY = false; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    this.u.uGMat.value = t; this.ready();
  }
  // Building sites: bare earth and gravel while a property is under construction (the cleared-earth texture is the
  // map's blue channel), lawn and garden once it is finished. list: [gx, gy, 1 building | 0 finished]. The pixels
  // a site covers are saved the first time and put back before every repaint, so a new or loaded game starts clean.
  paintSites(list) {
    const mat = this.mat, t = this.u.uGMat.value; if (!mat || !t) return false; const w = t.image.width, h = t.image.height, sx = w / T.W, sy = h / T.H;
    if (this.saved) for (const [o, v] of this.saved) mat.set(v, o); this.saved = new Map();
    const hash = (x, y) => { let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    for (const [gx, gy, building] of list) { const cx = gx * sx, cy = gy * sy, R = (building ? 31 : 19) / 10 * (sx / 3);
      for (let y = Math.floor(cy - R - 1); y <= cy + R + 1; y++) for (let x = Math.floor(cx - R - 1); x <= cx + R + 1; x++) { if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / R + (hash(x, y) - 0.5) * 0.35; if (d > 1) continue; const o = (y * w + x) * 4; if (mat[o + 2] === 255 && !mat[o] && !mat[o + 3]) continue; /* water */
        if (!this.saved.has(o)) this.saved.set(o, mat.slice(o, o + 4));
        const k = Math.min(1, (1 - d) * (building ? 4.5 : 3)); if (building) { mat[o] *= 1 - k; mat[o + 1] *= 1 - k; mat[o + 3] *= 1 - k; mat[o + 2] = Math.max(mat[o + 2], 255 * k); }
        else { mat[o + 1] *= 1 - k; mat[o + 3] *= 1 - 0.8 * k; mat[o + 2] *= 1 - 0.7 * k; mat[o] = Math.max(mat[o], 235 * k); } } }
    t.needsUpdate = true; return true;
  }
  ready() { this.u.uGOn.value = this.u.uGTex.value && this.u.uGMat.value ? 1 : 0; }
}

// GLSL: declarations, and the function that returns the close-up albedo ratio and a blended height
export const GROUND_PARS = `
uniform highp sampler2DArray uGTex; uniform sampler2D uGMat; uniform float uGOn; uniform vec3 uGMean[7];
// sample one ground layer with hashed tiling: two placements of the tile (the second turned 37 degrees, a little
// larger and offset per layer) and a noise mask, nudged by the textures' own height, that picks between them. No
// row or grid of repeats survives, and each placement stays sharp (the old two-scale average softened both).
// Gradients come from the continuous coordinates so mip selection stays smooth across tile repeats.
vec4 gLayer(vec2 p, float l, vec2 dx, vec2 dy) {
  vec4 a = textureGrad(uGTex, vec3(p, l), dx, dy);
  const mat2 R = mat2(0.663, 0.5, -0.5, 0.663);
  vec2 q = R * p + vec2(0.37, 0.61) + l * 0.13; vec4 b = textureGrad(uGTex, vec3(q, l), R * dx, R * dy);
  float k = smoothstep(0.36, 0.64, texture2D(uDetail, p * 0.137 + l * 0.21).r + (b.a - a.a) * 0.22);
  return mix(a, b, k);
}
vec3 meanW4(float fP, float fT, float fS, float fR, float fL, float fs, float lawnK) { return ((lawnK > 0.5 ? uGMean[5] : uGMean[0]) * fP + uGMean[1] * fT + uGMean[2] * fS + uGMean[3] * fR + uGMean[4] * fL) / fs; }
`;

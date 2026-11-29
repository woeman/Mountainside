// Decodes the Meshy AI models embedded in src/data/meshy.js (see tools/prep_meshy.mjs) into three.js
// geometry and textures. Each model is in metres with its base on y = 0, centred on x/z, front towards +z.
// Display only.
import * as THREE from 'three';
import { MESHY } from '../data/meshy.js';

const bin = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
const GEO = new Map(), TEX = new Map();

export const hasMeshy = name => !!MESHY[name];
export const meshySize = name => MESHY[name]?.size;

// geometry for one level of detail (0 = most detailed). Attributes: position, normal, uv; indexed.
export function meshyGeometry(name, lod = 0) {
  const key = name + ':' + lod; if (GEO.has(key)) return GEO.get(key);
  const m = MESHY[name]; if (!m) return null; const L = m.lods[Math.min(lod, m.lods.length - 1)], [ex, ey, ez] = m.size;
  const qp = bin(L.p, Int16Array), qn = bin(L.nn, Int8Array), qu = bin(L.uv, Uint16Array), n = L.n;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { P[i * 3] = qp[i * 3] / 32767 * ex / 2; P[i * 3 + 1] = (qp[i * 3 + 1] / 32767 + 1) / 2 * ey; P[i * 3 + 2] = qp[i * 3 + 2] / 32767 * ez / 2;
    N[i * 3] = qn[i * 3] / 127; N[i * 3 + 1] = qn[i * 3 + 1] / 127; N[i * 3 + 2] = qn[i * 3 + 2] / 127; U[i * 2] = qu[i * 2] / 65535; U[i * 2 + 1] = qu[i * 2 + 1] / 65535; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setIndex(new THREE.BufferAttribute(bin(L.i, L.i32 ? Uint32Array : Uint16Array), 1)); g.computeBoundingSphere(); g.computeBoundingBox();
  GEO.set(key, g); return g;
}

// the model's colour texture (sRGB, glTF orientation)
export function meshyTexture(name) {
  if (TEX.has(name)) return TEX.get(name); const m = MESHY[name]; if (!m?.tex) return null;
  const img = new Image(), t = new THREE.Texture(img); img.onload = () => { t.needsUpdate = true; }; img.src = m.tex;
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  TEX.set(name, t); return t;
}

// Geometry for the instanced tree and rock scatter (scatter.js): unit size, with the texture's colour baked into
// a linear 'color' attribute and a 'tp' attribute (x: 1 for leaves, 0 for bark; y: height fraction, the wind
// sway weight). Leaves are scaled to a mid grey so the scatter's per-tree colour (from the satellite image)
// sets their hue, as it does for the procedural trees; bark keeps its own colour, a little darkened.
// Leaf vertices get wrapped texture coordinates for the scatter's leaf cut-out texture.
export function meshyScatterGeometry(name, lod = 0, { bark = 0.3, leaf = 0.8 } = {}) {
  const key = name + ':s' + lod; if (GEO.has(key)) return GEO.get(key);
  const m = MESHY[name], L = m?.lods[Math.min(lod, m.lods.length - 1)]; if (!L?.c) return null;
  const base = meshyGeometry(name, lod), g = new THREE.BufferGeometry(); g.setIndex(base.index); g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal);
  const n = L.n, c8 = bin(L.c, Uint8Array), k8 = L.k ? bin(L.k, Uint8Array) : null, P = base.attributes.position.array, h = m.size[1] || 1;
  const col = new Float32Array(n * 3), tp = new Float32Array(n * 2), uv = new Float32Array(n * 2); let lr = 0, lg = 0, lb = 0, nl = 0;
  for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) { const v = c8[i * 3 + j] / 255; col[i * 3 + j] = v * v; } if (!k8 || k8[i]) { lr += col[i * 3]; lg += col[i * 3 + 1]; lb += col[i * 3 + 2]; nl++; } }
  const avg = nl ? (lr + lg + lb) / (3 * nl) : 1;
  for (let i = 0; i < n; i++) { const isLeaf = k8 ? k8[i] : 1, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    if (!k8) { const f = leaf / avg; col[i * 3] *= f; col[i * 3 + 1] *= f; col[i * 3 + 2] *= f; } // rocks: keep the texture's variation around a mid tone
    if (k8) { const f = isLeaf ? leaf / avg : bark; col[i * 3] *= f; col[i * 3 + 1] *= f; col[i * 3 + 2] *= f;
      if (isLeaf) { const l = (col[i * 3] + col[i * 3 + 1] + col[i * 3 + 2]) / 3; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = l; } } // leaves: brightness only, hue from the scatter
    tp[i * 2] = isLeaf; tp[i * 2 + 1] = y / h; uv[i * 2] = (Math.atan2(z, x) / 6.2832 + 0.5) * 7; uv[i * 2 + 1] = y / h * 9; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('tp', new THREE.BufferAttribute(tp, 2)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeBoundingSphere(); GEO.set(key, g); return g;
}

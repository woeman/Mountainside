// 3D granite: the rounded boulders and tors the Snowy Mountains granite weathers into, scree on steep faces,
// rock on bare ground and the high country, and the gravel and boulders of the lake's draw-down shore.
// Placement uses the DEM (slope and height relative to the neighbourhood, so tors sit on knolls and ridges),
// WorldCover land cover and the lake level. Display only.
import * as THREE from 'three';
import { farmAt } from '../geo/farms.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from '../geo/terrain.js';
import { clamp, makeRng } from '../core/util.js';
import { Scatter, lump } from './scatter.js';
import { groundMask } from './groundmask.js';
import { meshyScatterGeometry } from './meshy.js';

const { W, H } = T;
function boulder(detail, seed) {
  let g = new THREE.IcosahedronGeometry(0.5, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const P = g.attributes.position, n = P.count, col = new Float32Array(n * 3), tp = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    // weathered granite: big rounded lobes, a flatter base, and some joint-plane flattening
    const k = 1 + 0.2 * lump(x * 2, y * 2, z * 2, seed) + 0.06 * lump(x * 7, y * 7, z * 7, seed + 3); x *= k; z *= k; y = y * k * 0.62; if (y < -0.12) y = -0.12 + (y + 0.12) * 0.3;
    if (x > 0.32) x = 0.32 + (x - 0.32) * 0.35; // a sheared face
    P.setXYZ(i, x, y + 0.12, z);
    // grey granite with darker weathering low down and pale lichen patches on top
    const li = clamp(lump(x * 9, y * 9, z * 9, seed + 7) * 0.8, 0, 1) * clamp(y * 3 + 0.4, 0, 1), dk = clamp(0.75 + y * 0.9, 0.55, 1);
    col[i * 3] = dk * (1 + li * 0.35); col[i * 3 + 1] = dk * (1 + li * 0.38); col[i * 3 + 2] = dk * (1 + li * 0.12); tp[i * 2] = 1; tp[i * 2 + 1] = 0; }
  g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('tp', new THREE.BufferAttribute(tp, 2)); return g;
}
// iQ.w: integer part = flattening step (0..9), fraction = elongation
const MORPH = `float fl = floor(iQ.w + 0.001), el = fract(iQ.w); p.x *= 1.0 + el * 0.9; p.y *= 0.55 + fl * 0.08;`;

export function buildRocks(world) {
  const q = world.q, Q = { low: 0.4, mid: 0.7, medium: 0.7, high: 1 }[q] ?? 0.7, wy = world.wy;
  const D = { low: [150, 1100, 2600, 3400], mid: [220, 1500, 3400, 4400], medium: [220, 1500, 3400, 4400], high: [300, 1900, 4200, 5600] }[q] || [220, 1500, 3400, 4400];
  const sc = new Scatter(world.scene, { key: 'rock', jitter: 80, morph: MORPH, colour: 'vColor.rgb *= iC;', material: { roughness: 0.93, metalness: 0 }, thin: [D[1] * 0.7, D[2], D[3], 0.35],
    levels: [{ geo: meshyScatterGeometry('boulder', 0) || boulder(2, 1.3), near: 0, far: D[0], shadow: q !== 'low', dynamic: 12000, pad: 40 }, { geo: boulder(1, 1.3), near: D[0], far: D[1], shadow: q === 'high', dynamic: 75000, pad: 150 }, { geo: boulder(0, 1.3), near: D[1], far: 1e9 }] });
  const mask = groundMask(), r = makeRng(99).next, CH = 64, nx = Math.ceil(W / CH), ny = Math.ceil(H / CH), buf = new Float32Array(CH * CH * 16 * 11);
  for (let cy = 0; cy < ny; cy++) for (let cx = 0; cx < nx; cx++) { let n = 0;
    const put = (gx, gy, size, keepAlways, tone) => { if (mask.at(gx, gy) || !T.inb(gx, gy) || farmAt(gx, gy) > 1) return; /* crops and farm yards are cleared of stone */ const i = T.idx(gx, gy); if (T.water[i]) return; const h0 = T.elevAt(gx, gy); if (h0 < T.LAKE + 0.15) return;
      const o = n * 11; if (o + 11 > buf.length) return; const sl = T.slope[i];
      buf[o] = T.gx2wx(gx); buf[o + 1] = wy(h0) - size * (0.12 + sl / 140); buf[o + 2] = T.gy2wz(gy); buf[o + 3] = size; buf[o + 4] = r() * 6.283; buf[o + 5] = r(); buf[o + 6] = keepAlways ? r() * 0.3 : r(); buf[o + 7] = ((r() * 10) | 0) + r() * 0.98;
      const t = (0.85 + r() * 0.3) * tone; buf[o + 8] = 0.2 * t; buf[o + 9] = 0.195 * t; buf[o + 10] = 0.18 * t; n++; };
    for (let y = cy * CH; y < Math.min(H, cy * CH + CH); y++) for (let x = cx * CH; x < Math.min(W, cx * CH + CH); x++) { const i = y * W + x; if (T.water[i]) continue;
      const l = T.lc[i], sl = T.slope[i], tp = T.tpi[i], e = T.elev[i];
      // a tor: a cluster of big rounded boulders on a knoll or ridge
      const pTor = clamp((tp - 5) / 22, 0, 1) * clamp((sl - 4) / 14, 0, 1) * (l === 10 ? 0.15 : 0.4) * Q;
      if (r() < pTor) { const cxg = x + r(), cyg = y + r(), m = 3 + ((r() * 6) | 0); for (let k = 0; k < m; k++) { const a = r() * 6.283, d = r() * 0.25; put(cxg + Math.cos(a) * d, cyg + Math.sin(a) * d, 2.2 + r() * 4.2 * (k ? 0.7 : 1), true, 1); } }
      // scattered rock by setting
      let nR = (sl > 22 ? (sl - 22) / 12 : 0) * 0.9 + (l === 60 ? 2.2 : 0) + (e > 1600 ? 0.7 : e > 1400 ? 0.25 : 0) + (l === 30 ? 0.16 : l === 10 ? 0.16 : l === 20 ? 0.12 : 0.03); // granite floaters through the grass, as on the Monaro
      nR *= Q; while (nR > 0) { if (r() < Math.min(1, nR)) put(x + r(), y + r(), 0.5 + r() * r() * 3.2, false, 1); nR -= 1; }
      // the draw-down shore: gravel-sized stones and a few boulders between the water and about 4 m above it
      if (T.dlake[i] < 75 && e < T.LAKE + 5) { let s = 5 * Q; while (s > 0) { if (r() < Math.min(1, s)) put(x + r(), y + r(), 0.25 + r() * r() * 1.6, false, 1.12); s -= 1; } if (r() < 0.12 * Q) put(x + r(), y + r(), 1.5 + r() * 2.5, true, 1.05); }
    }
    sc.addChunk(cx + ',' + cy, buf, n); }
  return sc;
}

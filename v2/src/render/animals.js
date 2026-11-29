// Life in the paddocks and on the forest edges: mobs of eastern grey kangaroos, beef cattle and merino sheep,
// using the Meshy AI models. Herds are placed from the land cover (grassland, gentle slopes, away from houses
// and roads; kangaroos where grassland meets the trees) and the animals graze, wander and, for kangaroos, hop
// about in short bursts, staying near their herd. Display only; the simulation never reads it.
import * as THREE from 'three';
import * as T from '../geo/terrain.js';
import { clamp, makeRng } from '../core/util.js';
import { hasMeshy, meshyGeometry, meshyTexture } from './meshy.js';
import { ModelSet } from './cars.js';
import { groundMask } from './groundmask.js';
import { farmAt } from '../geo/farms.js';

const { W, H } = T;
const SPECIES = ['kangaroo', 'cow', 'sheep'];

export function buildAnimals(world) {
  if (!SPECIES.every(hasMeshy)) return null;
  const q = world.q, wy = world.wy, r = makeRng(2026).next, K = { low: 0.3, mid: 0.6, medium: 0.6, high: 1 }[q] ?? 0.6;
  const mask = groundMask(), quiet = (x, y) => { for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const i = T.idx(x + dx, y + dy); if (T.bcount[i] || T.water[i]) return false; } return !mask.at(x, y); };
  const edge = (x, y) => { let t = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (T.lc[T.idx(x + dx, y + dy)] === 10) t++; return t; };
  // candidate grassland cells
  const grass = [], bush = [];
  for (let y = 6; y < H - 6; y += 2) for (let x = 6; x < W - 6; x += 2) { const i = T.idx(x, y); if (T.lc[i] !== 30 || T.slope[i] > 13 || T.elev[i] < T.LAKE + 2) continue; if (farmAt(x, y) > 1) continue; /* not in crops or farm yards; farm stock lives in its paddocks (farms.js) */ if (!quiet(x, y)) continue; const e = edge(x, y); if (e >= 3 && e <= 16) bush.push([x, y]); else if (!e && T.slope[i] < 9) grass.push([x, y]); }
  const herds = [];
  const addHerds = (cells, sp, n, size, spread) => { for (let h = 0; h < n && cells.length; h++) { const [x, y] = cells[(r() * cells.length) | 0]; if (herds.some(o => Math.hypot(o.gx - x, o.gy - y) < 12)) continue; herds.push({ sp, gx: x + 0.5, gy: y + 0.5, n: size[0] + ((r() * (size[1] - size[0] + 1)) | 0), spread }); } };
  addHerds(bush, 0, Math.round(42 * K), [4, 9], 22);
  const open = grass.filter(([x, y]) => !farmAt(x, y));
  addHerds(open, 1, Math.round(26 * K), [8, 18], 45);
  addHerds(open, 2, Math.round(20 * K), [14, 30], 38);
  const animals = [];
  for (const hd of herds) { const cx = T.gx2wx(hd.gx), cz = T.gy2wz(hd.gy); hd.x = cx; hd.z = cz;
    for (let k = 0; k < hd.n; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * hd.spread; animals.push({ hd, sp: hd.sp, x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, h: r() * 6.283, s: 1.45 * (0.9 + r() * 0.2), t: r() * 20, v: 0, hop: 0, gx: 0, gy: 0 }); } }
  const caps = [0, 1, 2].map(s => animals.filter(a => a.sp === s).length);
  const kinds = SPECIES.map(n => ({ lods: [meshyGeometry(n, 0), meshyGeometry(n, 1)], mat: new THREE.MeshStandardMaterial({ map: meshyTexture(n), roughness: 0.9, metalness: 0 }) }));
  const set = new ModelSet(world.scene, caps, { shadow: q !== 'low', near: 180, kinds });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(1, 1, 1);
  for (const a of animals) a.slot = set.add(a.sp, M, C.setScalar(0.85 + r() * 0.3));
  const ground = (x, z) => { const gx = clamp(T.wx2gx(x), 1, W - 2), gy = clamp(T.wz2gy(z), 1, H - 2); return wy(T.elevAt(gx, gy)); };
  const okAt = (x, z) => { const gx = T.wx2gx(x), gy = T.wz2gy(z); if (!T.inb(gx, gy)) return false; const i = T.idx(gx, gy); return !T.water[i] && !T.bcount[i] && !mask.at(gx, gy) && T.slope[i] < 22; };
  // walking pace (m/s), how often they set off (per second), and hop height for kangaroos
  const PACE = [5.5, 0.7, 0.6], GO = [0.05, 0.03, 0.04];
  let acc = 0;
  return {
    count: animals.length, herds: herds.length, herdAt: (i, sp) => { const h = herds.filter(x => sp == null || x.sp === sp)[i]; return h && [h.gx, h.gy]; },
    update(dt, cam, target, timeScale = 1) {
      const far = Math.hypot(cam.x - target.x, cam.z - target.z) > 6000 || cam.y - target.y > 3500; set.setVisible(!far); if (far) return;
      const step = Math.min(dt, 0.1) * Math.min(timeScale, 3); acc += step;
      for (const a of animals) { const hd = a.hd; a.t -= step;
        if (a.t <= 0) { // decide what to do next: mostly keep grazing, sometimes move off, heading back towards the herd if strayed
          const dx = hd.x - a.x, dz = hd.z - a.z, far2 = Math.hypot(dx, dz) > hd.spread; if (far2 || r() < 0.35) { a.h = far2 ? Math.atan2(dx, dz) + (r() - 0.5) * 0.8 : a.h + (r() - 0.5) * 2.2; a.v = PACE[a.sp] * (0.7 + r() * 0.6); a.t = a.sp ? 2 + r() * 6 : 0.6 + r() * 1.8; }
          else { a.v = 0; a.h += (r() - 0.5) * 0.6; a.t = 3 + r() * 10; } }
        if (a.v > 0) { const nx = a.x + Math.sin(a.h) * a.v * step, nz = a.z + Math.cos(a.h) * a.v * step; if (okAt(nx, nz)) { a.x = nx; a.z = nz; } else { a.h += Math.PI * 0.7; a.v = 0; a.t = 1 + r() * 3; } }
        // kangaroo hopping: arcs about 0.5 m high at about 2.2 hops a second, leaning forward in the air
        let lift = 0, pitch = 0; if (a.sp === 0 && a.v > 0) { a.hop += step * 2.2 * 6.283; const ph = Math.sin(a.hop); lift = Math.max(0, ph) * 0.55; pitch = 0.5 + Math.max(0, ph) * 0.2; } else if (a.sp === 0) pitch = a.t % 7 < 2.5 ? 0 : 0.35; // stand tall now and then, else bend to graze
        const y = ground(a.x, a.z); E.set(a.sp === 0 ? pitch : 0, a.h, 0); Q.setFromEuler(E); V.set(a.x, y + lift - 0.03, a.z); S.setScalar(a.s); M.compose(V, Q, S); set.set(a.sp, a.slot, M); }
      set.sync(cam);
    }
  };
}

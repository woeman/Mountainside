// Moving traffic on the real road network: cars, 4WDs with roof racks, utes and the odd delivery truck, driving on
// the left at about the speed limit for the class of road, following the slope, with headlights and tail lights
// after dark. Display only.
import * as THREE from 'three';
import * as T from '../geo/terrain.js';
import { clamp, makeRng } from '../core/util.js';
import { carGeometries, lightGeometry, CAR_COLOURS } from './cars.js';

const { CELL } = T;
const SPEED = { 1: 27, 2: 25, 3: 22, 4: 14, 5: 12 }; // m/s, roughly the limits: 100, 90, 80, 50 km/h
const LANE = { 1: 2.2, 2: 2.0, 3: 1.8, 4: 1.5, 5: 1.1 };

export function buildTraffic(world) {
  const q = world.q, wy = world.wy, r = makeRng(77).next;
  const N = { low: 50, mid: 140, medium: 140, high: 240 }[q] ?? 140;
  // roads as world-space polylines with cumulative length; town streets only where there are houses
  const roads = []; for (const rd of T.ROADS) { if (rd.k > 5 || rd.p.length < 4) continue; const P = [], S = [0]; for (let k = 0; k < rd.p.length; k += 2) P.push([T.gx2wx(rd.p[k]), T.gy2wz(rd.p[k + 1]), rd.p[k], rd.p[k + 1]]);
    for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])); const L = S[S.length - 1]; if (L < 60) continue;
    let near = 0; for (let k = 0; k < P.length; k += 3) near += T.bcount[T.idx(P[k][2], P[k][3])] ? 1 : 0;
    const w = L * (rd.k <= 2 ? 3 : rd.k === 3 ? 1.6 : near > 1 ? 1 : 0.15); roads.push({ P, S, L, k: rd.k, w, lift: rd.k <= 2 ? 1.6 : 1.2 }); }
  const tot = roads.reduce((a, b) => a + b.w, 0);
  const geos = carGeometries(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.55 }), litMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const kindOf = h => h < 0.5 ? 0 : h < 0.8 ? 1 : h < 0.95 ? 2 : 3;
  const veh = []; for (let i = 0; i < N && roads.length; i++) { let u = r() * tot, rd = roads[0]; for (const x of roads) { u -= x.w; if (u <= 0) { rd = x; break; } }
    veh.push({ rd, s: r() * rd.L, dir: r() < 0.5 ? 1 : -1, v: (SPEED[rd.k] || 12) * (0.85 + r() * 0.25), kind: kindOf(r()), col: CAR_COLOURS[(r() * CAR_COLOURS.length) | 0], seg: 1 }); }
  const meshes = geos.map((g, k) => { const n = Math.max(1, veh.filter(v => v.kind === k).length), m = new THREE.InstancedMesh(g, mat, n); m.castShadow = q === 'high'; m.receiveShadow = true; m.frustumCulled = false; world.scene.add(m);
    const l = new THREE.InstancedMesh(lightGeometry(k), litMat, n); l.frustumCulled = false; l.visible = false; world.scene.add(l); return { m, l, n: 0 }; });
  const c = new THREE.Color(); veh.forEach(v => { const mm = meshes[v.kind]; v.slot = mm.n++; c.setHex(v.col); mm.m.setColorAt(v.slot, c); }); meshes.forEach(mm => { mm.m.count = mm.l.count = mm.n; if (mm.m.instanceColor) mm.m.instanceColor.needsUpdate = true; });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
  const at = (rd, s, out) => { const S = rd.S, P = rd.P; let k = 1; while (k < S.length - 1 && S[k] < s) k++; const f = clamp((s - S[k - 1]) / ((S[k] - S[k - 1]) || 1), 0, 1); out[0] = P[k - 1][0] + (P[k][0] - P[k - 1][0]) * f; out[1] = P[k - 1][1] + (P[k][1] - P[k - 1][1]) * f; return out; };
  const a0 = [0, 0], a1 = [0, 0];
  return {
    count: veh.length,
    update(dt, cam, target, night, timeScale = 1) {
      const far = Math.hypot(cam.x - target.x, cam.z - target.z) > 12000 || cam.y - target.y > 9000; meshes.forEach(mm => { mm.m.visible = !far; mm.l.visible = !far && night > 0.05; }); if (far) return;
      litMat.opacity = clamp(night * 1.6, 0, 1); const step = Math.min(dt, 0.1) * Math.min(timeScale, 4);
      for (const v of veh) { const rd = v.rd; v.s += v.dir * v.v * step; if (v.s > rd.L - 3) { v.s = rd.L - 3; v.dir = -1; } else if (v.s < 3) { v.s = 3; v.dir = 1; }
        at(rd, v.s - 2.2 * v.dir, a0); at(rd, v.s + 2.2 * v.dir, a1); let dx = a1[0] - a0[0], dz = a1[1] - a0[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
        const off = LANE[rd.k] || 1.4, x = (a0[0] + a1[0]) / 2 + dz * off, z = (a0[1] + a1[1]) / 2 - dx * off; // keep left
        const gx = T.wx2gx(x), gy = T.wz2gy(z), y0 = wy(T.elevAt(T.wx2gx(a0[0] + dz * off), T.wz2gy(a0[1] - dx * off))), y1 = wy(T.elevAt(T.wx2gx(a1[0] + dz * off), T.wz2gy(a1[1] - dx * off)));
        E.set(-Math.atan2(y1 - y0, 4.4), Math.atan2(dx, dz), 0); Q.setFromEuler(E); V.set(x, wy(T.elevAt(gx, gy)) + rd.lift, z); M.compose(V, Q, S1);
        const mm = meshes[v.kind]; mm.m.setMatrixAt(v.slot, M); mm.l.setMatrixAt(v.slot, M); }
      meshes.forEach(mm => { mm.m.instanceMatrix.needsUpdate = true; if (mm.l.visible) mm.l.instanceMatrix.needsUpdate = true; });
    }
  };
}

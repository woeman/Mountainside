// Moving traffic on the real road network: cars, 4WDs with roof racks, utes and the odd delivery truck, driving on
// the left at about the speed limit for the class of road, following the slope, with headlights and tail lights
// after dark. Display only.
import * as THREE from 'three';
import * as T from '../geo/terrain.js';
import { clamp, makeRng } from '../core/util.js';
import { CarSet, carLightGeometry, CAR_COLOURS } from './cars.js';

const { CELL } = T;
const SPEED = { 1: 27, 2: 25, 3: 22, 4: 14, 5: 12 }; // m/s, roughly the limits: 100, 90, 80, 50 km/h
const LANE = { 1: 2.2, 2: 2.0, 3: 1.8, 4: 1.5, 5: 1.1 };

export function buildTraffic(world) {
  const q = world.q, wy = world.wy, r = makeRng(77).next;
  const N = { low: 110, mid: 300, medium: 300, high: 480 }[q] ?? 300;
  // roads as world-space polylines with cumulative length; town streets only where there are houses
  const roads = []; for (const rd of T.ROADS) { if (rd.k > 5 || rd.p.length < 4) continue; const P = [], S = [0]; for (let k = 0; k < rd.p.length; k += 2) P.push([T.gx2wx(rd.p[k]), T.gy2wz(rd.p[k + 1]), rd.p[k], rd.p[k + 1]]);
    for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])); const L = S[S.length - 1]; if (L < 60) continue;
    let near = 0; for (let k = 0; k < P.length; k += 3) near += T.bcount[T.idx(P[k][2], P[k][3])] ? 1 : 0;
    const w = L * (rd.k <= 2 ? 3 : rd.k === 3 ? 1.6 : near > 1 ? 1 : 0.15); roads.push({ P, S, L, k: rd.k, w, lift: rd.k <= 2 ? 1.6 : 1.2 }); }
  const tot = roads.reduce((a, b) => a + b.w, 0);
  // junctions: road ends that meet (within about 15 m), so a car reaching the end of one road carries on along
  // another instead of turning round. Each road end lists the other road ends it meets.
  const ends = new Map(), ek = (x, z) => Math.round(x / 15) + ',' + Math.round(z / 15);
  roads.forEach(rd => { for (const end of [0, 1]) { const pt = end ? rd.P[rd.P.length - 1] : rd.P[0]; const k = ek(pt[0], pt[1]); if (!ends.has(k)) ends.set(k, []); ends.get(k).push([rd, end]); } });
  const nextRoad = (rd, end) => { const pt = end ? rd.P[rd.P.length - 1] : rd.P[0], bx = Math.round(pt[0] / 15), bz = Math.round(pt[1] / 15), c = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const e of ends.get((bx + dx) + ',' + (bz + dz)) || []) { if (e[0] === rd) continue; const q2 = e[1] ? e[0].P[e[0].P.length - 1] : e[0].P[0]; if (Math.hypot(q2[0] - pt[0], q2[1] - pt[1]) < 18) c.push(e); }
    return c.length ? c[(r() * c.length) | 0] : null; };
  const litMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const kindOf = h => h < 0.5 ? 0 : h < 0.8 ? 1 : h < 0.93 ? 2 : h < 0.975 ? 3 : 4; // hatch, SUV, ute, truck, coach
  const veh = []; for (let i = 0; i < N && roads.length; i++) { let u = r() * tot, rd = roads[0]; for (const x of roads) { u -= x.w; if (u <= 0) { rd = x; break; } }
    veh.push({ rd, s: r() * rd.L, dir: r() < 0.5 ? 1 : -1, v: (SPEED[rd.k] || 12) * (0.85 + r() * 0.25), kind: kindOf(r()), col: CAR_COLOURS[(r() * CAR_COLOURS.length) | 0], seg: 1 }); }
  const caps = [0, 1, 2, 3, 4].map(k => veh.filter(v => v.kind === k).length), set = new CarSet(world.scene, caps, { shadow: q === 'high', near: 360 });
  const lights = caps.map((n, k) => { const l = new THREE.InstancedMesh(carLightGeometry(k), litMat, Math.max(1, n)); l.frustumCulled = false; l.visible = false; l.count = n; world.scene.add(l); return l; });
  const c = new THREE.Color(), I4 = new THREE.Matrix4(); veh.forEach(v => { v.slot = set.add(v.kind, I4, c.setHex(v.col)); });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
  const at = (rd, s, out) => { const S = rd.S, P = rd.P; let k = 1; while (k < S.length - 1 && S[k] < s) k++; const f = clamp((s - S[k - 1]) / ((S[k] - S[k - 1]) || 1), 0, 1); out[0] = P[k - 1][0] + (P[k][0] - P[k - 1][0]) * f; out[1] = P[k - 1][1] + (P[k][1] - P[k - 1][1]) * f; return out; };
  const a0 = [0, 0], a1 = [0, 0];
  return {
    count: veh.length,
    // grid position of vehicle i on a town street or highway (for camera tours and screenshots)
    carWorld(i) { const town = veh.filter(v => v.rd.k >= 3 && v.rd.k <= 4); const v = town[i % Math.max(1, town.length)]; if (!v) return null; at(v.rd, v.s, a0); at(v.rd, v.s + 8 * v.dir, a1); return [a0[0], wy(T.elevAt(T.wx2gx(a0[0]), T.wz2gy(a0[1]))), a0[1], a1[0] - a0[0], a1[1] - a0[1]]; },
    carAt(i) { const town = veh.filter(v => v.rd.k <= 4); const v = town[i % Math.max(1, town.length)] || veh[0]; if (!v) return null; at(v.rd, v.s, a0); return [T.wx2gx(a0[0]), T.wz2gy(a0[1])]; },
    update(dt, cam, target, night, timeScale = 1) {
      const far = Math.hypot(cam.x - target.x, cam.z - target.z) > 12000 || cam.y - target.y > 9000; set.setVisible(!far); lights.forEach(l => l.visible = !far && night > 0.05); if (far) return;
      litMat.opacity = clamp(night * 1.6, 0, 1); const step = Math.min(dt, 0.1) * Math.min(timeScale, 4);
      for (const v of veh) { let rd = v.rd; v.s += v.dir * v.v * step;
        if (v.s > rd.L - 3 || v.s < 3) { const end = v.s > rd.L - 3 ? 1 : 0, nx = nextRoad(rd, end); // carry on through the junction, or turn round at a dead end
          if (nx) { const over = end ? v.s - (rd.L - 3) : 3 - v.s; rd = v.rd = nx[0]; v.dir = nx[1] ? -1 : 1; v.s = nx[1] ? rd.L - 3 - over : 3 + over; v.v = (SPEED[rd.k] || 12) * (0.85 + r() * 0.25); }
          else { v.s = end ? rd.L - 3 : 3; v.dir = end ? -1 : 1; } }
        at(rd, v.s - 2.2 * v.dir, a0); at(rd, v.s + 2.2 * v.dir, a1); let dx = a1[0] - a0[0], dz = a1[1] - a0[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
        const off = LANE[rd.k] || 1.4, x = (a0[0] + a1[0]) / 2 + dz * off, z = (a0[1] + a1[1]) / 2 - dx * off; // keep left
        const gx = T.wx2gx(x), gy = T.wz2gy(z), y0 = wy(T.elevAt(T.wx2gx(a0[0] + dz * off), T.wz2gy(a0[1] - dx * off))), y1 = wy(T.elevAt(T.wx2gx(a1[0] + dz * off), T.wz2gy(a1[1] - dx * off)));
        E.set(-Math.atan2(y1 - y0, 4.4), Math.atan2(dx, dz), 0); Q.setFromEuler(E); V.set(x, wy(T.elevAt(gx, gy)) + rd.lift, z); M.compose(V, Q, S1);
        set.set(v.kind, v.slot, M); lights[v.kind].setMatrixAt(v.slot, M); }
      set.sync(cam); lights.forEach(l => { if (l.visible) l.instanceMatrix.needsUpdate = true; });
    }
  };
}

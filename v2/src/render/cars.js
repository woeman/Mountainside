// Vehicle models shared by parked cars in driveways and car parks and by the traffic on the roads. One geometry
// per body style (hatch/sedan, 4WD/SUV with a roof rack, ute, small truck), with vertex colours: the body paint
// is white so each instance's colour tints it, glass, tyres and trim are dark. Lights are separate so they can
// glow at night. Units: metres, nose towards +z, wheels on y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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

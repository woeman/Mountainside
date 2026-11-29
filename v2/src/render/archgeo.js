// A fast geometry writer for architecture: boxes, quads, roofs and cylinders written straight into typed arrays in
// a building's local frame, with the metre-based texture coordinates and style numbers the procedural materials
// read (see materials.js). Thousands of buildings merge into a few meshes per map tile.
import * as THREE from 'three';

class Grow { constructor(T, n) { this.T = T; this.a = new T(n); this.n = 0; }
  need(k) { if (this.n + k > this.a.length) { const b = new this.T(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; } }
  out() { return this.a.slice(0, this.n); } }
const C = new THREE.Color();
export const lin = hex => { C.setHex(hex); return [C.r, C.g, C.b]; };
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

export class ArchGeo {
  constructor() { this.P = new Grow(Float32Array, 3 * 128); this.N = new Grow(Int8Array, 3 * 128); this.U = new Grow(Float32Array, 2 * 128); this.Cl = new Grow(Uint8Array, 3 * 128); this.F = new Grow(Uint8Array, 4 * 128); this.I = new Grow(Uint32Array, 6 * 128);
    this.v = 0; this.ox = 0; this.oy = 0; this.oz = 0; this.c = 1; this.s = 0; this.fy = 0; }
  // building frame: origin and yaw (same convention as the map's OSM footprints); fy = floor level for window heights
  frame(ox, oy, oz, ang, fy = 0) { this.ox = ox; this.oy = oy; this.oz = oz; this.c = Math.cos(ang); this.s = Math.sin(ang); this.fy = fy; }
  vert(x, y, z, nx, ny, nz, u, v, col, fac) { const c = this.c, s = this.s; const P = this.P, N = this.N, U = this.U, Cl = this.Cl, F = this.F;
    P.need(3); N.need(3); U.need(2); Cl.need(3); F.need(4);
    P.a[P.n++] = this.ox + x * c - z * s; P.a[P.n++] = this.oy + y; P.a[P.n++] = this.oz + x * s + z * c;
    N.a[N.n++] = Math.round((nx * c - nz * s) * 127); N.a[N.n++] = Math.round(ny * 127); N.a[N.n++] = Math.round((nx * s + nz * c) * 127);
    U.a[U.n++] = u; U.a[U.n++] = v; Cl.a[Cl.n++] = Math.min(255, col[0] * 255); Cl.a[Cl.n++] = Math.min(255, col[1] * 255); Cl.a[Cl.n++] = Math.min(255, col[2] * 255);
    F.a[F.n++] = fac[0]; F.a[F.n++] = Math.min(255, (fac[1] || 3) * 40); F.a[F.n++] = (fac[2] || 0) * 255; F.a[F.n++] = Math.min(255, (fac[3] || 0) * 4); return this.v++; }
  tri(a, b, c) { this.I.need(3); this.I.a[this.I.n++] = a; this.I.a[this.I.n++] = b; this.I.a[this.I.n++] = c; }
  // a planar quad a b c d (counter-clockwise seen from the front) with per-corner uvs
  quad(pts, n, uvs, col, fac) { const i = pts.map((p, k) => this.vert(p[0], p[1], p[2], n[0], n[1], n[2], uvs[k][0], uvs[k][1], col, fac)); this.tri(i[0], i[1], i[2]); this.tri(i[0], i[2], i[3]); }
  // axis-aligned box in the local frame. faces: string of + - x y z faces to emit (default all but the bottom)
  box(x0, x1, y0, y1, z0, z1, col, fac = [0], faces = 'XxYZz', shadeSides = true) {
    const f = fac, fy = this.fy, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const fw = (h) => [f[0], f[1], f[2], h];
    if (faces.includes('Z')) this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], [[x0 - mx, y0 - fy], [x1 - mx, y0 - fy], [x1 - mx, y1 - fy], [x0 - mx, y1 - fy]], col, fw(hx));
    if (faces.includes('z')) this.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], [[mx - x1, y0 - fy], [mx - x0, y0 - fy], [mx - x0, y1 - fy], [mx - x1, y1 - fy]], col, fw(hx));
    if (faces.includes('X')) this.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], [[mz - z1, y0 - fy], [mz - z0, y0 - fy], [mz - z0, y1 - fy], [mz - z1, y1 - fy]], col, fw(hz));
    if (faces.includes('x')) this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], [[z0 - mz, y0 - fy], [z1 - mz, y0 - fy], [z1 - mz, y1 - fy], [z0 - mz, y1 - fy]], col, fw(hz));
    if (faces.includes('Y')) this.quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], col, fw(hx));
    if (faces.includes('y')) this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], col, fw(hx));
  }
  // a thin post or rail: a box with no top/bottom unless asked
  post(x, z, y0, y1, r, col) { this.box(x - r, x + r, y0, y1, z - r, z + r, col, [0], 'XxZzY'); }
  rail(x0, z0, x1, z1, y, r, col) { // horizontal bar between two points (axis-aligned in local frame)
    if (Math.abs(x1 - x0) > Math.abs(z1 - z0)) this.box(Math.min(x0, x1), Math.max(x0, x1), y - r, y + r, z0 - r, z0 + r, col, [0], 'ZzY');
    else this.box(x0 - r, x0 + r, y - r, y + r, Math.min(z0, z1), Math.max(z0, z1), col, [0], 'XxY'); }
  // a sloped plane box (e.g. a solar array) lying on a roof plane: centre, half sizes, pitch about the local x axis
  slab(cx, cy, cz, hx, hz, th, pitch, col, fac) {
    const cp = Math.cos(pitch), sp = Math.sin(pitch), P = (x, y, z) => [cx + x, cy + y * cp + z * sp, cz - y * sp + z * cp];
    const n = [0, cp, -sp];
    this.quad([P(-hx, th, hz), P(hx, th, hz), P(hx, th, -hz), P(-hx, th, -hz)], n, [[-hx, hz], [hx, hz], [hx, -hz], [-hx, -hz]], col, [fac[0], 3, fac[2], hx]);
    this.quad([P(-hx, 0, hz), P(hx, 0, hz), P(hx, th, hz), P(-hx, th, hz)], [0, -sp, cp], [[0, 0], [1, 0], [1, 1], [0, 1]], shade(col, 0.6), [0]);
  }
  // vertical cylinder (tanks, flues): n segments, optional top cap
  cyl(x, z, y0, y1, r, col, fac = [0], seg = 10, cap = true) { const fy = this.fy;
    for (let k = 0; k < seg; k++) { const a0 = k / seg * 6.2832, a1 = (k + 1) / seg * 6.2832, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), cm = Math.cos((a0 + a1) / 2), sm = Math.sin((a0 + a1) / 2);
      const u0 = a0 * r, u1 = a1 * r; this.quad([[x + c0 * r, y0, z + s0 * r], [x + c1 * r, y0, z + s1 * r], [x + c1 * r, y1, z + s1 * r], [x + c0 * r, y1, z + s0 * r]].reverse(), [cm, 0, sm], [[u0, y1 - fy], [u1, y1 - fy], [u1, y0 - fy], [u0, y0 - fy]].reverse(), col, [fac[0], fac[1], fac[2], 0]); }
    if (cap) { const c = this.vert(x, y1, z, 0, 1, 0, 0, 0, shade(col, 1.08), [0]); const ring = []; for (let k = 0; k <= seg; k++) { const a = k / seg * 6.2832; ring.push(this.vert(x + Math.cos(a) * r, y1, z + Math.sin(a) * r, 0, 1, 0, 0, 0, shade(col, 1.08), [0])); }
      for (let k = 0; k < seg; k++) this.tri(c, ring[k + 1], ring[k]); }
  }
  // roofs over a w (x) by d (z) rectangle centred on (cx, cz) at eave height y, with overhang o, pitch in radians
  // kind: 'gable' (ridge along x), 'hip', 'skillion' (falls towards -z), 'flat'. wallCol/wallFac fill gable ends.
  roof(kind, cx, cz, w, d, y, pitch, o, col, rfac, wallCol, wallFac, fasciaCol) {
    const x0 = cx - w / 2 - o, x1 = cx + w / 2 + o, z0 = cz - d / 2 - o, z1 = cz + d / 2 + o, hd = d / 2 + o, t = Math.tan(pitch), sl = 1 / Math.cos(pitch);
    const nrm = (nx, ny, nz) => { const l = Math.hypot(nx, ny, nz); return [nx / l, ny / l, nz / l]; };
    const ye = y - o * t; // eave edge sits a little lower than the wall top
    if (kind === 'flat') { this.box(cx - w / 2 - 0.15, cx + w / 2 + 0.15, y, y + 0.9, cz - d / 2 - 0.15, cz + d / 2 + 0.15, fasciaCol, [0], 'XxZz');
      this.quad([[cx - w / 2, y + 0.25, cz + d / 2], [cx + w / 2, y + 0.25, cz + d / 2], [cx + w / 2, y + 0.25, cz - d / 2], [cx - w / 2, y + 0.25, cz - d / 2]], [0, 1, 0], [[-w / 2, d], [w / 2, d], [w / 2, 0], [-w / 2, 0]], col, rfac);
      // parapet inner faces and cap
      this.box(cx - w / 2 - 0.15, cx + w / 2 + 0.15, y + 0.9, y + 1.0, cz - d / 2 - 0.15, cz + d / 2 + 0.15, shade(fasciaCol, 1.1), [0], 'Y'); return y + 1; }
    if (kind === 'skillion') { const h = (d + 2 * o) * t, yT = ye + h;
      this.quad([[x0, ye, z1], [x1, ye, z1], [x1, yT, z0], [x0, yT, z0]], nrm(0, 1, t), [[x0 - cx, 0], [x1 - cx, 0], [x1 - cx, (d + 2 * o) * sl], [x0 - cx, (d + 2 * o) * sl]], col, rfac);
      this.quad([[x0, ye - 0.25, z1], [x1, ye - 0.25, z1], [x1, ye, z1], [x0, ye, z1]], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], fasciaCol, [0]);
      // the high wall rises to meet the roof: side triangles in wall material
      const yw = y; for (const sx of [-1, 1]) { const xx = cx + sx * w / 2; const a = this.vert(xx, yw, cz + d / 2, sx, 0, 0, sx * d / 2, yw - this.fy, wallCol, [wallFac[0], wallFac[1], wallFac[2], 0]), b = this.vert(xx, yw, cz - d / 2, sx, 0, 0, -sx * d / 2, yw - this.fy, wallCol, [wallFac[0], wallFac[1], wallFac[2], 0]), c = this.vert(xx, yw + d * t, cz - d / 2, sx, 0, 0, -sx * d / 2, yw + d * t - this.fy, wallCol, [wallFac[0], wallFac[1], wallFac[2], 0]); sx > 0 ? this.tri(a, b, c) : this.tri(a, c, b); }
      this.box(cx - w / 2, cx + w / 2, yw, yw + d * t, cz - d / 2 - 0.01, cz - d / 2, wallCol, [wallFac[0], wallFac[1], wallFac[2]], 'z');
      return yT; }
    const h = hd * t, yR = ye + h;
    if (kind === 'gable') {
      this.quad([[x0, ye, z1], [x1, ye, z1], [x1, yR, cz], [x0, yR, cz]], nrm(0, 1, t), [[x0 - cx, 0], [x1 - cx, 0], [x1 - cx, hd * sl], [x0 - cx, hd * sl]], col, rfac);
      this.quad([[x1, ye, z0], [x0, ye, z0], [x0, yR, cz], [x1, yR, cz]], nrm(0, 1, -t), [[cx - x1, 0], [cx - x0, 0], [cx - x0, hd * sl], [cx - x1, hd * sl]], col, rfac);
      // gable ends in wall material, and barge boards along the verges
      for (const sx of [-1, 1]) { const xx = cx + sx * w / 2, wf = [wallFac[0], wallFac[1], wallFac[2], 0];
        const a = this.vert(xx, y, cz + d / 2, sx, 0, 0, sx * d / 2, y - this.fy, wallCol, wf), b = this.vert(xx, y, cz - d / 2, sx, 0, 0, -sx * d / 2, y - this.fy, wallCol, wf), c = this.vert(xx, y + (d / 2) * t, cz, sx, 0, 0, 0, y + d / 2 * t - this.fy, wallCol, wf); sx > 0 ? this.tri(a, b, c) : this.tri(a, c, b);
      }
    } else { // hip: ridge along x shortened by half the depth at each end
      const rx0 = Math.min(cx, x0 + hd), rx1 = Math.max(cx, x1 - hd);
      this.quad([[x0, ye, z1], [x1, ye, z1], [rx1, yR, cz], [rx0, yR, cz]], nrm(0, 1, t), [[x0 - cx, 0], [x1 - cx, 0], [rx1 - cx, hd * sl], [rx0 - cx, hd * sl]], col, rfac);
      this.quad([[x1, ye, z0], [x0, ye, z0], [rx0, yR, cz], [rx1, yR, cz]], nrm(0, 1, -t), [[cx - x1, 0], [cx - x0, 0], [cx - rx0, hd * sl], [cx - rx1, hd * sl]], col, rfac);
      const a = this.vert(x1, ye, z1, ...nrm(t, 1, 0), z1 - cz, 0, col, rfac), b = this.vert(x1, ye, z0, ...nrm(t, 1, 0), z0 - cz, 0, col, rfac), c = this.vert(rx1, yR, cz, ...nrm(t, 1, 0), 0, hd * sl, col, rfac); this.tri(a, b, c);
      const a2 = this.vert(x0, ye, z0, ...nrm(-t, 1, 0), cz - z0, 0, col, rfac), b2 = this.vert(x0, ye, z1, ...nrm(-t, 1, 0), cz - z1, 0, col, rfac), c2 = this.vert(rx0, yR, cz, ...nrm(-t, 1, 0), 0, hd * sl, col, rfac); this.tri(a2, b2, c2);
    }
    // fascia and gutter round the eaves, and the soffit underneath
    const fz = (z, nz) => this.quad(nz > 0 ? [[x0, ye - 0.24, z], [x1, ye - 0.24, z], [x1, ye + 0.02, z], [x0, ye + 0.02, z]] : [[x1, ye - 0.24, z], [x0, ye - 0.24, z], [x0, ye + 0.02, z], [x1, ye + 0.02, z]], [0, 0, nz], [[0, 0], [1, 0], [1, 1], [0, 1]], fasciaCol, [0]);
    fz(z1, 1); fz(z0, -1);
    if (kind === 'hip') { this.quad([[x1, ye - 0.24, z1], [x1, ye - 0.24, z0], [x1, ye + 0.02, z0], [x1, ye + 0.02, z1]], [1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], fasciaCol, [0]); this.quad([[x0, ye - 0.24, z0], [x0, ye - 0.24, z1], [x0, ye + 0.02, z1], [x0, ye + 0.02, z0]], [-1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], fasciaCol, [0]); }
    this.quad([[x0, ye - 0.24, z0], [x1, ye - 0.24, z0], [x1, ye - 0.24, z1], [x0, ye - 0.24, z1]], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], shade(fasciaCol, 0.7), [0]);
    return yR;
  }
  geometry() { if (!this.v) return null; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.P.out(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N.out(), 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this.U.out(), 2)); g.setAttribute('color', new THREE.BufferAttribute(this.Cl.out(), 3, true)); g.setAttribute('fac', new THREE.BufferAttribute(this.F.out(), 4, false));
    g.setIndex(new THREE.BufferAttribute(this.I.out(), 1)); g.computeBoundingSphere();
    // static: once on the GPU the CPU copy is not needed
    for (const a of [...Object.values(g.attributes), g.index]) a.onUpload(function () { this.array = null; });
    this.P = this.N = this.U = this.Cl = this.F = this.I = null; return g; }
}

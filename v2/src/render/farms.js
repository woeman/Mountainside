// The farms on the ground (plan in geo/farms.js): crop paddocks drawn exactly on the terrain's triangles with
// drill rows, sprayer tramlines, headlands, windrows and ploughed furrows that change with the season; fences of
// star pickets, timber strainers and wire round every paddock; homestead yards with the Meshy weatherboard
// homestead, hay sheds stacked with round bales, machinery sheds, woolsheds, silos, tanks, cattle and sheep yards,
// pine windbreaks and a ute; and out in the paddocks dams with earth banks, windmills that turn in the wind with
// their tanks and troughs, big old paddock gums (from Will's Kurrajong Downs models), round bales lying in the hay
// paddocks, mobs of cattle and sheep that graze inside their fences, a few emus, and tractors working the
// fallow ground in long passes with dust behind them. Near detail is only built into the scene for the farms
// close to the camera. Display only.
import * as THREE from 'three';
import * as T from '../geo/terrain.js';
import { farmPlan, CROPS, CROP_ID, inQuad } from '../geo/farms.js';
import { makeRng, clamp, monthOf } from '../core/util.js';
import { ArchGeo, lin, shade } from './archgeo.js';
import { surfaceMaterial, roofMaterial, plainMaterial, SURF, ROOF } from './materials.js';
import { hasMeshy, meshyGeometry, meshyTexture } from './meshy.js';
import { ModelSet } from './cars.js';
import { terrainY } from './estate.js';

const { W, H, CELL } = T;
const NEAR_R = 1100;   // metres from a farm's land within which its fences, bales and small things are shown

// crop colours (linear) through the year: [Jan..Dec] keyed per crop. Southern seasons: winter crops sown in
// autumn, green through winter, flowering (canola) in spring, ripening gold in early summer, harvested to stubble.
const HEX = {
  pasture: 0x4b5a2c,
  wheat: [0xa89a62, 0xa89a62, 0x6d5a40, 0x6a5840, 0x5e7a34, 0x4f7a2c, 0x4a7428, 0x4d7b2a, 0x5c862f, 0x83903c, 0xb5a254, 0xc3a95e],
  barley: [0xb4a46c, 0xb4a46c, 0x6d5a40, 0x6a5840, 0x627c36, 0x55802e, 0x4f7a2c, 0x56822e, 0x6b8a34, 0x9a9a4a, 0xc2b06a, 0xcab673],
  oats: [0x9a9258, 0x8f8a52, 0x6d5a40, 0x5e7434, 0x58782f, 0x52762c, 0x50762b, 0x58802f, 0x6a8833, 0x82913e, 0x9fa04c, 0xa49c56],
  canola: [0x8a7c50, 0x8a7c50, 0x6d5a40, 0x55702e, 0x4b6c2c, 0x456a2a, 0x4c7030, 0x8a9a2c, 0xd9c21c, 0xe2c81e, 0x9a9040, 0x8f8248],
  lucerne: [0x4a7428, 0x4e7228, 0x557a2c, 0x587a2e, 0x5a7430, 0x5e7034, 0x627036, 0x5a7430, 0x4e7a2a, 0x447a26, 0x427826, 0x467626],
  fallow: 0x5a4532,
  hay: [0xa8a070, 0xa8a070, 0x8f9050, 0x7a8a44, 0x6e8a3a, 0x6a883a, 0x6a883a, 0x6e8c3a, 0x7a9040, 0x96a04a, 0xbdb27a, 0xb6ab74],
  stubble: [0xb8a26a, 0xb4a068, 0xa89866, 0x8c7c52, 0x6d5a40, 0x6a5840, 0x6a5a40, 0x6a5a40, 0x6c5c42, 0x8a7a50, 0xbaa46c, 0xbca66e],
};
// scaled to the satellite image's brightness (the terrain's albedo is dark: 10 m pixels of real land)
const cropCol = (crop, m) => { const h = HEX[crop]; return new THREE.Color(Array.isArray(h) ? h[m] : h).multiplyScalar(crop === 'canola' ? 0.5 : 0.42); };

// ---------------------------------------------------------------------------------------------------- crop ground
function cropMaterial(world) {
  const u = { uCrop: { value: CROPS.map(c => cropCol(c, 10)) }, uDetail: { value: world.detailTex }, uMonth: { value: 10 } };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fp; varying vec4 vFp; varying vec3 vWp2;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFp = fp; vWp2 = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 uCrop[${CROPS.length}]; uniform sampler2D uDetail; uniform float uMonth; varying vec4 vFp; varying vec3 vWp2;
      // a stripe pattern of period p along coordinate s, antialiased: fades to its mean once a stripe is under ~2 px
      float stripe(float s, float p, float w) { float fw = fwidth(s) / p; float f = abs(fract(s / p) - 0.5) * 2.0; float v = smoothstep(w - fw, w + fw, f); return mix(v, w, smoothstep(0.25, 0.6, fw)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { int id = int(vFp.x + 0.5); float ang = vFp.y, seed = vFp.z, edge = vFp.w; vec2 p = vWp2.xz;
        vec2 dir = vec2(cos(ang), sin(ang)), nrm = vec2(-dir.y, dir.x); float s = dot(p, nrm), t = dot(p, dir);
        float camD = length(vWp2 - cameraPosition);
        float n1 = texture2D(uDetail, p / 160.0 + seed * 7.0).r, n2 = texture2D(uDetail, p / 37.0 + seed * 3.0).r, n3 = texture2D(uDetail, p / 5.0).r;
        vec3 c = uCrop[id] * (0.86 + 0.28 * n1) * (0.94 + 0.12 * n2);
        float rows = 1.0;
        bool head = edge < 11.0;                          // headland: the turning strip worked round the edge
        float rs = head ? edge : s;
        if (id == 6) {        // fallow: ploughed furrows, dark troughs, a lighter turned crest; wetter patches
          rows = mix(0.72, 1.12, stripe(rs, 1.4, 0.45)); c *= mix(0.85, 1.1, n2);
        } else if (id == 7) { // hay: mown, with raked windrows every 7 m
          float wr = 1.0 - stripe(rs + 2.0, 7.0, 0.78); rows = mix(1.06, 0.78, wr); c = mix(c, c * vec3(0.9, 1.04, 0.8), wr);
        } else if (id == 8) { // stubble: header passes in alternating light and dark bands (straw lies the way it was cut)
          rows = mix(0.9, 1.1, step(0.5, fract(rs / 10.0))) * mix(0.9, 1.05, stripe(rs, 0.35, 0.5));
        } else if (id > 0) {  // standing crop: drill rows, and the sprayer's tramlines every 24 m
          rows = mix(0.82, 1.06, stripe(rs, id == 4 ? 0.5 : 0.22, 0.4));
          float tl = 1.0 - min(stripe(rs + 1.0, 24.0, 0.95), stripe(rs - 1.0, 24.0, 0.95));
          rows *= 1.0 - tl * 0.38; c = mix(c, vec3(0.16, 0.13, 0.09), tl * 0.45);
          if (id == 4) c = mix(c, c * vec3(1.15, 1.08, 0.5), smoothstep(0.55, 0.8, n3) * 0.4);   // canola: flower heads, patchy
          if (id == 1 || id == 2) c *= 0.94 + 0.12 * smoothstep(0.3, 0.7, texture2D(uDetail, vec2(t, s) / 9.0).r);  // wind-combed sheen
        }
        if (head && id != 6) c *= 0.93;
        c *= rows;
        // a soft darker rim against the fence where the tractor could not reach
        c = mix(c * 0.78, c, smoothstep(0.4, 2.2, edge));
        diffuseColor.rgb = c;
      }`);
  };
  m.customProgramCacheKey = () => 'farm-crop-v1';
  m.userData.u = u; return m;
}

// Sutherland-Hodgman clip of a polygon against a convex quad (both in grid coordinates, quad counter-clockwise)
function clip(poly, quad) {
  let out = poly;
  for (let e = 0; e < 4 && out.length; e++) { const [ax, ay] = quad[e], [bx, by] = quad[(e + 1) % 4], side = (p) => (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax);
    const inp = out; out = [];
    for (let k = 0; k < inp.length; k++) { const P = inp[k], Q = inp[(k + 1) % inp.length], sp = side(P), sq = side(Q);
      if (sp >= 0) out.push(P); if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); } } }
  return out;
}
const ccw = q => { let a = 0; for (let k = 0; k < 4; k++) { const [x0, y0] = q[k], [x1, y1] = q[(k + 1) % 4]; a += x0 * y1 - x1 * y0; } return a > 0 ? q : [...q].reverse(); };
const edgeDist = (q, x, y) => { let m = 1e9; for (let k = 0; k < 4; k++) { const [ax, ay] = q[k], [bx, by] = q[(k + 1) % 4], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, t = clamp(((x - ax) * dx + (y - ay) * dy) / L, 0, 1); m = Math.min(m, Math.hypot(x - ax - dx * t, y - ay - dy * t)); } return m * CELL; };

// the crop paddocks of one farm as one mesh lying exactly on the terrain mesh
function cropGeometry(world, paddocks) {
  const tp = world.tGeo.attributes.position, tn = world.tGeo.attributes.normal, step = world.q === 'low' ? 2 : 1, tw = world.tW, th = world.tH;
  const P = [], N = [], F = [], I = [];
  const vx = (x, y) => [x * step + 0.5, y * step + 0.5];  // terrain vertex -> grid coordinates
  for (const p of paddocks) {
    const q = ccw(p.poly), xs = q.map(v => v[0]), ys = q.map(v => v[1]), id = CROP_ID[p.crop];
    const x0 = clamp(Math.floor((Math.min(...xs) - 0.5) / step), 0, tw - 2), x1 = clamp(Math.ceil((Math.max(...xs) - 0.5) / step), 0, tw - 2);
    const y0 = clamp(Math.floor((Math.min(...ys) - 0.5) / step), 0, th - 2), y1 = clamp(Math.ceil((Math.max(...ys) - 0.5) / step), 0, th - 2);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const ia = cy * tw + cx, ib = (cy + 1) * tw + cx, ic = (cy + 1) * tw + cx + 1, id_ = cy * tw + cx + 1;
      for (const tri of [[ia, id_, ib], [ib, id_, ic]]) {
        const G = tri.map(i => vx(i % tw, (i / tw) | 0)), poly = clip(G, q); if (poly.length < 3) continue;
        // barycentric weights within the source triangle for height and normal
        const [A, B, C] = G, det = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
        const base = P.length / 3;
        for (const [x, y] of poly) { const l1 = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / det, l2 = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / det, l3 = 1 - l1 - l2, w = [l1, l2, l3];
          let hy = 0, nx = 0, ny = 0, nz = 0; tri.forEach((i, k) => { hy += tp.getY(i) * w[k]; nx += tn.getX(i) * w[k]; ny += tn.getY(i) * w[k]; nz += tn.getZ(i) * w[k]; });
          P.push(T.gx2wx(x), hy + 0.05, T.gy2wz(y)); const nl = Math.hypot(nx, ny, nz) || 1; N.push(nx / nl, ny / nl, nz / nl); F.push(id, p.rowAng, p.seed, edgeDist(q, x, y)); }
        // the terrain's triangles face up with this winding once mapped to world x/z (grid y = world z)
        for (let k = 1; k + 1 < poly.length; k++) I.push(base, base + k + 1, base + k);
      } } }
  if (!I.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('fp', new THREE.Float32BufferAttribute(F, 4));
  g.setIndex(I); g.computeBoundingSphere(); return g;
}

// --------------------------------------------------------------------------------------------- small geometries
function baleGeometry() { const g = new THREE.CylinderGeometry(0.78, 0.78, 1.25, 14, 1); g.rotateZ(Math.PI / 2); g.translate(0, 0.74, 0); return g; }
function pineGeometry(lod) {
  const parts = [], trunk = new THREE.CylinderGeometry(0.12, 0.2, 3, 5); trunk.translate(0, 1.5, 0); parts.push([trunk, 0x4a3a2c]);
  const tiers = lod ? [[1.4, 3.0, 4.6]] : [[1.2, 3.2, 2.6], [2.0, 3.0, 3.2], [3.0, 2.6, 3.6], [4.0, 2.0, 3.6], [5.0, 1.3, 3.0]];
  for (const [y, r, h] of tiers) { const c = new THREE.ConeGeometry(r * (lod ? 1.25 : 1), h, lod ? 6 : 8); c.translate(0, y + h / 2, 0); parts.push([c, 0x24361f]); }
  const all = parts.map(([g, hex]) => { const n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(hex); for (let i = 0; i < n; i++) { const k = 0.8 + 0.4 * ((i * 7919) % 13) / 13; col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; });
  const n = all.reduce((a, g) => a + g.attributes.position.count, 0), Pp = new Float32Array(n * 3), Nn = new Float32Array(n * 3), Cc = new Float32Array(n * 3); let o = 0;
  for (const g of all) { Pp.set(g.attributes.position.array, o * 3); Nn.set(g.attributes.normal.array, o * 3); Cc.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Pp, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); g.computeBoundingSphere(); return g;
}
// a windmill fan: 14 curved sheet-steel sails on a ring, facing +z
function fanGeometry() {
  const P = [], n = 14, R0 = 0.35, R1 = 1.9; for (let k = 0; k < n; k++) { const a0 = k / n * 6.2832, a1 = a0 + 0.3; for (const [ra, rb] of [[R0, R1]]) { const p = (r, a, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
      const A = p(ra, a0, 0), B = p(rb, a0, 0.05), C = p(rb, a1, 0.25), D = p(ra, a1, 0.12); P.push(...A, ...B, ...C, ...A, ...C, ...D); } }
  // the ring and hub
  for (let k = 0; k < 24; k++) { const a0 = k / 24 * 6.2832, a1 = (k + 1) / 24 * 6.2832; for (const r of [R1 * 0.98]) { P.push(Math.cos(a0) * r, Math.sin(a0) * r, 0.03, Math.cos(a1) * r, Math.sin(a1) * r, 0.03, Math.cos(a1) * (r - 0.07), Math.sin(a1) * (r - 0.07), 0.03); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}
function dustTexture() { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); }

// ------------------------------------------------------------------------------------------------- the farms
export function buildFarms(world) {
  const plan = farmPlan(), q = world.q, K = { low: 0.35, mid: 0.65, medium: 0.65, high: 1 }[q] ?? 0.65, wy = world.wy;
  const hY = (gx, gy) => terrainY(world, gx, gy), group = new THREE.Group(); group.name = 'farms'; world.scene.add(group);
  const cropMat = cropMaterial(world), mats = [surfaceMaterial(), roofMaterial(), plainMaterial()];
  const lineMat = new THREE.LineBasicMaterial({ color: 0x7a7670, transparent: true, opacity: 0.4 });
  const postMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const baleMat = new THREE.MeshStandardMaterial({ color: 0xb9a466, roughness: 1 }), pineMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2f3c38, roughness: 0.12, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const earthMat = new THREE.MeshStandardMaterial({ color: 0x5e4a36, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const trackMat = new THREE.MeshStandardMaterial({ color: 0x8a7658, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -5 });
  const fanMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a2, roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide });
  const r = makeRng(31337).next, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
  const stats = { farms: plan.farms.length, paddocks: 0, cropTris: 0, posts: 0, bales: 0, dams: 0, windmills: 0, gums: 0, pines: 0, cattle: 0, sheep: 0, emus: 0, tractors: 0 };

  // shared instanced models with near/far detail levels
  const mk = (name, mat) => ({ lods: [meshyGeometry(name, 0), meshyGeometry(name, 1)], mat: mat || new THREE.MeshStandardMaterial({ map: meshyTexture(name), roughness: 0.85, metalness: 0 }) });
  const have = n => hasMeshy(n);
  const big = [];   // [kind, gx, gy, yaw, scale] for homesteads, utes, parked tractors, paddock gums, pines
  const stock = []; // grazing animals: { sp, x, z, h, s, t, v, pad }
  const workers = []; // working tractors
  const windmills = [];
  const farms = [];

  for (const f of plan.farms) {
    const fr = makeRng(f.yard.gx * 1000 + f.yard.gy | 0).next;
    const near = new THREE.Group(); near.visible = false; group.add(near);
    const xs = f.paddocks.flatMap(p => p.poly.map(v => v[0])), ys = f.paddocks.flatMap(p => p.poly.map(v => v[1]));
    const F = { f, near, bb: [T.gx2wx(Math.min(...xs)), T.gy2wz(Math.min(...ys)), T.gx2wx(Math.max(...xs)), T.gy2wz(Math.max(...ys))], stock: [], workers: [], windmills: [] };
    farms.push(F); stats.paddocks += f.paddocks.length;
    // crops
    const crops = f.paddocks.filter(p => p.crop !== 'pasture'); const cg = cropGeometry(world, crops);
    if (cg) { const m = new THREE.Mesh(cg, cropMat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); stats.cropTris += cg.index.count / 3; }

    // ---- fences: a star picket every ~4.5 m, a timber post every fifth, a strainer at each corner; three wires
    const posts = [], wires = [];
    for (const [a, b] of f.fences) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) * CELL, n = Math.max(1, Math.round(L / 4.5)); let prev = null;
      for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n, g = hY(x, y), wx = T.gx2wx(x), wz = T.gy2wz(y), kind = k === 0 || k === n ? 2 : k % 5 === 0 ? 1 : 0;
        posts.push([wx, g, wz, kind]); if (prev) for (const hh of [0.42, 0.78, 1.08]) wires.push(prev[0], prev[1] + hh, prev[2], wx, g + hh, wz); prev = [wx, g, wz]; } }
    { const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0); const im = new THREE.InstancedMesh(geo, postMat, posts.length); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(posts.length * 3), 3);
      posts.forEach(([x, y, z, k], i) => { const w = k === 2 ? 0.2 : k === 1 ? 0.12 : 0.05, h = k === 2 ? 1.4 : k === 1 ? 1.2 : 1.15; Q.setFromAxisAngle(up, fr() * 3); V.set(x, y - 0.1, z); S.set(w, h + 0.1, w); M.compose(V, Q, S); im.setMatrixAt(i, M); im.setColorAt(i, C.setHex(k ? 0x6b5d4c : 0x3a3a38).multiplyScalar(0.85 + fr() * 0.3)); });
      im.castShadow = q === 'high'; im.receiveShadow = true; near.add(im); stats.posts += posts.length; S.set(1, 1, 1); }
    { const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); near.add(new THREE.LineSegments(lg, lineMat)); }

    // ---- the homestead yard, in its own frame: +z towards the road
    const Y = f.yard, yawYard = Y.rx != null ? Math.atan2(Y.rx - Y.gx, Y.ry - Y.gy) : f.ang; // angle from +z (grid y) to the road
    const toG = (lx, lz) => { const c = Math.cos(yawYard), s = Math.sin(yawYard); return [Y.gx + (lx * c + lz * s) / CELL, Y.gy + (-lx * s + lz * c) / CELL]; };
    const yawW = -yawYard; // world yaw for an object whose front (+z) faces the road
    const A = new ArchGeo(), R = new ArchGeo(), Pl = new ArchGeo(), yardY = hY(Y.gx, Y.gy);
    const put = (geo, lx, lz, yaw) => { const [gx, gy] = toG(lx, lz); geo.frame(T.gx2wx(gx), 0, T.gy2wz(gy), yawW + (yaw || 0), 0); return hY(gx, gy); };
    const corr = [SURF.corrugated, 3, 0.4], timber = [SURF.timber, 3, 0.6], roofC = [ROOF.corrugated, 0, 0.5];
    const silverRoof = lin(0x9aa0a0), rustRoof = lin(0x8a5a40), greenWall = lin(0x5c6b55), greyWall = lin(0x8c9090), redRoof = lin(0x8e3b2e);
    // homestead (Meshy) facing the road, with its tanks behind
    big.push(['homestead', ...toG(0, 0), yawW, 1]);
    for (const [lx, lz] of [[-13, -8], [-17, -8]]) { const y = put(Pl, lx, lz); A.frame(Pl.ox, 0, Pl.oz, 0, 0); A.cyl(0, 0, y - 0.1, y + 2.6, 1.8, lin(0x8f9494), corr, 14, true); }
    // hay shed: open steel frame, curved-look low gable roof, stacked round bales
    { const lx = 34, lz = -14, w = 24, d = 11, hh = 6.2, y = put(A, lx, lz) - 0.15; put(R, lx, lz); put(Pl, lx, lz);
      for (let i = 0; i <= 4; i++) for (const zz of [-d / 2, d / 2]) Pl.post(-w / 2 + i * w / 4, zz, y, y + hh, 0.13, lin(0x6f7478));
      R.roof('gable', 0, 0, w, d, y + hh, 0.22, 0.4, silverRoof, roofC, greyWall, corr, lin(0x7a8080));
      A.box(-w / 2, w / 2, y + hh, y + hh + 0.01, -d / 2, -d / 2 + 0.02, greyWall, corr, 'z');
      const bales = []; for (let tier = 0; tier < 2; tier++) for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) if (fr() < 0.85 - tier * 0.25) bales.push([lx - w / 2 + 1.3 + i * 2.2, lz - d / 2 + 1.6 + j * 2.0 + (tier ? 1 : 0), tier]);
      F.shedBales = bales.map(([a, b, t]) => [...toG(a, b), t]); }
    // machinery shed: three closed sides of corrugated iron, open to the yard, skillion roof
    { const lx = 34, lz = 14, w = 27, d = 12, hh = 5.2, y = put(A, lx, lz) - 0.15; put(R, lx, lz);
      A.box(-w / 2, w / 2, y, y + hh, -d / 2, -d / 2 + 0.1, greenWall, corr, 'Zz'); A.box(-w / 2, -w / 2 + 0.1, y, y + hh, -d / 2, d / 2, greenWall, corr, 'Xx'); A.box(w / 2 - 0.1, w / 2, y, y + hh, -d / 2, d / 2, greenWall, corr, 'Xx');
      R.roof('skillion', 0, 0, w, d, y + hh, 0.1, 0.3, rustRoof, roofC, greenWall, corr, lin(0x6a5a48));
      big.push(['tractor', ...toG(lx - 6, lz + 1), yawW + Math.PI / 2, 1]); }
    // woolshed and sheep yards (sheep and mixed farms), cattle yards with a loading ramp (cattle and mixed)
    if (f.kind === 'sheep' || f.kind === 'mixed') { const lx = -40, lz = -12, w = 30, d = 13, y = put(A, lx, lz) + 1.0; put(R, lx, lz); put(Pl, lx, lz);
      for (let i = 0; i <= 6; i++) for (const zz of [-d / 2, 0, d / 2]) Pl.post(-w / 2 + i * w / 6, zz, y - 1.3, y, 0.15, lin(0x5a5048));
      A.box(-w / 2, w / 2, y, y + 3.4, -d / 2, d / 2, lin(0x8d8a82), [SURF.corrugated, 3, 0.7], 'XxZz'); R.roof('gable', 0, 0, w, d, y + 3.4, 0.42, 0.5, rustRoof, roofC, lin(0x8d8a82), [SURF.corrugated, 3, 0.7], lin(0x6a5a48));
      F.yards = [[...toG(-40, 8), yawYard, 22, 14, 3]]; }
    if (f.kind === 'cattle' || f.kind === 'mixed') { F.yards = (F.yards || []).concat([[...toG(-36, 24), yawYard, 26, 18, 4]]);
      const y = put(Pl, -50, 30); Pl.box(-1.4, 1.4, y, y + 1.1, -4, 4, lin(0x6b5d4c), [0]); }
    // silos on cropping and mixed farms
    if (f.kind === 'cropping' || f.kind === 'mixed') { const n = f.kind === 'cropping' ? 4 : 2;
      for (let k = 0; k < n; k++) { const y = put(A, 14 + k * 6, -32) - 0.2; put(R, 14 + k * 6, -32); A.cyl(0, 0, y, y + 1.6, 2.5, lin(0x7b7f80), [0], 14, false); A.cyl(0, 0, y + 1.6, y + 11, 2.5, lin(0xa8aeae), corr, 16, false);
        // the cone roof, as a hip-free cone of quads
        const top = y + 13, base = y + 11, seg = 16; for (let s = 0; s < seg; s++) { const a0 = s / seg * 6.2832, a1 = (s + 1) / seg * 6.2832; R.quad([[Math.cos(a0) * 2.6, base, Math.sin(a0) * 2.6], [0, top, 0], [0, top, 0], [Math.cos(a1) * 2.6, base, Math.sin(a1) * 2.6]].reverse(), [Math.cos((a0 + a1) / 2) * 0.6, 0.8, Math.sin((a0 + a1) / 2) * 0.6], [[0, 0], [0, 1], [1, 1], [1, 0]], silverRoof, roofC); } } }
    // the farm ute in the yard
    if (have('ute')) big.push(['ute', ...toG(8, 11), yawW + 0.4 + fr() * 0.6, 1]);
    // pine windbreak behind the house, and a second row down one side
    for (let k = -8; k <= 8; k++) big.push(['pine', ...toG(k * 6.5 + (fr() - 0.5) * 2.5, -42 + (fr() - 0.5) * 2.5), fr() * 6.28, 0.7 + fr() * 0.7]);
    for (let k = 0; k < 7; k++) big.push(['pine', ...toG(-62 + (fr() - 0.5) * 2.5, -34 + k * 7), fr() * 6.28, 0.65 + fr() * 0.7]);
    // garden gums near the house
    for (let k = 0; k < 3; k++) { const sd = k % 2 ? 1 : -1; big.push(['gum', ...toG(sd * (17 + fr() * 8), -6 + fr() * 14), fr() * 6.28, 7 + fr() * 4]); }
    for (const [geo, mi] of [[A, 0], [R, 1], [Pl, 2]]) { const g = geo.geometry(); if (!g) continue; const m = new THREE.Mesh(g, mats[mi]); m.castShadow = q !== 'low'; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); }

    // ---- yard gravel and the drive from the road; farm tracks along a few fences
    { const pts = []; if (Y.rx != null) { const n = Math.max(2, Math.ceil(Math.hypot(Y.gx - Y.rx, Y.gy - Y.ry) * CELL / 8)); for (let k = 0; k <= n; k++) pts.push([Y.rx + (Y.gx - Y.rx) * k / n, Y.ry + (Y.gy - Y.ry) * k / n]); }
      const tracks = pts.length ? [pts] : [];
      // a track out from the yard along the fence lines nearest it
      const fl = [...f.fences].sort((a, b) => Math.hypot((a[0][0] + a[1][0]) / 2 - Y.gx, (a[0][1] + a[1][1]) / 2 - Y.gy) - Math.hypot((b[0][0] + b[1][0]) / 2 - Y.gx, (b[0][1] + b[1][1]) / 2 - Y.gy)).slice(0, 3);
      for (const [a, b] of fl) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L * 0.15, ny = (b[0] - a[0]) / L * 0.15, n = Math.ceil(L * CELL / 10), t = []; for (let k = 0; k <= n; k++) t.push([a[0] + (b[0] - a[0]) * k / n + nx, a[1] + (b[1] - a[1]) * k / n + ny]); tracks.push(t); }
      const P = [], I = [];
      for (const t of tracks) for (let k = 0; k + 1 < t.length; k++) { const [x0, y0] = t[k], [x1, y1] = t[k + 1], L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L * 1.7 / CELL, ny = (x1 - x0) / L * 1.7 / CELL, b = P.length / 3;
        for (const [x, y] of [[x0 - nx, y0 - ny], [x0 + nx, y0 + ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny]]) P.push(T.gx2wx(x), hY(x, y) + 0.12, T.gy2wz(y));
        I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      // the yard apron: a rough disc of gravel ~40 m across
      { const b = P.length / 3, n = 18; P.push(T.gx2wx(Y.gx), yardY + 0.12, T.gy2wz(Y.gy)); for (let k = 0; k <= n; k++) { const a = k / n * 6.2832, rr = (20 + Math.sin(k * 2.3) * 4) / CELL, x = Y.gx + Math.cos(a) * rr * 1.3, y = Y.gy + Math.sin(a) * rr; P.push(T.gx2wx(x), hY(x, y) + 0.12, T.gy2wz(y)); }
        for (let k = 0; k < n; k++) I.push(b, b + 2 + k, b + 1 + k); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
      // tracks are flat ribbons: give them an up normal rather than the computed (sometimes flipped) one
      const nA = g.attributes.normal; for (let i = 0; i < nA.count; i++) nA.setXYZ(i, 0, 1, 0);
      const m = new THREE.Mesh(g, trackMat); m.receiveShadow = true; group.add(m); }

    // ---- in the paddocks
    const bales = [], dams = [];
    for (const p of f.paddocks) {
      const pr = makeRng((p.cx * 977 + p.cy * 131) | 0).next, at = (u, v) => { const P = p.poly; return [(1 - v) * ((1 - u) * P[0][0] + u * P[1][0]) + v * ((1 - u) * P[3][0] + u * P[2][0]), (1 - v) * ((1 - u) * P[0][1] + u * P[1][1]) + v * ((1 - u) * P[3][1] + u * P[2][1])]; };
      if (p.crop === 'hay') { // round bales lying in rows along the windrows
        const dir = [Math.cos(p.rowAng), Math.sin(p.rowAng)], nrm = [-dir[1], dir[0]];
        for (let s = -20; s <= 20; s++) for (let t = -20; t <= 20; t++) { if (pr() > 0.5 * K) continue; const x = p.cx + (dir[0] * t * 26 + nrm[0] * s * 21) / CELL + (pr() - 0.5) * 0.15, y = p.cy + (dir[1] * t * 26 + nrm[1] * s * 21) / CELL + (pr() - 0.5) * 0.15;
          if (!inQuad(p.poly, x, y) || !inQuad(p.poly.map(([a, b]) => [p.cx + (a - p.cx) * 0.9, p.cy + (b - p.cy) * 0.9]), x, y)) continue; bales.push([x, y, p.rowAng + (pr() - 0.5) * 0.3]); } }
      if (p.crop === 'pasture') {
        // one to three big old paddock gums, left standing for shade
        const ng = (pr() < 0.7 ? 1 : 0) + (pr() < 0.35 ? 1 : 0) + (pr() < 0.12 ? 1 : 0); for (let k = 0; k < ng; k++) { const [x, y] = at(0.15 + pr() * 0.7, 0.15 + pr() * 0.7); big.push(['gum', x, y, pr() * 6.28, 12 + pr() * 7]); }
        // and now and then a long-dead, bleached gum still standing (Kurrajong Downs' bare red gum)
        if (pr() < 0.3 && have('deadgum')) { const [x, y] = at(0.15 + pr() * 0.7, 0.15 + pr() * 0.7); big.push(['deadgum', x, y, pr() * 6.28, 10 + pr() * 5]); }
        // stock
        if (p.stock) { const sp = p.stock === 'cattle' ? 0 : 1, dens = sp ? 1 / 2600 : 1 / 9000, n = Math.round(clamp(p.area * dens, sp ? 18 : 6, sp ? 90 : 30) * K);
          const [hx, hy] = at(0.25 + pr() * 0.5, 0.25 + pr() * 0.5); // mobs keep together
          for (let k = 0; k < n; k++) { const a = pr() * 6.283, d = Math.sqrt(pr()) * (sp ? 2.2 : 3.0); let x = hx + Math.cos(a) * d, y = hy + Math.sin(a) * d; if (!inQuad(p.poly, x, y)) { x = hx; y = hy; }
            const an = { sp, x: T.gx2wx(x), z: T.gy2wz(y), h: pr() * 6.283, s: sp ? 1.45 * (0.85 + pr() * 0.3) : 1.45 * (0.9 + pr() * 0.2), t: pr() * 12, v: 0, pad: p, hx: T.gx2wx(hx), hz: T.gy2wz(hy), col: sp ? 0.9 + pr() * 0.2 : 0.8 + pr() * 0.35 }; stock.push(an); F.stock.push(an); } }
        if (!p.stock && pr() < 0.35 && have('emu')) { const [hx, hy] = at(0.3 + pr() * 0.4, 0.3 + pr() * 0.4), n = 2 + ((pr() * 4) | 0);
          for (let k = 0; k < n; k++) { const an = { sp: 2, x: T.gx2wx(hx) + (pr() - 0.5) * 30, z: T.gy2wz(hy) + (pr() - 0.5) * 30, h: pr() * 6.28, s: 0.9 + pr() * 0.2, t: pr() * 8, v: 0, pad: p, hx: T.gx2wx(hx), hz: T.gy2wz(hy), col: 0.9 + pr() * 0.2 }; stock.push(an); F.stock.push(an); } }
        if (p.dam) dams.push(p.dam);
        if (p.windmill) { const wm = { gx: p.windmill.gx, gy: p.windmill.gy, a: pr() * 6.28, spd: 2 + pr() * 2 }; windmills.push(wm); F.windmills.push(wm); }
      }
      if ((p.crop === 'fallow' || p.crop === 'stubble') && have('tractor') && !F.workers.length) { const w = { p, dir: p.rowAng, lane: -1, s: 0, t: 0, dust: [] }; workers.push(w); F.workers.push(w); }
    }
    // bales: one instanced mesh per farm (hay paddocks and the shed stack)
    { const all = bales.map(([x, y, a]) => [x, y, a, 0]).concat((F.shedBales || []).map(([x, y, t]) => [x, y, yawYard + Math.PI / 2, t]));
      if (all.length) { const im = new THREE.InstancedMesh(baleGeometry(), baleMat, all.length); all.forEach(([x, y, a, t], i) => { Q.setFromAxisAngle(up, -a); V.set(T.gx2wx(x), hY(x, y) - 0.05 + t * 1.5, T.gy2wz(y)); M.compose(V, Q, S); im.setMatrixAt(i, M); });
        im.castShadow = q !== 'low'; im.receiveShadow = true; near.add(im); stats.bales += all.length; } }
    // dams: a turkey-nest dam, water held up behind an earth bank
    for (const d of dams) { let top = -1e9; const rr = d.r / CELL; for (let k = 0; k < 16; k++) { const a = k / 16 * 6.2832; top = Math.max(top, hY(d.gx + Math.cos(a) * rr * 1.3, d.gy + Math.sin(a) * rr * 1.3)); } top = Math.max(top, hY(d.gx, d.gy));
      const wl = top + 0.35, seg = 28, Pw = [T.gx2wx(d.gx), wl, T.gy2wz(d.gy)], Iw = [], Pb = [], Ib = [];
      for (let k = 0; k <= seg; k++) { const a = k / seg * 6.2832, j = 1 + 0.08 * Math.sin(k * 1.7 + d.r), x = d.gx + Math.cos(a) * rr * j, y = d.gy + Math.sin(a) * rr * j; Pw.push(T.gx2wx(x), wl, T.gy2wz(y));
        const xo = d.gx + Math.cos(a) * (rr * j + 9 / CELL), yo = d.gy + Math.sin(a) * (rr * j + 9 / CELL), xi = d.gx + Math.cos(a) * (rr * j - 1 / CELL), yi = d.gy + Math.sin(a) * (rr * j - 1 / CELL);
        Pb.push(T.gx2wx(xi), wl - 0.3, T.gy2wz(yi), T.gx2wx(x + Math.cos(a) * 2.5 / CELL), wl + 0.5, T.gy2wz(y + Math.sin(a) * 2.5 / CELL), T.gx2wx(xo), hY(xo, yo) - 0.1, T.gy2wz(yo)); }
      for (let k = 0; k < seg; k++) { Iw.push(0, 2 + k, 1 + k); for (let ring = 0; ring < 2; ring++) { const a0 = k * 3 + ring, b0 = (k + 1) * 3 + ring; Ib.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1); } }
      const gw = new THREE.BufferGeometry(); gw.setAttribute('position', new THREE.Float32BufferAttribute(Pw, 3)); gw.setIndex(Iw); gw.computeVertexNormals(); const mw = new THREE.Mesh(gw, waterMat); mw.receiveShadow = true; group.add(mw);
      const gb = new THREE.BufferGeometry(); gb.setAttribute('position', new THREE.Float32BufferAttribute(Pb, 3)); gb.setIndex(Ib); gb.computeVertexNormals(); const nb = gb.attributes.normal; for (let i = 0; i < nb.count; i++) if (nb.getY(i) < 0) nb.setXYZ(i, -nb.getX(i), -nb.getY(i), -nb.getZ(i));
      const mb = new THREE.Mesh(gb, earthMat); mb.receiveShadow = true; mb.material.side = THREE.DoubleSide; group.add(mb); stats.dams++; }
    // windmills: steel lattice tower, a tank on a stand and a trough; the fan turns (see update)
    if (F.windmills.length) { const Wg = new ArchGeo(); const steel = lin(0x8c9092);
      for (const wm of F.windmills) { const y = hY(wm.gx, wm.gy); Wg.frame(T.gx2wx(wm.gx), 0, T.gy2wz(wm.gy), 0, 0); const hh = 9.5;
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const n = 6; for (let k = 0; k < n; k++) { const t0 = k / n, t1 = (k + 1) / n, w0 = 1.3 * (1 - t0) + 0.25 * t0, w1 = 1.3 * (1 - t1) + 0.25 * t1; Wg.box(sx * w0 - 0.04, sx * w0 + 0.04, y + t0 * hh, y + t1 * hh, sz * w0 - 0.04, sz * w0 + 0.04, steel, [0], 'XxZz'); } }
        for (let k = 1; k < 6; k++) { const t = k / 6, w = 1.3 * (1 - t) + 0.25 * t; Wg.box(-w, w, y + t * hh - 0.03, y + t * hh + 0.03, -w - 0.02, -w + 0.02, steel, [0], 'Zz'); Wg.box(-w, w, y + t * hh - 0.03, y + t * hh + 0.03, w - 0.02, w + 0.02, steel, [0], 'Zz'); Wg.box(-w - 0.02, -w + 0.02, y + t * hh - 0.03, y + t * hh + 0.03, -w, w, steel, [0], 'Xx'); Wg.box(w - 0.02, w + 0.02, y + t * hh - 0.03, y + t * hh + 0.03, -w, w, steel, [0], 'Xx'); }
        Wg.box(-0.3, 0.3, y + hh, y + hh + 0.5, -0.4, 0.6, steel, [0]); Wg.box(-0.05, 0.05, y + hh + 0.1, y + hh + 1.4, -3.2, -0.4, lin(0x9a9d9e), [0]); // head and tail vane
        Wg.cyl(4.5, 2, y + 2.4, y + 4.6, 1.6, lin(0x8f9494), [SURF.corrugated, 3, 0.3], 12, true); for (const [px, pz] of [[3.4, 1], [5.6, 1], [3.4, 3], [5.6, 3]]) Wg.post(px, pz, y - 0.2, y + 2.4, 0.08, lin(0x6b5d4c));
        Wg.box(1.5, 6.5, y, y + 0.55, -2.6, -1.8, lin(0x8a8f90), [0]); wm.hub = new THREE.Vector3(T.gx2wx(wm.gx), y + hh + 0.6, T.gy2wz(wm.gy) + 0.7); }
      const g = Wg.geometry(); const m = new THREE.Mesh(g, mats[2]); m.castShadow = q !== 'low'; m.receiveShadow = true; group.add(m);
      const fan = new THREE.InstancedMesh(fanGeometry(), fanMat, F.windmills.length); fan.castShadow = q !== 'low'; fan.frustumCulled = false; near.add(fan); F.fan = fan; stats.windmills += F.windmills.length; }
    // stockyards: timber rail pens
    if (F.yards) { const Yg = new ArchGeo(), wood = lin(0x7a6a56);
      for (const [gx, gy, ang, w, d, pens] of F.yards) { const y = hY(gx, gy); Yg.frame(T.gx2wx(gx), 0, T.gy2wz(gy), -ang, 0);
        const rails = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2.6)); for (let k = 0; k <= n; k++) Yg.post(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n, y - 0.2, y + 1.8, 0.09, wood); for (const hh of [0.5, 1.0, 1.5]) Yg.rail(x0, z0, x1, z1, y + hh, 0.05, shade(wood, 1.1)); };
        rails(-w / 2, -d / 2, w / 2, -d / 2); rails(-w / 2, d / 2, w / 2, d / 2); rails(-w / 2, -d / 2, -w / 2, d / 2); rails(w / 2, -d / 2, w / 2, d / 2); for (let k = 1; k < pens; k++) rails(-w / 2 + k * w / pens, -d / 2, -w / 2 + k * w / pens, d / 2); }
      const m = new THREE.Mesh(Yg.geometry(), mats[2]); m.castShadow = q === 'high'; m.receiveShadow = true; near.add(m); }
  }

  // ---- big instanced models: homesteads, utes, parked and working tractors, paddock gums, pines
  const KINDS = ['homestead', 'ute', 'tractor', 'gum', 'pine', 'deadgum'].filter(k => k === 'pine' || k === 'gum' ? true : have(k));
  const gumOk = have('paddockgum'), kinds = KINDS.map(k => k === 'pine' ? { lods: [pineGeometry(0), pineGeometry(1)], mat: pineMat } : k === 'gum' ? (gumOk ? mk('paddockgum') : { lods: [pineGeometry(0), pineGeometry(1)], mat: pineMat }) : mk(k));
  const caps = KINDS.map(k => big.filter(b => b[0] === k).length + (k === 'tractor' ? workers.length : 0));
  const set = new ModelSet(group, caps, { shadow: q !== 'low', near: 260, far: 9000, kinds });
  for (const [k, gx, gy, yaw, sc] of big) { const ki = KINDS.indexOf(k); if (ki < 0) continue; Q.setFromAxisAngle(up, yaw); V.set(T.gx2wx(gx), hY(gx, gy) - (k === 'gum' || k === 'deadgum' ? 0.3 : 0.02), T.gy2wz(gy)); S.setScalar(sc); M.compose(V, Q, S);
    set.add(ki, M, C.setScalar(k === 'gum' ? 0.5 + r() * 0.2 : k === 'deadgum' ? 0.7 : 1)); if (k === 'gum' || k === 'deadgum') stats.gums++; if (k === 'pine') stats.pines++; }
  S.set(1, 1, 1);
  const tk = KINDS.indexOf('tractor'); for (const w of workers) { w.slot = set.add(tk, M.identity(), C.setScalar(1)); stats.tractors++; }
  set.sync(world.camera.position);

  // ---- grazing stock (Meshy cattle, merino sheep and emus) kept inside their paddock's fence
  const SP = ['cow', 'sheep', 'emu'], ok3 = SP.map(have); let stockSet = null;
  if (ok3[0] && ok3[1]) { const sk = SP.map(n => have(n) ? mk(n, new THREE.MeshStandardMaterial({ map: meshyTexture(n), roughness: 0.9 })) : mk('sheep'));
    const sc = [0, 1, 2].map(s => stock.filter(a => a.sp === s).length); stockSet = new ModelSet(group, sc, { shadow: q !== 'low', near: 160, far: 2600, kinds: sk });
    for (const a of stock) { a.slot = stockSet.add(a.sp, M.identity(), C.setScalar(a.col)); stats[['cattle', 'sheep', 'emus'][a.sp]]++; } }
  const placeAnimal = a => { const gx = T.wx2gx(a.x), gy = T.wz2gy(a.z); Q.setFromAxisAngle(up, a.h); V.set(a.x, hY(gx, gy) - 0.03, a.z); S.setScalar(a.s); M.compose(V, Q, S); stockSet.set(a.sp, a.slot, M); };
  if (stockSet) { for (const a of stock) placeAnimal(a); stockSet.sync(world.camera.position); }

  // ---- dust behind working tractors
  const dustN = 36, dustG = new THREE.BufferGeometry(), dustP = new Float32Array(Math.max(1, workers.length) * dustN * 3), dustA = new Float32Array(Math.max(1, workers.length) * dustN);
  dustG.setAttribute('position', new THREE.BufferAttribute(dustP, 3)); dustG.setAttribute('alpha', new THREE.BufferAttribute(dustA, 1));
  const dustMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTex: { value: dustTexture() }, uCol: { value: new THREE.Color(0xa08a6a) }, uScale: { value: 400 } }, fog: false,
    vertexShader: 'attribute float alpha; varying float vA; uniform float uScale; void main() { vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = uScale * (1.2 + 3.0 * (1.0 - alpha)) / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D uTex; uniform vec3 uCol; varying float vA; void main() { float a = texture2D(uTex, gl_PointCoord).a * vA * 0.5; if (a < 0.01) discard; gl_FragColor = vec4(uCol, a); }' });
  const dust = new THREE.Points(dustG, dustMat); dust.frustumCulled = false; group.add(dust);
  workers.forEach((w, i) => { w.d0 = i * dustN; for (let k = 0; k < dustN; k++) w.dust.push({ x: 0, y: -1e5, z: 0, a: 0 }); });

  // working tractor path: back and forth across the paddock in 12 m passes along its row direction
  const tractorAt = (w, dt) => { const p = w.p, dir = [Math.cos(p.rowAng), Math.sin(p.rowAng)], nrm = [-dir[1], dir[0]];
    if (!w.ext) { let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9; for (const [x, y] of p.poly) { const s = (x - p.cx) * nrm[0] + (y - p.cy) * nrm[1], t = (x - p.cx) * dir[0] + (y - p.cy) * dir[1]; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); } w.ext = [s0 * 0.8, s1 * 0.8, t0 * 0.85, t1 * 0.85]; w.lane = 0; w.t = w.ext[2]; w.sgn = 1; }
    const [s0, s1, t0, t1] = w.ext, lanes = Math.max(1, Math.floor((s1 - s0) * CELL / 12)); w.t += w.sgn * dt * 2.6 / CELL;
    if (w.t > t1 || w.t < t0) { w.t = clamp(w.t, t0, t1); w.sgn = -w.sgn; w.lane = (w.lane + 1) % lanes; }
    const s = s0 + (w.lane + 0.5) * (s1 - s0) / lanes, gx = p.cx + nrm[0] * s + dir[0] * w.t, gy = p.cy + nrm[1] * s + dir[1] * w.t;
    return { gx, gy, yaw: Math.atan2(dir[0] * w.sgn, dir[1] * w.sgn) }; };

  // a 10 m map of the crops for the 3D grass (grass.js), which grows them as standing crop near the camera
  if (world.grass && !world.grass.off) { const sub = 3, w = W * sub, h = H * sub, d = new Uint8Array(w * h);
    for (const F of farms) { for (const p of F.f.paddocks) { if (p.crop === 'pasture') continue; const xs = p.poly.map(v => v[0]), ys = p.poly.map(v => v[1]), v = (1 + CROP_ID[p.crop]) * 20;
        for (let y = Math.floor(Math.min(...ys) * sub); y <= Math.ceil(Math.max(...ys) * sub); y++) for (let x = Math.floor(Math.min(...xs) * sub); x <= Math.ceil(Math.max(...xs) * sub); x++) if (x >= 0 && y >= 0 && x < w && y < h && inQuad(p.poly, (x + 0.5) / sub, (y + 0.5) / sub)) d[y * w + x] = v; }
      const { gx, gy } = F.f.yard; for (let y = Math.floor((gy - 1.6) * sub); y <= (gy + 1.6) * sub; y++) for (let x = Math.floor((gx - 1.6) * sub); x <= (gx + 1.6) * sub; x++) if (x >= 0 && y >= 0 && x < w && y < h && Math.hypot(x / sub - gx, y / sub - gy) < 1.5) d[y * w + x] = 250; }
    const t = new THREE.DataTexture(d, w, h, THREE.RedFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; world.grass.u.uFarm.value = t; }
  let acc = 0, wind = 1;
  const state = { group, set, stockSet, stats, farms, cropMat, month: -1 };
  state.setMonth = m => { if (m === state.month) return; state.month = m; cropMat.userData.u.uCrop.value = CROPS.map(c => cropCol(c, m)); if (world.grass?.u?.uCropC) world.grass.u.uCropC.value = CROPS.map(c => cropCol(c, m).multiplyScalar(1.15)); };
  state.setMonth(10);
  state.update = (dt, cam, target, t, timeScale = 1, windK = 1) => {
    wind = windK; const step = Math.min(dt, 0.1) * Math.min(timeScale, 3); acc += dt;
    const hAbove = cam.y - target.y;
    // which farms are close enough for their near detail and moving stock
    for (const F of farms) { const [x0, z0, x1, z1] = F.bb, dx = Math.max(x0 - cam.x, 0, cam.x - x1), dz = Math.max(z0 - cam.z, 0, cam.z - z1), d = Math.hypot(dx, dz, Math.max(0, hAbove - 300) * 0.8); F.near.visible = d < NEAR_R; F.active = d < NEAR_R * 1.4; }
    // stock: graze, wander a little, stay inside the fence and near the mob
    if (stockSet) { const far = hAbove > 3500; stockSet.setVisible(!far);
      if (!far) { for (const F of farms) { if (!F.active) continue; for (const a of F.stock) { a.t -= step;
            if (a.t <= 0) { const dx = a.hx - a.x, dz = a.hz - a.z, stray = Math.hypot(dx, dz) > (a.sp === 1 ? 110 : 80); if (stray || r() < 0.3) { a.h = stray ? Math.atan2(dx, dz) + (r() - 0.5) * 0.8 : a.h + (r() - 0.5) * 2; a.v = [0.7, 0.55, 1.4][a.sp] * (0.6 + r() * 0.7); a.t = 2 + r() * 6; } else { a.v = 0; a.h += (r() - 0.5) * 0.5; a.t = 3 + r() * 10; } }
            if (a.v > 0) { const nx = a.x + Math.sin(a.h) * a.v * step, nz = a.z + Math.cos(a.h) * a.v * step, gx = T.wx2gx(nx), gy = T.wz2gy(nz); if (inQuad(a.pad.poly, gx, gy)) { a.x = nx; a.z = nz; } else { a.h += Math.PI * 0.8; a.v = 0; a.t = 1 + r() * 2; } }
            placeAnimal(a); } }
        stockSet.sync(cam); } }
    // windmills turn with the wind; tractors work; dust drifts and fades
    for (const F of farms) { if (!F.near.visible) continue;
      if (F.fan) { F.windmills.forEach((wm, i) => { wm.a += dt * wm.spd * wind; Q.setFromEuler(new THREE.Euler(0, 0, wm.a)); M.compose(wm.hub, Q, S); F.fan.setMatrixAt(i, M); }); F.fan.instanceMatrix.needsUpdate = true; } }
    let moved = false;
    for (const w of workers) { const F = farms.find(x => x.workers.includes(w)); if (!F.active && w.ext) continue; const at = tractorAt(w, step); const y = hY(at.gx, at.gy); Q.setFromAxisAngle(up, at.yaw); V.set(T.gx2wx(at.gx), y, T.gy2wz(at.gy)); M.compose(V, Q, S); set.set(tk, w.slot, M); moved = true;
      // a puff of dust from behind the tractor every so often
      w.puff = (w.puff || 0) - dt; if (w.puff <= 0) { w.puff = 0.18; const d = w.dust[(w.di = ((w.di || 0) + 1) % dustN)]; d.x = V.x - Math.sin(at.yaw) * 3 + (r() - 0.5); d.y = y + 0.8; d.z = V.z - Math.cos(at.yaw) * 3 + (r() - 0.5); d.a = 1; }
      w.dust.forEach((d, k) => { d.a = Math.max(0, d.a - dt * 0.16); d.y += dt * 0.5; d.x += dt * 0.6; const o = (w.d0 + k); dustP[o * 3] = d.x; dustP[o * 3 + 1] = d.a > 0 ? d.y : -1e5; dustP[o * 3 + 2] = d.z; dustA[o] = d.a; }); }
    dustG.attributes.position.needsUpdate = true; dustG.attributes.alpha.needsUpdate = true; dust.visible = hAbove < 2500;
    if (moved) set.sync(cam); else set.maybeSync(cam);
  };
  return state;
}

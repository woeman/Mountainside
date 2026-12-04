// Real 3D trees standing up out of the terrain wherever the land-cover data says there is tree cover.
// Placement follows ESA WorldCover 2021 (10 m tree-cover share of each 30 m cell) and the elevation: tall
// eucalypt forest (alpine ash, candlebark, ribbon gum) in the valleys and on the montane slopes, crooked
// multi-stemmed snow gums above about 1,300 m, low shrubs in shrubland and alpine heath, and scattered paddock
// trees in grassland. Colour comes from the Sentinel-2 image under each tree. Display only.
import * as THREE from 'three';
import { farmAt } from '../geo/farms.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from '../geo/terrain.js';
import { clamp, makeRng } from '../core/util.js';
import { Scatter, lump } from './scatter.js';
import { groundMask } from './groundmask.js';
import { hasMeshy, meshyScatterGeometry } from './meshy.js';

const { W, H, CELL } = T;

// ---- geometry: a unit-height tree (y 0..1). Attributes: position, normal, color (bark or crown shading), tp ----
// tp.x: 0 trunk and branches, 1 crown; tp.y: height fraction (wind sway weight)
function finish(g, part, colour, cc, soft) {
  const P = g.attributes.position, n = P.count, tp = new Float32Array(n * 2), col = new Float32Array(n * 3), N = g.attributes.normal;
  for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); tp[i * 2] = part; tp[i * 2 + 1] = part ? 1 : y;
    const c = colour(x, y, z); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    if (soft && cc) { // crown normals lean away from the crown centre so the whole crown is lit as one soft mass
      const dx = x - cc[0], dy = (y - cc[1]) * 1.3, dz = z - cc[2], L = Math.hypot(dx, dy, dz) || 1; const nx = N.getX(i) * (1 - soft) + dx / L * soft, ny = N.getY(i) * (1 - soft) + dy / L * soft, nz = N.getZ(i) * (1 - soft) + dz / L * soft, l2 = Math.hypot(nx, ny, nz) || 1; N.setXYZ(i, nx / l2, ny / l2, nz / l2); } }
  g.setAttribute('tp', new THREE.BufferAttribute(tp, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (!g.attributes.uv || part === 0) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return g;
}
const bark = (x, y) => { const t = clamp(y / 0.5, 0, 1); return [0.07 + 0.09 * t, 0.062 + 0.08 * t, 0.052 + 0.062 * t]; }; // dark stocking at the base, pale smooth gum bark above
function limb(r0, r1, x0, y0, z0, x1, y1, z1, seg) { // tapered cylinder between two points
  const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0), g = new THREE.CylinderGeometry(r1, r0, L, seg, 1, true); g.translate(0, L / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0).normalize()); g.applyQuaternion(q); g.translate(x0, y0, z0); return g; }
function indexed(g) { g.deleteAttribute('normal'); g.deleteAttribute('uv'); return mergeVertices(g); }
function clump(r, x, y, z, seed, detail = 0, flat = 0.8) { const g = indexed(new THREE.IcosahedronGeometry(r, detail)), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const vx = P.getX(i), vy = P.getY(i), vz = P.getZ(i), k = 1 + 0.28 * lump(vx / r, vy / r, vz / r, seed); P.setXYZ(i, vx * k, vy * k * flat, vz * k); }
  g.computeVertexNormals();
  // spherical texture coordinates for the foliage texture, repeated a few times round the clump
  const uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { const vx = P.getX(i), vy = P.getY(i), vz = P.getZ(i); uv[i * 2] = (Math.atan2(vz, vx) / 6.2832 + 0.5) * 6 + seed * 0.37; uv[i * 2 + 1] = (vy / r * 0.5 + 0.5) * 2.2 + seed * 0.21; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.translate(x, y, z); return g; }
// eucalypt foliage: hundreds of narrow hanging leaves in loose clusters, with gaps the sky shows through
let LEAF = null;
export function leafTexture() {
  if (LEAF) return LEAF; const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'), r = makeRng(31).next;
  x.clearRect(0, 0, N, N);
  for (let k = 0; k < 70; k++) { const cx = r() * N, cy = r() * N, deep = r() < 0.35; // leaf clusters; some deeper in the crown and darker
    for (let j = 0; j < 26; j++) { const a = Math.PI / 2 + (r() - 0.5) * 3.2, d = r() * 16, b = r() * 6.28, px = cx + Math.cos(b) * d, py = cy + Math.sin(b) * d * 0.8, L = 5 + r() * 6, w = 1.1 + r() * 1.3;
      const lt = (deep ? 95 : 150) + r() * 85, gr = lt * (0.96 + r() * 0.1), bl = lt * (0.8 + r() * 0.12);
      for (const [ox, oy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) { x.save(); x.translate(px + ox, py + oy); x.rotate(a); x.fillStyle = `rgb(${lt | 0},${gr | 0},${bl | 0})`; x.beginPath(); x.ellipse(0, L / 2, w, L / 2, 0, 0, 6.283); x.fill(); x.restore(); } } }
  const t = LEAF = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const merge = gs => { const m = mergeGeometries(gs, false); gs.forEach(g => g.dispose()); return m; };

function crownShade(cc, rx, ry) { return (x, y, z) => { // darker underneath and inside, lighter on the sunlit outer top
  const out = clamp(Math.hypot(x - cc[0], z - cc[2]) / rx, 0, 1.2), up = clamp((y - (cc[1] - ry)) / (2 * ry), 0, 1), k = 0.5 + 0.32 * up + 0.22 * out; return [k, k, k * 0.96]; }; }

export function treeGeometries(seed = 3) {
  const r = makeRng(seed).next;
  // near: trunk, four or five limbs, a dozen lumpy foliage clumps at the limb ends (a eucalypt's open, clumped crown)
  const near = []; const cc = [0, 0.74, 0];
  near.push(limb(0.02, 0.011, 0, 0, 0, 0.015, 0.62, -0.01, 7));
  const tips = []; for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283 + r() * 0.8, y0 = 0.4 + r() * 0.16, L = 0.16 + r() * 0.1, x1 = Math.cos(a) * L, z1 = Math.sin(a) * L, y1 = y0 + 0.16 + r() * 0.14;
    near.push(limb(0.009, 0.004, 0.01, y0, 0, x1, y1, z1, 5)); tips.push([x1, y1, z1]); }
  const crown = []; for (let k = 0; k < 13; k++) { const t = tips[k % tips.length], a = r() * 6.283, d = 0.05 + r() * 0.08;
    const x = k < 5 ? t[0] : t[0] * 0.6 + Math.cos(a) * d, y = (k < 5 ? t[1] : t[1] + 0.02 + r() * 0.16), z = k < 5 ? t[2] : t[2] * 0.6 + Math.sin(a) * d;
    crown.push(clump(0.085 + r() * 0.06, x, Math.min(0.93, y), z, k * 1.7 + seed, 1, 0.72)); }
  crown.push(clump(0.11, 0.01, 0.9, 0, 9.1, 1, 0.7));
  const nearG = merge([finish(merge(near), 0, bark), finish(merge(crown), 1, crownShade(cc, 0.26, 0.2), cc, 0.6)]);
  // near, second ring (a few hundred metres off): the same tree with a plain trunk, three limbs and ten coarse
  // clumps. The leaf cut-out texture breaks up the coarse outline, and it is a sixth of the triangles.
  const nearB = [limb(0.02, 0.011, 0, 0, 0, 0.015, 0.62, -0.01, 5)], crownB = [];
  for (let k = 0; k < 3; k++) nearB.push(limb(0.009, 0.004, 0.01, 0.44 + 0.05 * k, 0, tips[k * 2 % 5][0], tips[k * 2 % 5][1], tips[k * 2 % 5][2], 3));
  const rb = makeRng(seed + 17).next; // its own sequence, so the other models stay exactly as they were
  for (let k = 0; k < 9; k++) { const t = tips[k % tips.length], a = rb() * 6.283, d = 0.04 + rb() * 0.06;
    crownB.push(clump(0.12 + rb() * 0.05, k < 5 ? t[0] : Math.cos(a) * d, Math.min(0.9, k < 5 ? t[1] : 0.74 + rb() * 0.1), k < 5 ? t[2] : Math.sin(a) * d, k * 1.7 + seed, 0, 0.74)); }
  crownB.push(clump(0.125, 0.01, 0.89, 0, 9.1, 0, 0.7));
  const nearBG = merge([finish(merge(nearB), 0, bark), finish(merge(crownB), 1, crownShade(cc, 0.26, 0.2), cc, 0.7)]);
  // mid: trunk prism and four crown clumps (kept cheap: tens of thousands are drawn, twice with shadows)
  const mid = [limb(0.022, 0.012, 0, 0, 0, 0, 0.6, 0, 4)], crownM = [];
  for (let k = 0; k < 3; k++) { const a = k / 3 * 6.283 + r() * 0.9, d = 0.09 + r() * 0.07; crownM.push(clump(0.12 + r() * 0.06, Math.cos(a) * d, 0.66 + r() * 0.2, Math.sin(a) * d, k + 2, 0, 0.75)); }
  crownM.push(clump(0.13, 0, 0.86, 0, 7, 0, 0.75));
  const dim = f => (x, y, z) => f(x, y, z).map(v => v * 0.78);
  const midG = merge([finish(merge(mid), 0, bark), finish(merge(crownM), 1, dim(crownShade(cc, 0.25, 0.2)), cc, 0.7)]);
  // mid, second ring (about one to three kilometres off, where most of the mid trees are): one lumpy crown on a
  // three-sided trunk, 26 triangles for the 88 of the first ring. A crown is ten pixels across at most out there.
  const midBC = clump(0.235, 0, 0.75, 0, 4.3, 0, 0.88), midBG = merge([finish(limb(0.022, 0.012, 0, 0, 0, 0, 0.6, 0, 3), 0, bark), finish(midBC, 1, dim(crownShade(cc, 0.22, 0.2)), cc, 0.7)]);
  // far: a crown a few pixels high. It was an eight-triangle double pyramid; from the air and from across a valley
  // only its upper faces are ever seen, so it is now the four-sided top alone with its rim lowered: 4 triangles.
  const farC = new THREE.BufferGeometry(); farC.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0.946, 0, 0.235, 0.5, 0, 0, 0.5, 0.235, -0.235, 0.5, 0, 0, 0.5, -0.235]), 3)); farC.setIndex([0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 1, 4]); farC.computeVertexNormals();
  const farG = finish(farC, 1, dim(crownShade(cc, 0.22, 0.23)), cc, 0.75);
  // what the mid trees cast into the shadow map: the old closed double pyramid, 8 triangles
  const shC = indexed(new THREE.OctahedronGeometry(0.22, 0)); shC.scale(1, 1.3, 1); shC.translate(0, 0.66, 0); shC.computeVertexNormals(); const shadG = finish(shC, 1, () => [1, 1, 1]);
  return [nearG, midG, farG, nearBG, midBG, shadG];
}

// GLSL: per-instance species and variation reshape the one template (iQ.w = species + variation)
//   0 eucalypt: tall clear trunk, crown in the top half; 1 snow gum: short crooked trunk, wide low crown;
//   2 shrub: a low dome of foliage with almost no trunk
const MORPH = `
  float sp = floor(iQ.w + 0.001), vr = fract(iQ.w);
  vec3 S = sp < 0.5 ? vec3(0.85 + 0.55 * vr, 0.45, 1.0) : sp < 1.5 ? vec3(1.7 + 0.6 * vr, 0.2, 0.92) : sp < 2.5 ? vec3(1.45 + 0.5 * vr, 0.03, 1.0) : vec3(1.35 + 0.45 * vr, 0.28, 1.0);
  if (tp.x > 0.5) { p.xz *= S.x; p.y = S.y + (p.y - 0.45) / 0.55 * (S.z - S.y); }
  else { float k = (S.y + 0.12) / 0.57; p.y *= k; p.xz *= sp > 0.5 ? 1.6 : 1.0;
    if (sp > 0.5 && sp < 1.5) p.x += sin(p.y * 14.0 + vr * 6.0) * 0.03 + p.y * 0.18 * (vr - 0.5); }
`;
// The town's garden trees (shape 3) are exotics: they turn red, orange and gold through autumn, each at its own
// time, stand bare and grey in winter, and come back pale green in spring. The gums stay as they are.
const COLOUR = `vec3 tc = iC; { float spc = floor(iQ.w + 0.001); if (spc > 2.5 && spc < 3.5) { float hA = fract(iQ.y * 7.31 + iQ.z * 3.77);
    vec3 au = hA < 0.38 ? vec3(0.4, 0.05, 0.015) : hA < 0.72 ? vec3(0.5, 0.27, 0.02) : vec3(0.36, 0.13, 0.02);
    tc = mix(tc, au, smoothstep(hA * 0.45, hA * 0.45 + 0.45, uSeason.x) * step(0.12, hA));
    tc = mix(tc, vec3(0.085, 0.07, 0.058), uSeason.y * step(0.3, hA) * 0.9);
    tc = mix(tc, hA > 0.8 ? vec3(0.5, 0.36, 0.38) : vec3(0.13, 0.24, 0.05), uSeason.z * 0.55); } }
  vColor.rgb *= mix(vec3(1.0), tc, tp.x);`;

// Meshy AI trees for the trees nearest the camera: a mountain gum for the tall eucalypts and a snow gum for the
// crooked high-country trees, with real twisted trunks and limbs. They keep the scatter's per-tree colour,
// leaf cut-out texture and wind sway, and hand over to the procedural near model at MESHY_R metres.
const MESHY_MORPH = `float sp = floor(iQ.w + 0.001), vr = fract(iQ.w); p.xz *= (sp > 0.5 ? 1.25 : 0.95) + 0.35 * vr; if (sp > 0.5) p.x += p.y * 0.12 * (vr - 0.5);
  if (tp.x < 0.5 && sp < 0.5) p.xz *= mix(0.6, 1.0, smoothstep(0.3, 0.55, p.y)); // slimmer lower trunk on the tall gums`;
function treeScatter(world, caps = [18000, 120000]) {
  const q = world.q;
  const D = { low: [250, 1700, 5500, 7500], mid: [350, 2300, 7500, 10000], medium: [350, 2300, 7500, 10000], high: [450, 2800, 9500, 12500] }[q] || [350, 2300, 7500, 10000];
  const G = TG || (TG = treeGeometries()), [gNear, gMid, gFar, gNearB, gMidB, gShad] = G, k = q === 'low' ? 0.3 : q === 'high' ? 1 : 0.6;
  // Six rings of detail. Shadows are cast by the next ring's cheaper model: the shadow map cannot show the
  // difference, and the shadow pass was half of all the triangles drawn.
  const NB = Math.round(D[0] * 0.58), MB = Math.round(D[0] + (D[1] - D[0]) * 0.28);
  const R = hasMeshy('mountaingum') && hasMeshy('snowgum') ? { low: 0, mid: 150, medium: 150, high: 210 }[q] ?? 150 : 0;
  const leafMat = { map: leafTexture(), alphaTest: 0.42, side: THREE.DoubleSide };
  // the Meshy trees in two rings: the full model (about 1,600 triangles) for the trees right by the camera, its
  // lighter version (about 570) out to R
  const RA = Math.round(R * 0.45), mLeaf = { ...leafMat, alphaTest: 0.2 }; // a lighter leaf cut-out: the Meshy crowns are already broken into clumps
  const meshyLevels = R ? [['mountaingum', 0], ['snowgum', 1]].flatMap(([name, sp]) => [[0, 0, RA, 0.2], [1, RA, R, 0.35]].map(([lod, near, far, cap]) => ({ geo: meshyScatterGeometry(name, lod), near, far, shadow: true,
    // shadows: the first ring casts the lighter Meshy model, the second the procedural tree of the same size and species
    ...(lod ? { shadowGeo: gNearB, shadowMaterial: leafMat, shadowGlsl: { morph: MORPH } } : { shadowGeo: meshyScatterGeometry(name, 1), shadowMaterial: mLeaf }),
    dynamic: Math.round(caps[0] * k * cap), pad: 30, only: [sp], material: mLeaf, glsl: { morph: MESHY_MORPH } }))) : [];
  return new Scatter(world.scene, { key: 'tree', chunk: 960, jitter: 150, wind: !world.reduced, morph: MORPH, colour: COLOUR,
    material: { roughness: 0.88, metalness: 0 }, thin: [D[1] * 0.8, D[2], D[3], 0.42],
    levels: [...meshyLevels, { geo: gNear, near: 0, far: NB, shadow: q !== 'low', shadowGeo: gNearB, shadowMaterial: leafMat, dynamic: Math.round(caps[0] * k * 0.6), pad: 50, material: leafMat,
      glsl: R ? { bandStart: `(floor(iQ.w + 0.001) < 1.5 ? ${Math.min(R, NB).toFixed(1)} : uBand.x)` } : undefined },
      { geo: gNearB, near: NB, far: D[0], shadow: q !== 'low', shadowGeo: gMid, dynamic: Math.round(caps[0] * k), pad: 50, material: leafMat },
      { geo: gMid, near: D[0], far: MB, shadow: q === 'high', shadowGeo: gShad, dynamic: Math.round(caps[1] * k * 0.5), pad: 250 },
      { geo: gMidB, near: MB, far: D[1], shadow: q === 'high', shadowGeo: gShad, dynamic: Math.round(caps[1] * k), pad: 250 }, { geo: gFar, near: D[1], far: 1e9 }] });
}
let TG = null;
export function buildForest(world, garden = []) {
  const q = world.q, Q = { low: 0.32, mid: 0.6, medium: 0.6, high: 1 }[q] ?? 0.6, wy = world.wy;
  const sc = treeScatter(world);
  const mask = groundMask(), r = makeRng(1234).next, CH = 64, nx = Math.ceil(W / CH), ny = Math.ceil(H / CH);
  const buf = new Float32Array(CH * CH * 7 * 11 + 8192 * 11), gb = new Map();
  for (const g of garden) { const k = ((g[0] / CH) | 0) + ',' + ((g[1] / CH) | 0); if (!gb.has(k)) gb.set(k, []); gb.get(k).push(g); }
  // garden trees: exotic and deciduous greens, with a few that turn in autumn (display colours, not from the image)
  const GARDEN = [[0.06, 0.12, 0.035], [0.08, 0.15, 0.04], [0.05, 0.1, 0.04], [0.11, 0.13, 0.03], [0.16, 0.07, 0.02], [0.04, 0.08, 0.05]];
  for (let cy = 0; cy < ny; cy++) for (let cx = 0; cx < nx; cx++) { let n = 0;
    for (let y = cy * CH; y < Math.min(H, cy * CH + CH); y++) for (let x = cx * CH; x < Math.min(W, cx * CH + CH); x++) { const i = y * W + x; if (T.water[i]) continue;
      const l = T.lc[i], tf = T.treef[i] / 9, e = T.elev[i];
      // expected trees and shrubs in this 30 m cell
      // (open country carries more scattered gums than WorldCover's tree share shows: snow gum woodland in the
      // tussock, lone trees in the paddocks, more on the slopes the plough never reached)
      let nT = l === 10 ? 1.3 + 3.6 * tf : l === 20 ? 0.32 + tf * 2 : l === 30 ? tf * 2.6 + 0.1 + clamp((T.slope[i] - 6) / 20, 0, 1) * 0.12 : l === 40 ? tf * 1.8 + 0.035 : l === 90 ? 0.16 : l === 60 ? 0.05 + tf : l === 50 ? tf * 1.4 : l === 100 ? 0.09 : 0;
      let nS = l === 20 ? 2.2 : l === 100 ? 0.9 : l === 90 ? 0.6 : l === 10 ? 0.4 : l === 30 ? (T.slope[i] > 14 ? 0.3 : 0.12) : 0;
      nT *= Q; nS *= Q;
      for (const [cnt, kind] of [[nT, 0], [nS, 2]]) { let c = cnt; while (c > 0) { if (r() >= Math.min(1, c)) { c -= 1; continue; } c -= 1;
        const gx = x + r(), gy = y + r(); if (mask.at(gx, gy) || farmAt(gx, gy) > 1) continue; /* not in crops or farm yards */ const h0 = T.elevAt(gx, gy); if (h0 < T.LAKE + 0.9) continue;
        let sp = kind, hgt;
        if (kind === 0) { const sg = clamp((e - 1300) / 220, 0, 1); if (r() < sg) sp = 1;
          hgt = sp === 1 ? 5 + r() * 6 : (13 + r() * 15) * (0.72 + 0.4 * tf) * (e > 1000 && e < 1380 ? 1.2 : 1) * (l === 10 ? 1 : 0.8); }
        else hgt = 1.4 + r() * 2.8;
        const o = n * 11; if (o + 11 > buf.length) break;
        buf[o] = T.gx2wx(gx); buf[o + 1] = wy(h0) - 0.4; buf[o + 2] = T.gy2wz(gy); buf[o + 3] = hgt; buf[o + 4] = r() * 6.283; buf[o + 5] = r(); buf[o + 6] = r(); buf[o + 7] = sp + r() * 0.98;
        const t = 0.8 + r() * 0.4; buf[o + 8] = 0.05 * t; buf[o + 9] = 0.075 * t; buf[o + 10] = 0.035 * t; n++; } } }
    for (const [gx, gy, sp, v] of gb.get(cx + ',' + cy) || []) { if (n * 11 + 11 > buf.length) break; const o = n * 11, h0 = T.elevAt(gx, gy), c = GARDEN[(v * 97 | 0) % GARDEN.length];
      buf[o] = T.gx2wx(gx); buf[o + 1] = wy(h0) - 0.3; buf[o + 2] = T.gy2wz(gy); buf[o + 3] = sp === 3 ? 6 + v * 9 : 1.2 + v * 2; buf[o + 4] = v * 40; buf[o + 5] = r(); buf[o + 6] = r(); buf[o + 7] = sp + v * 0.98; buf[o + 8] = c[0]; buf[o + 9] = c[1]; buf[o + 10] = c[2]; n++; }
    sc.addChunk(cx + ',' + cy, buf, n); }
  return sc;
}

// tint from the satellite image under each tree, with some variety: olive, blue-grey and yellow-green gums
export function tintForest(sc, world) {
  const r = makeRng(5).next, o = [0, 0, 0];
  sc.recolour((x, z, c, i, shape) => { if (shape >= 3) return; const gx = T.wx2gx(x), gy = T.wz2gy(z); if (!world.imgCol(gx, gy, o)) return;
    const k = 1.15 + r() * 0.45, v = r(), rr = o[0] * k * 0.85, gg = Math.max(o[1] * k, rr * 1.08), bb = o[2] * k * 0.8;
    c[0] = clamp(rr * (v < 0.3 ? 1.15 : 1), 0.018, 0.2); c[1] = clamp(gg, 0.03, 0.24); c[2] = clamp(bb * (v > 0.75 ? 1.3 : 1), 0.012, 0.14); });
}

// the near band outside the map: trees from the band's 100 m cover image (red = tree-cover estimate, green = water),
// at lower density than on the map and thinning out with distance from its edge
export function buildBandForest(world, px, cw, chh) {
  const q = world.q, Q = { low: 0.25, mid: 0.5, medium: 0.5, high: 0.85 }[q] ?? 0.5, wy = world.wy, B = world.bandU, r = makeRng(4321).next;
  const sc = treeScatter(world, [3000, 40000]), res = B.size.x / cw, CHB = 30, buf = new Float32Array(CHB * CHB * 10 * 11);
  for (let by = 0; by < chh; by += CHB) for (let bx = 0; bx < cw; bx += CHB) { let n = 0;
    for (let y = by; y < Math.min(chh, by + CHB); y++) for (let x = bx; x < Math.min(cw, bx + CHB); x++) { const o4 = (y * cw + x) * 4, tc = px[o4] / 255; if (tc < 0.05 || px[o4 + 1] > 90) continue;
      const wx0 = x * res - B.off.x, wz0 = y * res - B.off.y, dEdge = Math.max(Math.abs(wx0) - B.half.x, Math.abs(wz0) - B.half.y); if (dEdge < 0 || dEdge > B.pad * 0.85) continue;
      let c = tc * 9 * Q * (1 - clamp((dEdge - 2500) / 5500, 0, 0.75));
      while (c > 0) { if (r() < Math.min(1, c)) { const wx = wx0 + r() * res, wz = wz0 + r() * res; if (Math.max(Math.abs(wx) - B.half.x, Math.abs(wz) - B.half.y) < 15) { c -= 1; continue; }
          const e = world.bandH(wx, wz), o = n * 11; if (o + 11 > buf.length) break; const sg = clamp((e - 1300) / 220, 0, 1), sp = r() < sg ? 1 : 0, hgt = sp ? 5 + r() * 6 : (14 + r() * 14) * (0.75 + 0.35 * tc);
          buf[o] = wx; buf[o + 1] = wy(e) - 1.6; buf[o + 2] = wz; buf[o + 3] = hgt; buf[o + 4] = r() * 6.283; buf[o + 5] = r(); buf[o + 6] = r(); buf[o + 7] = sp + r() * 0.98; const t = 0.8 + r() * 0.4; buf[o + 8] = 0.05 * t; buf[o + 9] = 0.075 * t; buf[o + 10] = 0.035 * t; n++; }
        c -= 1; } }
    sc.addChunk(bx + ',' + by, buf, n); }
  return sc;
}

// lone paddock trees and shrub clumps: the dark spots in the satellite image over open grassland that WorldCover
// (30 m) misses. Without them the ground showed a dark smudge with nothing standing on it. One tree or a small
// clump per dark 10 m pixel (from the ground material map, ground.js), on grass, scrub and pasture only.
export function buildPaddockTrees(world, mat, w, h) {
  const q = world.q, Q = { low: 0.3, mid: 0.6, medium: 0.6, high: 1 }[q] ?? 0.6, wy = world.wy, r = makeRng(8642).next, mask = groundMask();
  const sc = treeScatter(world), CHP = 192, sx = w / W, sy = h / H, buf = new Float32Array(CHP * CHP * 11);
  for (let by = 0; by < h; by += CHP) for (let bx = 0; bx < w; bx += CHP) { let n = 0;
    for (let y = by; y < Math.min(h, by + CHP); y++) for (let x = bx; x < Math.min(w, bx + CHP); x++) { const lit = mat[(y * w + x) * 4 + 3] / 255; if (lit < 0.5) continue;
      const gx = (x + r()) / sx, gy = (y + r()) / sy, i = T.idx(gx, gy), l = T.lc[i]; if (T.water[i] || !(l === 30 || l === 40 || l === 20 || l === 100) || T.treef[i] > 4 || farmAt(gx, gy) > 1) continue;
      if (r() > (lit - 0.4) * 1.3 * Q || mask.at(gx, gy)) continue; const h0 = T.elevAt(gx, gy); if (h0 < T.LAKE + 0.9) continue;
      const o = n * 11; if (o + 11 > buf.length) break; const shrub = r() < 0.45, e = T.elev[i], sg = clamp((e - 1300) / 220, 0, 1), sp = shrub ? 2 : r() < sg ? 1 : 0;
      buf[o] = T.gx2wx(gx); buf[o + 1] = wy(h0) - 0.4; buf[o + 2] = T.gy2wz(gy); buf[o + 3] = shrub ? 1.6 + r() * 2.6 : sp === 1 ? 5 + r() * 5 : 8 + r() * 12; buf[o + 4] = r() * 6.283; buf[o + 5] = r(); buf[o + 6] = r(); buf[o + 7] = sp + r() * 0.98;
      const t = 0.8 + r() * 0.4; buf[o + 8] = 0.05 * t; buf[o + 9] = 0.075 * t; buf[o + 10] = 0.035 * t; n++; }
    sc.addChunk('p' + bx + ',' + by, buf, n); }
  return sc;
}

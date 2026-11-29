// Turns the raw Meshy AI models (multi-megabyte GLBs with 2048 px textures) into the small, game-ready
// models embedded in src/data/meshy.js. For each model: weld, simplify to each level-of-detail triangle
// budget with meshoptimizer, turn it so its front faces +z, scale it to its real size in metres with its
// base on y = 0, quantise positions/normals/UVs to 16/8/16-bit integers, and shrink its texture to a
// small JPEG. Usage: node tools/prep_meshy.mjs <folder of raw .glb files>
// The raw models are kept outside the repository (see docs/MESHY.md).
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

// name: [raw file, yaw (deg) that turns its front to +z, size: ['h'|'l', metres], triangle budgets per LOD, texture px (0: none), bake, squash [x, y, z], simplifier error bound]
// 'l' sizes by the longest horizontal side, 'h' by height.
export const MODELS = {
  ute: ['ute', 90, ['l', 5.3], [2400, 700], 512, null, null, 0.012],
  hatch: ['hatch', 90, ['l', 4.1], [2200, 650], 512, null, null, 0.012],
  suv: ['suv', 90, ['l', 4.7], [2400, 700], 512, null, null, 0.012],
  truck: ['truck', 90, ['l', 7.2], [1800, 600], 512, null, null, 0.012],
  coach: ['coach', 90, ['l', 12.5], [2000, 600], 512, null, [0.58, 0.68, 1], 0.012],
  kangaroo: ['kangaroo', 0, ['h', 1.6], [1400, 400], 256],
  cow: ['cow', 0, ['l', 2.3], [1400, 400], 256],
  sheep: ['sheep', 0, ['l', 1.4], [1000, 300], 256],
  boat: ['boat', 90, ['l', 5.5], [1800, 500], 256],
  sailboat: ['sailboat', 90, ['l', 7.5], [1800, 500], 256],
  // trees and rocks are drawn through the instanced scatter, which colours by vertex: bake the texture into
  // vertex colours (and, for trees, mark which vertices are leaves) and drop the texture itself
  snowgum: ['snowgum', 0, ['h', 1], [1500, 600], 0, 'tree'],
  mountaingum: ['mountaingum', 0, ['h', 1], [1500, 600], 0, 'tree'],
  boulder: ['boulder', 0, ['l', 1], [700, 200], 0, 'bake'],
  // farms (29 Nov 2026): a tractor and a weatherboard homestead made for Mountainside; the emu and the old
  // paddock gum are reused from Will's Kurrajong Downs models on the same Meshy account
  tractor: ['tractor', 90, ['l', 4.4], [2200, 600], 512, null, null, 0.012],
  homestead: ['homestead', 0, ['l', 19], [2600, 700], 512, null, [1, 0.66, 1], 0.012],
  emu: ['emu', 0, ['h', 1.75], [1200, 350], 256],
  paddockgum: ['paddockgum', 0, ['h', 1], [1800, 500], 256],
  // the bare river red gum from Will's Kurrajong Downs model pack (222.zip): old dead paddock trees
  deadgum: ['deadgum', 0, ['h', 1], [2600, 700], 256],
};

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');

// simplify to a triangle budget. Meshy's textured models have UV seams almost everywhere, so a normal
// seam-preserving simplify barely removes anything; 'Permissive' lets edges collapse across seams while the
// UV and normal weights keep the texture mapping from smearing.
await MeshoptSimplifier.ready;
const ERR = +(process.env.MESHY_ERR || 0.03); // relative error bound: stops simplifying before the shape breaks (may then exceed the budget)
function simplifyTo(g, tris, err = ERR) {
  const I = Uint32Array.from(g.I), P = Float32Array.from(g.P), n = P.length / 3, A = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) { A[i * 5] = g.N[i * 3]; A[i * 5 + 1] = g.N[i * 3 + 1]; A[i * 5 + 2] = g.N[i * 3 + 2]; A[i * 5 + 3] = g.U[i * 2]; A[i * 5 + 4] = g.U[i * 2 + 1]; }
  if (tris * 3 >= I.length) return g;
  let [out] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, A, 5, [0.4, 0.4, 0.4, 2, 2], null, tris * 3, err, ['Permissive']);
  // collapsing across seams occasionally leaves a long sliver spike: drop long, very thin triangles
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i * 3 + k]); mx[k] = Math.max(mx[k], P[i * 3 + k]); }
  const diag = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]), kept = [];
  for (let t = 0; t < out.length; t += 3) { const [a, b, c] = [out[t] * 3, out[t + 1] * 3, out[t + 2] * 3], e = (u, v) => Math.hypot(P[u] - P[v], P[u + 1] - P[v + 1], P[u + 2] - P[v + 2]);
    const ab = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], ac = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], area = Math.hypot(ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]) / 2, L = Math.max(e(a, b), e(b, c), e(a, c));
    if (L > diag * 0.12 && area / (L * L) < 0.04) continue; kept.push(out[t], out[t + 1], out[t + 2]); }
  out = kept;
  // compact: keep only used vertices
  const map = new Int32Array(n).fill(-1), G = { P: [], N: [], U: [], I: [] };
  for (const v of out) { if (map[v] < 0) { map[v] = G.P.length / 3; G.P.push(g.P[v * 3], g.P[v * 3 + 1], g.P[v * 3 + 2]); G.N.push(g.N[v * 3], g.N[v * 3 + 1], g.N[v * 3 + 2]); G.U.push(g.U[v * 2], g.U[v * 2 + 1]); } G.I.push(map[v]); }
  return G;
}

function extract(doc) {
  const prims = doc.getRoot().listMeshes().flatMap(m => m.listPrimitives());
  const P = [], N = [], U = [], I = []; let base = 0;
  for (const p of prims) { const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), uv = p.getAttribute('TEXCOORD_0'), idx = p.getIndices(), n = pos.getCount();
    const v = [0, 0, 0], t = [0, 0];
    for (let i = 0; i < n; i++) { pos.getElement(i, v); P.push(...v); nor ? (nor.getElement(i, v), N.push(...v)) : N.push(0, 1, 0); uv ? (uv.getElement(i, t), U.push(...t)) : U.push(0, 0); }
    for (let i = 0; i < idx.getCount(); i++) I.push(idx.getScalar(i) + base); base += n; }
  return { P, N, U, I };
}

function place(g, yaw, size, squash) {
  const a = yaw * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), P = g.P, N = g.N;
  for (const A of [P, N]) for (let i = 0; i < A.length; i += 3) { const x = A[i], z = A[i + 2]; A[i] = c * x + s * z; A[i + 2] = -s * x + c * z; }
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i + k]); mx[k] = Math.max(mx[k], P[i + k]); }
  const ext = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]], k = size[1] / (size[0] === 'h' ? ext[1] : Math.max(ext[0], ext[2]));
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[2] + mx[2]) / 2;
  for (let i = 0; i < P.length; i += 3) { P[i] = (P[i] - cx) * k; P[i + 1] = (P[i + 1] - mn[1]) * k; P[i + 2] = (P[i + 2] - cz) * k; }
  if (squash) { for (let i = 0; i < P.length; i += 3) for (let j = 0; j < 3; j++) P[i + j] *= squash[j]; for (let j = 0; j < 3; j++) ext[j] *= squash[j]; } // fix a model's proportions
  return ext.map(e => +(e * k).toFixed(3));
}

function quantise(g, ext) {
  const n = g.P.length / 3, p = new Int16Array(n * 3), nn = new Int8Array(n * 3), uv = new Uint16Array(n * 2);
  const half = [ext[0] / 2, ext[1] / 2, ext[2] / 2];
  for (let i = 0; i < n; i++) {
    // clamp: the stored size is rounded to the millimetre, so an extreme vertex can sit a hair outside it (and would wrap round)
    const q16 = v => Math.max(-32767, Math.min(32767, Math.round(v * 32767)));
    p[i * 3] = q16(g.P[i * 3] / (half[0] || 1)); p[i * 3 + 1] = q16(g.P[i * 3 + 1] / (ext[1] || 1) * 2 - 1); p[i * 3 + 2] = q16(g.P[i * 3 + 2] / (half[2] || 1));
    const l = Math.hypot(g.N[i * 3], g.N[i * 3 + 1], g.N[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) nn[i * 3 + k] = Math.round(g.N[i * 3 + k] / l * 127);
    for (let k = 0; k < 2; k++) uv[i * 2 + k] = Math.round(Math.min(1, Math.max(0, g.U[i * 2 + k])) * 65535); }
  const idx = n < 65536 ? Uint16Array.from(g.I) : Uint32Array.from(g.I);
  return { n, p: b64(p), nn: b64(nn), uv: b64(uv), i: b64(idx), i32: n >= 65536 ? 1 : 0, tris: g.I.length / 3 };
}

async function texture(doc, px) {
  const t = doc.getRoot().listTextures()[0]; if (!t) return null;
  const jpg = await sharp(Buffer.from(t.getImage())).resize(px, px).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  return 'data:image/jpeg;base64,' + jpg.toString('base64');
}

// sample the full-size texture around each vertex's UV: linear RGB as bytes, and a leaf flag for trees
async function bakeColours(doc, g, tree) {
  const t = doc.getRoot().listTextures()[0], S = 256, { data } = await sharp(Buffer.from(t.getImage())).resize(S, S).raw().toBuffer({ resolveWithObject: true }), ch = data.length / (S * S);
  const n = g.U.length / 2, c = new Uint8Array(n * 3), k = new Uint8Array(n); let y0 = 1e9, y1 = -1e9; for (let i = 1; i < g.P.length; i += 3) { y0 = Math.min(y0, g.P[i]); y1 = Math.max(y1, g.P[i]); }
  for (let i = 0; i < n; i++) { let r = 0, gg = 0, b = 0, m = 0; const u = g.U[i * 2] * S, v = g.U[i * 2 + 1] * S;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = Math.min(S - 1, Math.max(0, u + dx | 0)), y = Math.min(S - 1, Math.max(0, v + dy | 0)), o = (y * S + x) * ch; r += data[o]; gg += data[o + 1]; b += data[o + 2]; m++; }
    r /= m; gg /= m; b /= m; const L = x => Math.pow(x / 255, 2.2);
    c[i * 3] = Math.round(Math.sqrt(L(r)) * 255); c[i * 3 + 1] = Math.round(Math.sqrt(L(gg)) * 255); c[i * 3 + 2] = Math.round(Math.sqrt(L(b)) * 255); // stored as sqrt(linear) for precision in the darks
    // leaves: greener than the bark relative to brightness, and above the bare lower trunk
    if (tree) { const lr = L(r), lg = L(gg), lum = (lr + lg + L(b)) / 3 || 1, y = (g.P[i * 3 + 1] - y0) / (y1 - y0 || 1); k[i] = (lg - lr) / lum > 0.05 && y > 0.36 ? 1 : 0; } }
  return { c: b64(c), k: tree ? b64(k) : undefined };
}

const dir = process.argv[2]; if (!dir) { console.error('usage: node tools/prep_meshy.mjs <raw glb folder> [names...]'); process.exit(1); }
const only = process.argv.slice(3);
const out = {}, report = [];
const prev = fs.existsSync('src/data/meshy.js') ? (await import(path.resolve('src/data/meshy.js'))).MESHY : {};
for (const [name, [file, yaw, size, budgets, px, bake, squash, err = ERR]] of Object.entries(MODELS)) {
  const f = path.join(dir, file + '.glb');
  if ((only.length && !only.includes(name)) || !fs.existsSync(f)) { if (prev[name]) out[name] = prev[name]; continue; }
  const doc = await io.read(f); await doc.transform(dedup(), weld()); const src = extract(doc), full = src.I.length / 3, tex = px ? await texture(doc, px) : null;
  const lods = []; let ext = null;
  for (const [li, tris] of budgets.entries()) { const g = simplifyTo(src, tris, li ? err * 4 : err); const G = { P: g.P.slice(), N: g.N.slice(), U: g.U, I: g.I }; const e = place(G, yaw, size, squash); ext = ext || e; const q = quantise(G, ext); if (bake) Object.assign(q, await bakeColours(doc, g, bake === 'tree')); lods.push(q); }
  out[name] = { size: ext, lods, tex };
  const bytes = lods.reduce((a, l) => a + l.p.length + l.nn.length + l.uv.length + l.i.length + (l.c?.length || 0) + (l.k?.length || 0), 0) + (tex?.length || 0);
  report.push(`${name.padEnd(12)} ${String(full | 0).padStart(6)} -> ${lods.map(l => l.tris).join(' / ')} tris, size ${ext.join(' x ')} m, ${(bytes / 1024).toFixed(0)} KB`);
}
fs.writeFileSync('src/data/meshy.js', '// Generated by tools/prep_meshy.mjs from Meshy AI models. Do not edit.\nexport const MESHY = ' + JSON.stringify(out) + ';\n');
console.log(report.join('\n')); console.log('src/data/meshy.js', (fs.statSync('src/data/meshy.js').size / 1024).toFixed(0), 'KB');

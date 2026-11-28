// Three.js presentation of the real Jindabyne terrain. Reads simulation state; never writes it.
import * as THREE from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from '../geo/terrain.js';
import { clamp, lerp, monthOf, makeRng } from '../core/util.js';
import { buildingMesh, stageOf, setNight } from './buildings.js';
import { IMAGERY } from '../data/imagery.js';
import { REGION } from '../data/region.js';
import { b64ToBytes } from '../core/util.js';

const { W, H, CELL } = T;
export const VX = { ex: 1.0 }; // vertical exaggeration (display only)
const wy = h => (h - 900) * VX.ex; // world Y from elevation (m)
export const worldPos = (gx, gy) => new THREE.Vector3(T.gx2wx(gx), wy(T.elevAt(gx, gy)), T.gy2wz(gy));

export class World {
  constructor(el, opts = {}) {
    this.el = el; this.q = opts.quality || 'high'; this.listeners = {}; this.labels = []; this.siteMarks = new Map(); this.propMeshes = new Map(); this.t = 0; this.tod = 0.38; this.todAuto = true; this.reduced = !!opts.reducedMotion;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: this.q !== 'low', powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio, this.q === 'high' ? 2 : 1.25)); r.setSize(el.clientWidth, el.clientHeight);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.55; r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = this.q !== 'low'; r.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(r.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, el.clientWidth / el.clientHeight, 4, 250000);
    this.camera.position.set(2500, 5200, 9800);
    const c = this.controls = new MapControls(this.camera, r.domElement);
    c.enableDamping = true; c.dampingFactor = 0.08; c.maxPolarAngle = 1.45; c.minDistance = 60; c.maxDistance = 32000; c.screenSpacePanning = false; c.zoomSpeed = 1.1;
    c.target.set(1200, 30, 900);
    this.buildSky(); this.buildLights(); this.buildTerrain(); this.buildWater(); this.buildRoads(); this.buildExisting(); this.buildTrees(); this.buildLabels(); this.buildDynamic(); this.buildLife();
    this.overlay = null;
    window.addEventListener('resize', () => this.resize());
    this.hover = { gx: -1, gy: -1 };
    this.bindPointer();
  }
  on(ev, f) { (this.listeners[ev] = this.listeners[ev] || []).push(f); }
  emit(ev, ...a) { for (const f of this.listeners[ev] || []) f(...a); }
  resize() { const { clientWidth: w, clientHeight: h } = this.el; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.renderer.setSize(w, h); }

  buildSky() {
    const sky = this.sky = new Sky(); sky.scale.setScalar(200000); this.scene.add(sky);
    // the lowest few degrees of sky melt into the same haze colour as the distance fog, so the far hills
    // fade into the horizon instead of ending against a white band
    sky.material.uniforms.uHaze = { value: new THREE.Color(0xb9c8d6) }; sky.material.uniforms.uHazeK = { value: 1 };
    sky.material.fragmentShader = sky.material.fragmentShader.replace('uniform vec3 up;', 'uniform vec3 up;\nuniform vec3 uHaze; uniform float uHazeK;')
      .replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\nfloat hz = 1.0 - smoothstep(0.0, 0.32, direction.y); gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, hz * uHazeK);');
    const u = sky.material.uniforms; u.turbidity.value = 4; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82;
    this.sun = new THREE.Vector3(); this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.fog = new THREE.Fog(0xb9c8d6, 14000, 52000);
  }
  buildLights() {
    this.hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a5040, 0.9); this.scene.add(this.hemi);
    const d = this.dir = new THREE.DirectionalLight(0xfff1dc, 2.6); d.castShadow = this.q !== 'low';
    d.shadow.mapSize.set(this.q === 'high' ? 4096 : 2048, this.q === 'high' ? 4096 : 2048); d.shadow.bias = -0.0004; d.shadow.normalBias = 2;
    const sc = d.shadow.camera; sc.near = 100; sc.far = 40000; sc.left = -4000; sc.right = 4000; sc.top = 4000; sc.bottom = -4000;
    this.scene.add(d); this.scene.add(d.target);
  }
  buildTerrain() {
    const step = this.q === 'low' ? 2 : 1, w = Math.ceil(W / step), h = Math.ceil(H / step);
    const g = new THREE.PlaneGeometry((w - 1) * CELL * step, (h - 1) * CELL * step, w - 1, h - 1); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, uv = g.attributes.uv;
    this.tIdx = new Int32Array(w * h); this.tW = w; this.tH = h;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = y * w + x, gx = Math.min(W - 1, x * step), gy = Math.min(H - 1, y * step), i = gy * W + gx;
      pos.setXYZ(v, T.gx2wx(gx + .5), wy(T.elev[i]), T.gy2wz(gy + .5)); uv.setXY(v, (gx + .5) / W, 1 - (gy + .5) / H); this.tIdx[v] = i; }
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(w * h * 3), 3));
    g.setAttribute('ovl', new THREE.BufferAttribute(new Float32Array(w * h * 4), 4));
    // aux.x: soft ambient occlusion (valleys and gullies a little darker, ridges a little lighter, from the DEM's
    // height relative to its ~630 m neighbourhood and the local upstream area); aux.y: tree-cover share (WorldCover)
    const aux = new Float32Array(w * h * 2);
    for (let v = 0; v < w * h; v++) { const i = this.tIdx[v], gully = clamp(Math.log2(T.acc[i] + 1) / 14, 0, 1);
      aux[v * 2] = clamp(1 + clamp(T.tpi[i] / 45, -1, 1) * 0.16 - gully * 0.1, 0.72, 1.16); aux[v * 2 + 1] = T.water[i] ? 0 : T.lc[i] === 10 ? 0.45 + 0.55 * T.treef[i] / 9 : T.treef[i] / 9 * 0.6; }
    g.setAttribute('aux', new THREE.BufferAttribute(aux, 2));
    this.tGeo = g;
    // Real Sentinel-2 imagery draped over the terrain; seasonal snow, greening and burn scars blended on top
    const tex = new THREE.TextureLoader().load(IMAGERY.src, t => this.onImagery(t.image)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const N = 256, nd = new Uint8Array(N * N * 4), rr = makeRng(11).next;
    const octs = [8, 16, 32, 64].map(P => ({ P, g: Float32Array.from({ length: P * P }, () => rr()) }));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0, a = 0.5, tot = 0;
      for (const { P, g } of octs) { const sx = x * P / N, sy = y * P / N, x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0, at = (i, j) => g[(j % P) * P + (i % P)];
        v += a * lerp(lerp(at(x0, y0), at(x0 + 1, y0), fx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), fx), fy); tot += a; a *= .55; }
      const o = (y * N + x) * 4; nd[o] = nd[o + 1] = nd[o + 2] = clamp((v / tot - .5) * 2.2 * 255 + 128, 0, 255); nd[o + 3] = 255; }
    const det = this.detailTex = new THREE.DataTexture(nd, N, N); det.wrapS = det.wrapT = THREE.RepeatWrapping; det.magFilter = THREE.LinearFilter; det.minFilter = THREE.LinearMipmapLinearFilter; det.generateMipmaps = true; det.needsUpdate = true;
    const m = this.tMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0, flatShading: false });
    m.onBeforeCompile = sh => { sh.uniforms.uDetail = { value: det };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 ovl; attribute vec2 aux; varying vec4 vOvl; varying vec2 vAux; varying vec3 vWp; varying vec3 vWn;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOvl = ovl; vAux = aux; vWp = (modelMatrix * vec4(position, 1.0)).xyz; vWn = normalize(mat3(modelMatrix) * normal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDetail; varying vec4 vOvl; varying vec2 vAux; varying vec3 vWp; varying vec3 vWn;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          // Close-up texture by land cover. Low-frequency noise is kept very weak: it used to add blotches on top of the
          // satellite image's own patchwork. Detail fades in near the camera, where the 10 m image is too soft.
          float camD = length(vWp - cameraPosition), near = 1.0 - smoothstep(250.0, 3200.0, camD), mid = 1.0 - smoothstep(1500.0, 12000.0, camD);
          float d2 = texture2D(uDetail, vWp.xz / 9.0).r, d4 = texture2D(uDetail, vWp.xz / 2.7).r, d5 = texture2D(uDetail, vWp.xz / 23.0 + 0.37).r;
          float tree = vAux.y;
          // eucalypt canopy: clumped crowns with darker gaps; grass: fine tussock grain
          float canopy = smoothstep(0.35, 0.75, d5 * 0.6 + d2 * 0.4);
          vec3 c0 = diffuseColor.rgb;
          c0 *= mix(1.0 + (d2 - 0.5) * 0.12 * mid + (d4 - 0.5) * 0.16 * near, 0.82 + 0.3 * canopy * (0.6 + 0.4 * mid), tree * mid);
          // steep faces show granite: grey, slightly lighter, streaked down the slope
          float steep = 1.0 - smoothstep(0.62, 0.86, vWn.y);
          vec3 rock = vec3(0.34, 0.33, 0.31) * (0.8 + 0.4 * texture2D(uDetail, vec2(vWp.x + vWp.z, vWp.y * 3.0) / 23.0).r);
          c0 = mix(c0, rock, steep * 0.4);
          diffuseColor.rgb = c0 * vAux.x;
          diffuseColor.rgb = mix(diffuseColor.rgb, vOvl.rgb * (0.9 + 0.2 * d2), vOvl.a);`); };
    m.customProgramCacheKey = () => 'terrain-imagery';
    const mesh = this.terrain = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = this.q === 'high'; this.scene.add(mesh);
    this.buildRegion();
    this.colourTerrain(0, 1);
  }
  // The landscape around the game map (display only): real elevation and Sentinel-2 colour for 90 x 90 km,
  // built as rings that start exactly on the game map's edge and get coarser with distance, then a fogged
  // apron to the horizon. Without it the map ended in a cliff with empty sky behind it.
  buildRegion() {
    const R = REGION, n = R.demW, u16 = new Uint16Array(b64ToBytes(R.elev).buffer), E = new Float32Array(n * n); for (let i = 0; i < n * n; i++) E[i] = u16[i] / 20;
    const M = T.META, regH = (wx, wz) => { // bilinear sample of the regional DEM at a world position
      const e = M.E0 + T.wx2gx(wx) * CELL, nn = M.N1 - T.wz2gy(wz) * CELL, x = clamp((e - R.E0) / R.demRes - .5, 0, n - 1.001), y = clamp((R.N1 - nn) / R.demRes - .5, 0, n - 1.001), x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * n + x0;
      return E[i] * (1 - fx) * (1 - fy) + E[i + 1] * fx * (1 - fy) + E[i + n] * (1 - fx) * fy + E[i + n + 1] * fx * fy; };
    // ring 0: the terrain mesh's own border vertices, walked clockwise; each ring moves every point outwards along its
    // side's normal, and round arcs at the corners keep the triangles there small (square corners made long streaks)
    const tp = this.tGeo.attributes.position, tw = this.tW, th = this.tH, step = this.q === 'low' ? 2 : 1, pts = [];
    const sides = [[x => x, tw - 1, 0, -1], [y => y * tw + tw - 1, th - 1, 1, 0], [x => (th - 1) * tw + (tw - 1 - x), tw - 1, 0, 1], [y => (th - 1 - y) * tw, th - 1, -1, 0]];
    const CK = this.q === 'low' ? 8 : 16;
    sides.forEach(([at, len, nx, nz], si) => { const [, , px, pz] = sides[(si + 3) % 4], a0 = Math.atan2(pz, px); let da = Math.atan2(nz, nx) - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      for (let j = 1; j < CK; j++) { const an = a0 + da * j / CK; pts.push([at(0), Math.cos(an), Math.sin(an)]); }
      for (let k = 0; k < len; k += step) pts.push([at(k), nx, nz]); });
    const np = pts.length, dists = [0]; let d = 45; while (d < 36000) { dists.push(d); d *= this.q === 'low' ? 1.42 : 1.27; } dists.push(36000, 60000, 110000, 180000);
    const nr = dists.length, pos = new Float32Array(nr * np * 3), uv = new Float32Array(nr * np * 2), fade = new Float32Array(nr * np);
    for (let r = 0; r < nr; r++) { const dd = dists[r];
      for (let k = 0; k < np; k++) { const [v, nx, nz] = pts[k], ex = tp.getX(v), ez = tp.getZ(v), eh = tp.getY(v), x = ex + nx * dd, z = ez + nz * dd;
        // 'far' fades the land into flat, fogged country from 36 km, and before the regional data runs out
        const ue = (M.E0 + T.wx2gx(x) * CELL - R.E0) / R.size, ve = (R.N1 - (M.N1 - T.wz2gy(z) * CELL)) / R.size, edge = Math.min(ue, 1 - ue, ve, 1 - ve);
        const w = clamp(dd / 1500, 0, 1), ws = w * w * (3 - 2 * w), far = Math.max(clamp((dd - 36000) / 60000, 0, 1), 1 - clamp(edge / 0.06, 0, 1));
        let h = r === 0 ? eh : lerp(eh, wy(regH(x, z)), ws); h = lerp(h, wy(1000), far);
        const o = r * np + k; pos[o * 3] = x; pos[o * 3 + 1] = h - (r === 0 ? 0 : 0.3); pos[o * 3 + 2] = z; fade[o] = far;
        const e = M.E0 + T.wx2gx(x) * CELL, nn = M.N1 - T.wz2gy(z) * CELL; uv[o * 2] = (e - R.E0) / R.size; uv[o * 2 + 1] = 1 - (R.N1 - nn) / R.size; } }
    const ind = []; for (let r = 0; r < nr - 1; r++) for (let k = 0; k < np; k++) { const a = r * np + k, b = r * np + (k + 1) % np, c = a + np, e = b + np; ind.push(a, b, c, b, e, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('fade', new THREE.BufferAttribute(fade, 1)); g.setIndex(ind); g.computeVertexNormals();
    const tex = new THREE.TextureLoader().load(R.img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy()); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    const m = this.regionMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 });
    m.onBeforeCompile = sh => { sh.uniforms.uDetail = { value: this.detailTex };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fade; varying float vFade; varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade; vWp = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDetail; varying float vFade; varying vec3 vWp;').replace('#include <map_fragment>', `#include <map_fragment>
        float rd = texture2D(uDetail, vWp.xz / 260.0).r, rd2 = texture2D(uDetail, vWp.xz / 41.0).r;
        diffuseColor.rgb *= 0.94 + 0.08 * rd + 0.06 * rd2;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.14, 0.1), vFade);`); };
    m.customProgramCacheKey = () => 'region-terrain';
    const mesh = this.region = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.frustumCulled = false; this.scene.add(mesh);
  }
  onImagery(img) {
    try { const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0); this.imgPx = cx.getImageData(0, 0, cv.width, cv.height).data; this.imgW = cv.width; this.imgH = cv.height; } catch (e) { return; }
    this.recolourTrees(); this.scatterAt = null; this.emit('imagery');
  }
  // linear RGB of the satellite image at a grid position (3x3 average to avoid speckle)
  imgCol(gx, gy, out) { const px = this.imgPx; if (!px) return null; const sx = this.imgW / W, sy = this.imgH / H; let r = 0, g = 0, b = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = clamp((gx * sx + dx) | 0, 0, this.imgW - 1), y = clamp((gy * sy + dy) | 0, 0, this.imgH - 1), o = (y * this.imgW + x) * 4; r += px[o]; g += px[o + 1]; b += px[o + 2]; }
    const L = v => { v /= 9 * 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; out = out || [0, 0, 0]; out[0] = L(r); out[1] = L(g); out[2] = L(b); return out; }
  recolourTrees() { if (!this.trees || !this.imgPx) return; const c = new THREE.Color(), o = [0, 0, 0], r = makeRng(5).next;
    this.treePts.forEach(([gx, gy], j) => { this.imgCol(gx, gy, o); const k = 1.05 + r() * .35, rr = o[0] * k * .85, gg = Math.max(o[1] * k, rr * 1.05); c.setRGB(clamp(rr, .015, .32), clamp(gg, .025, .36), clamp(o[2] * k * .75, .01, .22)); this.trees.setColorAt(j, c); });
    this.trees.instanceColor.needsUpdate = true; }
  colourTerrain(day, snowQ, scorched) {
    const m = monthOf(day), col = this.tGeo.attributes.color.array, ov = this.tGeo.attributes.ovl.array, idx = this.tIdx;
    const green = [0, 0, 0, .05, .2, .35, .45, .55, .65, .6, .35, .1][m];
    const dry = [.85, .85, .7, .5, .3, .18, .12, .12, .18, .3, .55, .75][m];   // summer curing of grass
    const winter = [0, 0, 0, 0, .1, .55, .95, 1, .7, .25, 0, 0][m];
    const snowLine = 1700 - winter * 420 * (snowQ ?? 1) - (snowQ > 1.1 ? 80 : 0);
    const C = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, garden = C(0x7d8058);
    const forest = C(0x3a5130), forest2 = C(0x4c5f37), shrub = C(0x6f7448), grassG = C(0x8da05a), grassD = C(0xb3a273), crop = C(0xb4a873), built = C(0x9d968a), bare = C(0x8a8478), wet = C(0x5f7a5e), alp = C(0x8c9466), snow = C(0xf4f6f8), shore = C(0xb9ad8e), burnt = C(0x2b2622);
    for (let v = 0; v < idx.length; v++) { const i = idx[v], l = T.lc[i], e = T.elev[i], s = T.slope[i];
      let c;
      if (T.water[i]) c = C(0x5b6b5e);
      else if (l === 10) { const t = T.treef[i] / 9; c = [lerp(forest2[0], forest[0], t), lerp(forest2[1], forest[1], t), lerp(forest2[2], forest[2], t)]; }
      else if (l === 20) c = shrub; else if (l === 30) c = [lerp(grassG[0], grassD[0], dry), lerp(grassG[1], grassD[1], dry), lerp(grassG[2], grassD[2], dry)];
      else if (l === 40) c = crop; else if (l === 50) c = built; else if (l === 60) c = bare; else if (l === 90) c = wet; else c = alp;
      c = c.slice();
      const n = ((i * 2654435761) >>> 0) % 1000 / 1000 - .5; for (let k = 0; k < 3; k++) c[k] *= 1 + n * 0.08;
      if (s > 28) { const t = clamp((s - 28) / 20, 0, .7); for (let k = 0; k < 3; k++) c[k] = lerp(c[k], bare[k], t); }
      if (!T.water[i] && T.dlake[i] < 45 && e < T.LAKE + 6) for (let k = 0; k < 3; k++) c[k] = lerp(c[k], shore[k], .55);
      if (e > snowLine) { const t = clamp((e - snowLine) / 140, 0, 1) * (s > 35 ? .4 : 1) * (0.75 + n); for (let k = 0; k < 3; k++) c[k] = lerp(c[k], snow[k], clamp(t, 0, 1)); }
      if (scorched && scorched[i]) { const t = scorched[i] / 255; for (let k = 0; k < 3; k++) c[k] = lerp(c[k], burnt[k], t * .85); }
      col[v * 3] = c[0]; col[v * 3 + 1] = c[1]; col[v * 3 + 2] = c[2]; // THREE.Color is already linear
      // blend over the satellite image: snow, burn scars, and greener grass outside late summer (the image is from March)
      let oa = 0, oc = grassG; if ((l === 30 || l === 40) && green > 0) { oa = green * 0.32; oc = grassG; }
      if (T.water[i]) { oa = .85; oc = shore; }
      if (T.bcount[i] || l === 50) { oa = Math.max(oa, T.bcount[i] ? .62 : .35); oc = garden; }
      if (e > snowLine) { const t = clamp(clamp((e - snowLine) / 140, 0, 1) * (s > 35 ? .4 : 1) * (0.75 + n), 0, 1); if (t > oa) { oa = t * .95; oc = snow; } }
      if (scorched && scorched[i]) { const t = scorched[i] / 255 * .85; if (t > oa) { oa = t; oc = burnt; } }
      ov[v * 4] = oc[0]; ov[v * 4 + 1] = oc[1]; ov[v * 4 + 2] = oc[2]; ov[v * 4 + 3] = oa;
    }
    // soften the 30 m land-cover blocks with a 3x3 blur of the vertex colours
    const gw = this.tW, gh = this.tH; if (gw) { const src = col.slice(); for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) { const v = y * gw + x; for (let k = 0; k < 3; k++) { let s2 = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s2 += src[((y + dy) * gw + x + dx) * 3 + k] * (dx || dy ? 1 : 4); col[v * 3 + k] = s2 / 12; } } }
    if (gw) { const src = ov.slice(); for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) { const v = y * gw + x; for (let k = 0; k < 4; k++) { let s2 = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s2 += src[((y + dy) * gw + x + dx) * 4 + k] * (dx || dy ? 1 : 4); ov[v * 4 + k] = s2 / 12; } } }
    this.tGeo.attributes.color.needsUpdate = true; this.tGeo.attributes.ovl.needsUpdate = true;
  }
  buildWater() {
    let x0 = W, x1 = 0, y0 = H, y1 = 0; for (let i = 0; i < W * H; i++) if (T.water[i]) { const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    x0 -= 2; y0 -= 2; x1 += 3; y1 += 3; const w = x1 - x0, h = y1 - y0;
    // smooth shoreline: water fraction per cell, upsampled 4x with bilinear interpolation, then thresholded
    const f = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const gx = x0 + x, gy = y0 + y; let v = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = T.idx(gx + dx, gy + dy); if (T.inb(gx + dx, gy + dy) && T.water[i]) v += (dx || dy) ? 1 : 2; }
      f[y * w + x] = v / 10; }
    const U = 4, uw = w * U, uh = h * U, data = new Uint8Array(uw * uh * 4);
    for (let y = 0; y < uh; y++) for (let x = 0; x < uw; x++) { const sx = x / U - .5 + .5 / U, sy = y / U - .5 + .5 / U, ax = clamp(Math.floor(sx), 0, w - 1), ay = clamp(Math.floor(sy), 0, h - 1), bx = Math.min(w - 1, ax + 1), by = Math.min(h - 1, ay + 1), fx = clamp(sx - ax, 0, 1), fy = clamp(sy - ay, 0, 1);
      const v = lerp(lerp(f[ay * w + ax], f[ay * w + bx], fx), lerp(f[by * w + ax], f[by * w + bx], fx), fy), a = clamp((v - .3) / .25, 0, 1) * 255;
      const o = ((uh - 1 - y) * uw + x) * 4; data[o] = data[o + 1] = data[o + 2] = a; data[o + 3] = 255; }
    const tex = new THREE.DataTexture(data, uw, uh); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
    // procedural ripple normal map
    const N = 256, nd = new Uint8Array(N * N * 4), rr = makeRng(7).next, waves = Array.from({ length: 14 }, () => [rr() * 6.28, 2 + rr() * 14, rr() * 6.28]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let dx = 0, dy = 0; for (const [a, f, ph] of waves) { const k = f * 6.2832 / N, s = Math.cos((x * Math.cos(a) + y * Math.sin(a)) * k + ph); dx += Math.cos(a) * s; dy += Math.sin(a) * s; }
      const o = (y * N + x) * 4; nd[o] = 128 + dx * 9; nd[o + 1] = 128 + dy * 9; nd[o + 2] = 255; nd[o + 3] = 255; }
    const nt = this.waterNormal = new THREE.DataTexture(nd, N, N); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(w / 6, h / 6);
    // mipmaps + anisotropic filtering: without them the tiny ripples alias into a sparkling, flashing pattern whenever the camera moves
    nt.magFilter = THREE.LinearFilter; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.generateMipmaps = true; nt.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy()); nt.needsUpdate = true;
    const m = this.waterMat = new THREE.MeshPhysicalMaterial({ color: 0x24506a, roughness: 0.08, metalness: 0.0, transmission: 0, transparent: true, alphaMap: tex, alphaTest: 0.35, normalMap: nt, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.1, clearcoat: 0.6, clearcoatRoughness: 0.15 });
    const g = new THREE.PlaneGeometry(w * CELL, h * CELL); g.rotateX(-Math.PI / 2);
    const mesh = this.water = new THREE.Mesh(g, m); mesh.position.set(T.gx2wx(x0 + w / 2), wy(T.LAKE + 0.6), T.gy2wz(y0 + h / 2)); mesh.receiveShadow = true; this.scene.add(mesh);
    this.waterBox = { x0, y0, w, h };
  }
  buildRoads() {
    const W_ = { 1: 9, 2: 8, 3: 7, 4: 6, 5: 4, 6: 3.2 }, COL = { 1: 0x45433f, 2: 0x4a4844, 3: 0x4e4c47, 4: 0x5a5752, 5: 0x6c675e, 6: 0x8f7c5c };
    const pos = [], col = [], ind = []; let vi = 0; const c = new THREE.Color();
    for (const r of T.ROADS) { const pts = []; for (let k = 0; k < r.p.length; k += 2) pts.push([r.p[k], r.p[k + 1]]);
      const dense = []; for (let k = 0; k < pts.length - 1; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], L = Math.hypot(x1 - x0, y1 - y0) * CELL, n = Math.max(1, Math.ceil(L / 12)); for (let j = 0; j < n; j++) dense.push([x0 + (x1 - x0) * j / n, y0 + (y1 - y0) * j / n]); }
      dense.push(pts[pts.length - 1]); if (dense.length < 2) continue;
      const hw = W_[r.k] / 2 / CELL; c.set(COL[r.k]); c.convertSRGBToLinear();
      for (let k = 0; k < dense.length; k++) { const a = dense[Math.max(0, k - 1)], b = dense[Math.min(dense.length - 1, k + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
        const [x, y] = dense[k]; for (const s of [-1, 1]) { const px = x - dy * hw * s, py = y + dx * hw * s; pos.push(T.gx2wx(px), wy(T.elevAt(px, py)) + 1.2 + (r.k <= 2 ? .4 : 0), T.gy2wz(py)); col.push(c.r, c.g, c.b); }
        if (k > 0) { const o = vi + (k - 1) * 2; ind.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } }
      vi += dense.length * 2; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ind); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.roads = new THREE.Mesh(g, m); this.roads.receiveShadow = true; this.scene.add(this.roads);
    // route list for traffic: major roads only
    this.routes = T.ROADS.filter(r => r.k <= 3 && r.p.length >= 6).map(r => { const pts = []; for (let k = 0; k < r.p.length; k += 2) pts.push(new THREE.Vector3(T.gx2wx(r.p[k]), wy(T.elevAt(r.p[k], r.p[k + 1])) + 3, T.gy2wz(r.p[k + 1]))); return pts; });
  }
  buildExisting() {
    const list = T.BUILDINGS.filter(b => b[2] * b[3] >= 25); const n = list.length;
    const wall = new THREE.BoxGeometry(1, 1, 1); wall.translate(0, 0.5, 0);
    const roof = new THREE.BufferGeometry(); // unit gable prism
    const v = [-.5, 0, -.5, .5, 0, -.5, 0, 1, -.5, -.5, 0, .5, .5, 0, .5, 0, 1, .5];
    roof.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); roof.setIndex([0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4, 0, 1, 4, 0, 4, 3]); roof.computeVertexNormals();
    const wm = new THREE.MeshStandardMaterial({ roughness: 0.85, emissive: 0x000000 }), rm = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.2 });
    const wi = this.exWalls = new THREE.InstancedMesh(wall, wm, n), ri = this.exRoofs = new THREE.InstancedMesh(roof, rm, n);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    const WALLS = [0xe8e2d4, 0xd9cdb6, 0xb58d64, 0x8c6a4a, 0xcfc8bb, 0x9fa3a0, 0xefe9dc], ROOFS = [0x3b444b, 0x5a6266, 0x2f3a3f, 0x7a5040, 0x6e7c7f, 0x4a5a4a];
    this.exList = list;
    list.forEach((b, k) => { const [gx, gy, l1, l2, ang, cls, ht] = b, area = l1 * l2, h0 = Math.max(T.elevAt(gx, gy), T.elevAt(gx + .3, gy), T.elevAt(gx, gy + .3));
      const hsh = ((k * 2654435761) >>> 0) % 1000 / 1000, storeys = ht ? Math.max(1, Math.round(ht / 3.2)) : area > 500 ? 2 : hsh < .28 ? 2 : 1, wh = storeys * 3.1;
      q.setFromAxisAngle(up, -ang); p.set(T.gx2wx(gx), wy(h0) - 0.5, T.gy2wz(gy)); s.set(l1, wh + 0.5, l2); M.compose(p, q, s); wi.setMatrixAt(k, M);
      c.setHex(WALLS[(k * 7) % WALLS.length]); wi.setColorAt(k, c);
      const pitch = area > 600 ? 0.12 : 0.28; p.y += wh + 0.5; s.set(l1 * 1.04, Math.min(l1, l2) * pitch, l2 * 1.04); M.compose(p, q, s); ri.setMatrixAt(k, M); c.setHex(ROOFS[(k * 13) % ROOFS.length]); ri.setColorAt(k, c); });
    wi.castShadow = ri.castShadow = true; wi.receiveShadow = true; this.scene.add(wi); this.scene.add(ri);
  }
  buildTrees() {
    const target = { low: 12000, mid: 32000, high: 60000 }[this.q] || 32000;
    const cand = []; for (let i = 0; i < W * H; i++) { if (T.water[i] || T.bcount[i] || T.droad[i] < 12) continue; const l = T.lc[i]; const p = l === 10 ? 0.35 + T.treef[i] / 9 * 0.65 : l === 20 ? 0.18 : (l === 30 || l === 40) ? T.treef[i] / 9 * 0.5 + 0.012 : l === 50 ? 0.06 : 0; if (p > 0) cand.push([i, p]); }
    const sum = cand.reduce((s, c) => s + c[1], 0), r = makeRng(42).next, k = target / sum;
    const trunk = new THREE.CylinderGeometry(0.18, 0.28, 1, 5); trunk.translate(0, 0.5, 0);
    const crownA = new THREE.IcosahedronGeometry(0.42, 0); crownA.translate(0.05, 0.78, 0); const crownB = new THREE.IcosahedronGeometry(0.32, 0); crownB.translate(-0.18, 0.62, 0.12); const crownC = new THREE.IcosahedronGeometry(0.28, 0); crownC.translate(0.16, 0.6, -0.14);
    const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const geo = mergeGeometries([paint(trunk, 0x6b5e50), paint(crownA, 0xd8dccd), paint(crownB, 0xbfc6b2), paint(crownC, 0xe6e6d8)].map(g => g.toNonIndexed()));
    const pts = []; for (const [i, p] of cand) { let n = p * k; while (n > 0) { if (r() < Math.min(1, n)) pts.push([i % W + r(), ((i / W) | 0) + r()]); n -= 1; } }
    const mesh = this.trees = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), pts.length);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    this.treePts = pts;
    pts.forEach(([gx, gy], j) => { const h = 9 + r() * 14 * (T.lc[T.idx(gx, gy)] === 10 ? 1 : 0.6); q.setFromAxisAngle(up, r() * 6.28); p.set(T.gx2wx(gx), wy(T.elevAt(gx, gy)) - 0.5, T.gy2wz(gy)); s.set(h * 0.75, h, h * 0.75); M.compose(p, q, s); mesh.setMatrixAt(j, M); const t = 0.8 + r() * 0.35; c.setRGB(.09 * t, .12 * t, .06 * t); mesh.setColorAt(j, c); });
    mesh.castShadow = this.q === 'high'; mesh.receiveShadow = true; this.scene.add(mesh);
  }
  // ----- close-up detail: grass tussocks, shrubs and rocks near the camera; boats and cars -----
  buildLife() {
    const cap = { low: [2500, 900, 400], mid: [7000, 2200, 900], high: [12000, 3500, 1500] }[this.q] || [7000, 2200, 900];
    const tus = new THREE.ConeGeometry(0.55, 1, 5, 1, true); tus.translate(0, 0.45, 0);
    const shr = new THREE.IcosahedronGeometry(0.6, 0); shr.scale(1, 0.7, 1); shr.translate(0, 0.35, 0);
    const rock = new THREE.DodecahedronGeometry(0.6, 0); rock.scale(1.2, 0.55, 0.9); rock.translate(0, 0.1, 0);
    const mk = (g, n, o) => { const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, ...o }), n); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = this.q === 'high'; this.scene.add(m); return m; };
    this.scat = [mk(tus, cap[0], { side: THREE.DoubleSide }), mk(shr, cap[1], {}), mk(rock, cap[2], { color: 0xffffff })];
    // boats on deep water
    const deep = []; for (let y = 4; y < H - 4; y += 2) for (let x = 4; x < W - 4; x += 2) { let ok = 1; for (let d = -4; d <= 4 && ok; d += 2) for (let e = -4; e <= 4 && ok; e += 2) if (!T.water[T.idx(x + d, y + e)]) ok = 0; if (ok) deep.push([x, y]); }
    this.deepOk = (gx, gy) => { for (let d = -3; d <= 3; d += 3) for (let e = -3; e <= 3; e += 3) if (!T.water[T.idx(gx + d, gy + e)]) return false; return true; };
    const hull = new THREE.BoxGeometry(2.4, 1, 7); hull.translate(0, 0.3, 0); const cab = new THREE.BoxGeometry(1.8, 1.2, 2.2); cab.translate(0, 1.2, -0.6);
    const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const bg = mergeGeometries([paint(hull, 0xf4f4f0), paint(cab, 0x2b3a46)]);
    const r = makeRng(77).next, nb = Math.min(9, deep.length);
    this.boats = Array.from({ length: nb }, () => { const [x, y] = deep[(r() * deep.length) | 0]; return { x, y, h: r() * 6.28, v: 0.08 + r() * 0.12, turn: 0 }; });
    this.boatMesh = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), nb); this.boatMesh.castShadow = true; this.scene.add(this.boatMesh);
    const wake = new THREE.PlaneGeometry(3, 26); wake.rotateX(-Math.PI / 2); wake.translate(0, 0, 15);
    this.wakeMesh = new THREE.InstancedMesh(wake, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }), nb); this.scene.add(this.wakeMesh);
    // cars on town and main roads
    const roads = []; for (const rd of T.ROADS) { if (rd.k > 4 || rd.p.length < 4) continue; const pts = []; for (let k = 0; k < rd.p.length; k += 2) pts.push(rd.p[k], rd.p[k + 1]); let L = 0; for (let k = 2; k < pts.length; k += 2) L += Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]); if (L > 6) roads.push({ pts, L, k: rd.k }); }
    const near = roads.filter(rd => Math.hypot(rd.pts[0] - T.TOWN.x, rd.pts[1] - T.TOWN.y) < 140 || rd.k <= 2);
    const nc = { low: 0, mid: 40, high: 80 }[this.q] ?? 40, CC = [0xf2f2f2, 0x1d1f22, 0x9aa0a6, 0x8b1e1e, 0x234a7a, 0xd8d2c4, 0x3c5a3c, 0x5b6066];
    const car = new THREE.BoxGeometry(1.9, 1.4, 4.4); car.translate(0, 0.7, 0); const top = new THREE.BoxGeometry(1.7, 0.7, 2.2); top.translate(0, 1.6, -0.2); const cg = mergeGeometries([car, top]);
    this.carMesh = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.4 }), Math.max(1, nc)); this.carMesh.count = nc; this.carMesh.castShadow = this.q === 'high'; this.scene.add(this.carMesh);
    const c = new THREE.Color();
    this.traffic = near.length ? Array.from({ length: nc }, (_, i) => { const rd = near[(r() * near.length) | 0]; c.setHex(CC[i % CC.length]); this.carMesh.setColorAt(i, c); return { rd, s: r() * rd.L, dir: r() < .5 ? 1 : -1, v: (rd.k <= 2 ? 22 : 12) * (0.7 + r() * 0.5) / CELL }; }) : [];
    this.lifeT = 0;
  }
  lifeFrame(dt) {
    if (!this.scat) return; const cam = this.camera.position, tgt = this.controls.target, dist = cam.distanceTo(tgt);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    // ground scatter, anchored to world positions so it doesn't swim as you pan
    const showS = dist < 2600; this.scat.forEach(m => m.visible = showS);
    if (showS && this.imgPx !== undefined) { const gx0 = T.wx2gx(tgt.x), gy0 = T.wz2gy(tgt.z);
      if (!this.scatterAt || Math.hypot(gx0 - this.scatterAt[0], gy0 - this.scatterAt[1]) > 4) { this.scatterAt = [gx0, gy0]; const R = Math.min(18, 6 + dist / 90), sp = 0.24, o = [0, 0, 0], col = new THREE.Color(); const n = [0, 0, 0], caps = this.scat.map(m => m.instanceMatrix.count);
        for (let y = Math.floor(gy0 - R); y <= gy0 + R; y += sp) for (let x = Math.floor(gx0 - R); x <= gx0 + R; x += sp) {
          const h = (Math.imul(Math.round(x / sp) | 0, 73856093) ^ Math.imul(Math.round(y / sp) | 0, 19349663)) >>> 0, u1 = (h % 1000) / 1000, u2 = ((h >>> 10) % 1000) / 1000, u3 = ((h >>> 20) % 1000) / 1000;
          const px = x + (u2 - .5) * sp, py = y + (u3 - .5) * sp; if (Math.hypot(px - gx0, py - gy0) > R || !T.inb(px, py)) continue; const i = T.idx(px, py);
          if (T.water[i] || T.bcount[i] || T.droad[i] < 8) continue; const l = T.lc[i], sl = T.slope[i];
          const kind = sl > 24 && u1 < .5 ? 2 : (l === 20 || l === 10) && u1 < .45 ? 1 : (l === 30 || l === 40 || l === 90 || l === 20) ? 0 : (l === 60 && u1 < .4) ? 2 : -1;
          if (kind < 0 || n[kind] >= caps[kind]) continue;
          const sc = kind === 0 ? 1.1 + u2 * 1.4 : kind === 1 ? 1.4 + u3 * 2.6 : 0.6 + u2 * 2.2;
          q.setFromAxisAngle(up, u3 * 6.28); pv.set(T.gx2wx(px), wy(T.elevAt(px, py)) - 0.05, T.gy2wz(py)); sv.set(sc * (kind === 0 ? 1.5 : 1), sc * (kind === 0 ? 0.45 + u1 * .35 : 1), sc * (kind === 0 ? 1.5 : 1)); M.compose(pv, q, sv);
          const m = this.scat[kind]; m.setMatrixAt(n[kind], M);
          if (kind === 2) col.setRGB(.16 + u1 * .08, .155 + u1 * .08, .15 + u1 * .07); else if (this.imgCol(px, py, o)) { const k = kind === 0 ? 0.95 + u2 * .3 : 0.9; col.setRGB(clamp(o[0] * k, .02, .6), clamp(o[1] * k * 1.04, .02, .6), clamp(o[2] * k * .85, .02, .5)); } else col.setRGB(.25, .27, .15);
          m.setColorAt(n[kind], col); n[kind]++; }
        this.scat.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }); } }
    // boats and cars
    const ts = Math.min(dt, 0.1) * (this.reduced ? 0.4 : 1), lv = wy(T.LAKE + 0.6);
    if (this.boats) { this.boats.forEach((b, i) => { const nx = b.x + Math.sin(b.h) * b.v * ts * 3, ny = b.y + Math.cos(b.h) * b.v * ts * 3; if (this.deepOk(nx, ny)) { b.x = nx; b.y = ny; b.h += Math.sin(this.t * 0.07 + i) * 0.002; } else b.h += 0.9 + (i % 3) * 0.3;
        q.setFromAxisAngle(up, b.h + Math.PI); pv.set(T.gx2wx(b.x), lv + Math.sin(this.t * 1.7 + i) * 0.08, T.gy2wz(b.y)); sv.set(1, 1, 1); M.compose(pv, q, sv); this.boatMesh.setMatrixAt(i, M); pv.y = lv + 0.05; M.compose(pv, q, sv); this.wakeMesh.setMatrixAt(i, M); });
      this.boatMesh.instanceMatrix.needsUpdate = true; this.wakeMesh.instanceMatrix.needsUpdate = true; this.boatMesh.visible = this.wakeMesh.visible = dist < 9000; }
    if (this.traffic?.length) { const show = dist < 5000; this.carMesh.visible = show; if (show) { this.traffic.forEach((c, i) => { const rd = c.rd, P = rd.pts; c.s += c.dir * c.v * ts; if (c.s > rd.L) { c.s = rd.L; c.dir = -1; } if (c.s < 0) { c.s = 0; c.dir = 1; }
          let acc = 0, k = 2; for (; k < P.length; k += 2) { const L = Math.hypot(P[k] - P[k - 2], P[k + 1] - P[k - 1]); if (acc + L >= c.s) break; acc += L; } k = Math.min(k, P.length - 2);
          const ax = P[k - 2], ay = P[k - 1], bx = P[k], by = P[k + 1], L = Math.hypot(bx - ax, by - ay) || 1, f = clamp((c.s - acc) / L, 0, 1), dx = (bx - ax) / L, dy = (by - ay) / L, side = c.dir * 1.6 / CELL;
          const x = ax + (bx - ax) * f - dy * side, y = ay + (by - ay) * f + dx * side; q.setFromAxisAngle(up, Math.atan2(dx * c.dir, dy * c.dir)); pv.set(T.gx2wx(x), wy(T.elevAt(x, y)) + 1.3, T.gy2wz(y)); sv.set(1, 1, 1); M.compose(pv, q, sv); this.carMesh.setMatrixAt(i, M); });
        this.carMesh.instanceMatrix.needsUpdate = true; } }
  }
  hideTreesNear(gx, gy, rCells) { const M = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0); let ch = 0;
    this.treePts.forEach(([x, y], j) => { if (Math.hypot(x - gx, y - gy) < rCells) { this.trees.setMatrixAt(j, zero); ch = 1; } }); if (ch) this.trees.instanceMatrix.needsUpdate = true; }
  buildLabels() {
    const L = this.labelLayer = document.createElement('div'); L.className = 'labels'; this.el.appendChild(L);
    const add = (text, gx, gy, cls, yOff = 60) => { const d = document.createElement('div'); d.className = 'lbl ' + cls; d.textContent = text; L.appendChild(d); const p = worldPos(gx, gy); p.y += yOff; this.labels.push({ d, p, cls }); return d; };
    for (const p of T.PLACES) add(p.n, p.x, p.y, p.c === 'town' ? 'town' : p.c === 'village' ? 'village' : 'hamlet', 80);
    add('Lake Jindabyne', 268, 240, 'water', 10);
    const named = new Map(); for (const r of T.RIVERS) if (r.n && /River/.test(r.n)) { const L2 = r.p.length; if (!named.has(r.n) || named.get(r.n).p.length < L2) named.set(r.n, r); }
    for (const [n, r] of named) { const k = Math.floor(r.p.length / 4) * 2; add(n, r.p[k], r.p[k + 1], 'river', 20); }
    const rn = new Map(); for (const r of T.ROADS) if (r.n && r.k <= 2) { if (!rn.has(r.n) || rn.get(r.n).p.length < r.p.length) rn.set(r.n, r); }
    for (const [n, r] of rn) { const k = Math.floor(r.p.length / 4) * 2; add(n, r.p[k], r.p[k + 1], 'road', 18); }
  }
  addSiteMark(site, state) {
    let m = this.siteMarks.get(site.id); if (m) { m.state = state; m.d.className = 'pin ' + state; return m; }
    const pts = []; for (let a = 0; a <= 64; a++) { const t = a / 64 * 6.2832, gx = site.x + Math.cos(t) * site.r, gy = site.y + Math.sin(t) * site.r; const p = worldPos(gx, gy); p.y += 3; pts.push(p); }
    const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.95, depthTest: false })); ring.renderOrder = 5; this.scene.add(ring);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(site.r * CELL, 48), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.16, depthWrite: false }));
    fill.rotation.x = -Math.PI / 2; const c = worldPos(site.x, site.y); fill.position.copy(c); fill.position.y = c.y + 8; this.scene.add(fill);
    const d = document.createElement('div'); d.className = 'pin ' + state; d.innerHTML = `<b>${site.name}</b>`; d.onclick = e => { e.stopPropagation(); this.emit('site', site.id); }; this.labelLayer.appendChild(d);
    const p = c.clone(); p.y += 40; m = { site, ring, fill, d, p, state }; this.siteMarks.set(site.id, m); return m;
  }
  setSiteHighlight(id) { for (const [k, m] of this.siteMarks) { const on = k === id; m.ring.material.color.set(on ? 0xffffff : m.state === 'owned' ? 0x8fd17a : 0xffd36b); m.fill.material.opacity = on ? 0.3 : 0.14; m.d.classList.toggle('hl', on); } }
  removeSiteMark(id) { const m = this.siteMarks.get(id); if (!m) return; this.scene.remove(m.ring); this.scene.remove(m.fill); m.d.remove(); this.siteMarks.delete(id); }
  buildDynamic() {
    // cars on major roads
    const car = new THREE.BoxGeometry(2, 1.5, 4.4); car.translate(0, .75, 0);
    const n = this.q === 'low' ? 20 : 60; this.cars = new THREE.InstancedMesh(car, new THREE.MeshStandardMaterial({ roughness: .4, metalness: .5 }), n);
    const c = new THREE.Color(), CC = [0xdedede, 0x2b2b2b, 0x7a1e1e, 0x2e4a73, 0x8b8d8f, 0xc9b38a, 0x1f4d3a];
    this.carState = Array.from({ length: n }, (_, i) => { c.setHex(CC[i % CC.length]); this.cars.setColorAt(i, c); return { r: i % Math.max(1, this.routes.length), t: Math.random(), v: (0.012 + Math.random() * 0.01) * (Math.random() < .5 ? 1 : -1) }; });
    this.cars.castShadow = true; this.scene.add(this.cars);
    // helicopter (Chris)
    const heli = this.heli = new THREE.Group(); const body = new THREE.Mesh(new THREE.SphereGeometry(1.6, 14, 10), new THREE.MeshStandardMaterial({ color: 0xc23b22, metalness: .3, roughness: .4 })); body.scale.set(1, .9, 2.0);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(1.25, 12, 8, 0, 6.28, 0, 1.2), new THREE.MeshStandardMaterial({ color: 0x223344, metalness: .9, roughness: .1 })); glass.position.set(0, .35, -1.7); glass.rotation.x = -1.1;
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(.18, .38, 6, 8), body.material); tail.rotation.x = Math.PI / 2; tail.position.set(0, .4, 4.4);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(.15, 1.6, .9), body.material); fin.position.set(0, 1.1, 7.2);
    const skid = new THREE.Mesh(new THREE.BoxGeometry(2.6, .12, 4.5), new THREE.MeshStandardMaterial({ color: 0x333333 })); skid.position.y = -1.7;
    const rotor = this.rotor = new THREE.Mesh(new THREE.BoxGeometry(11, .06, .35), new THREE.MeshStandardMaterial({ color: 0x222222 })); rotor.position.y = 1.75;
    const rotor2 = new THREE.Mesh(new THREE.BoxGeometry(.35, .06, 11), rotor.material); rotor.add(rotor2);
    heli.add(body, glass, tail, fin, skid, rotor); heli.scale.setScalar(2.2); heli.visible = false; heli.traverse(o => o.castShadow = true); this.scene.add(heli);
    // particles for smoke / rain / snow
    const pg = new THREE.BufferGeometry(); const N = 2400; pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); this.pN = N;
    this.particles = new THREE.Points(pg, new THREE.PointsMaterial({ size: 3, transparent: true, opacity: .7, color: 0xffffff, depthWrite: false, sizeAttenuation: true })); this.particles.visible = false; this.particles.frustumCulled = false; this.scene.add(this.particles);
    const sg = new THREE.BufferGeometry(); const SN = 900; sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SN * 3), 3)); this.smokeN = SN; this.smokeSeed = Array.from({ length: SN }, () => [Math.random(), Math.random(), Math.random()]);
    const smTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
    this.smoke = new THREE.Points(sg, new THREE.PointsMaterial({ size: 260, map: smTex, transparent: true, opacity: .32, color: 0x6c5f55, depthWrite: false })); this.smoke.visible = false; this.smoke.frustumCulled = false; this.scene.add(this.smoke);
    this.fireGlow = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 110, map: smTex, transparent: true, opacity: .9, color: 0xff6a1a, depthWrite: false, blending: THREE.AdditiveBlending })); this.fireGlow.frustumCulled = false; this.scene.add(this.fireGlow);
    // event footprint highlight mesh (rebuilt per event)
    this.fx = { weather: null, fire: null };
  }
  // ----- overlays -----
  setOverlay(rgba) {
    if (!rgba) { if (this.ovMesh) this.ovMesh.visible = false; return; }
    if (!this.ovTex) { this.ovTex = new THREE.DataTexture(rgba, W, H); this.ovTex.flipY = true; this.ovTex.magFilter = THREE.LinearFilter; this.ovTex.needsUpdate = true;
      const m = new THREE.MeshBasicMaterial({ map: this.ovTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, opacity: 0.78 });
      this.ovMesh = new THREE.Mesh(this.tGeo, m); this.ovMesh.renderOrder = 2; this.scene.add(this.ovMesh); }
    else { this.ovTex.image.data.set(rgba); this.ovTex.needsUpdate = true; }
    this.ovMesh.visible = true;
  }
  // ----- player buildings -----
  syncProps(S, night) {
    const seen = new Set();
    for (const p of S.props) { if (p.owner !== 'player' && !p.projId) continue; seen.add(p.id);
      const key = `${p.status}|${stageOf(p)}|${(p.dmg || 0) > 0.6 ? 'x' : (p.dmg || 0) > 0.05 ? 'd' : ''}|${p.std}|${p.owner}|${JSON.stringify(p.mit || {})}`;
      let e = this.propMeshes.get(p.id); if (e && e.key === key) continue;
      if (e) { this.scene.remove(e.obj); e.obj.traverse(o => o.isMesh && o.geometry.dispose()); }
      const obj = buildingMesh(p, T); const pos = worldPos(p.gx, p.gy); obj.position.copy(pos); obj.rotation.y = p.rot || 0;
      this.scene.add(obj); this.propMeshes.set(p.id, { obj, key });
      if (!e) this.hideTreesNear(p.gx, p.gy, 0.9);
    }
    for (const [id, e] of this.propMeshes) if (!seen.has(id)) { this.scene.remove(e.obj); this.propMeshes.delete(id); }
  }
  // ----- camera -----
  flyTo(gx, gy, dist = 1800, tilt = 0.9, az = null, dur = 2.2) {
    const tgt = worldPos(gx, gy); const cur = this.camera.position.clone().sub(this.controls.target); const a = az ?? Math.atan2(cur.x, cur.z);
    const off = new THREE.Vector3(Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt)).multiplyScalar(dist);
    this.anim = { t: 0, dur: this.reduced ? 0.01 : dur, p0: this.camera.position.clone(), q0: this.controls.target.clone(), p1: tgt.clone().add(off), q1: tgt };
  }
  path(pts, dur, done) { this.anim = null; this.pathAnim = { pts: pts.map(p => p.clone()), t: 0, dur: this.reduced ? 0.01 : dur, done }; }
  bindPointer() {
    const el = this.renderer.domElement; let down = null;
    el.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY, performance.now()]; });
    el.addEventListener('pointerup', e => { if (!down) return; const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]); if (moved < 5 && e.button === 0) { const g = this.pick(e); if (g) this.emit('click', g, e); } down = null; });
    el.addEventListener('pointermove', e => { this.mouse = e; });
    el.addEventListener('pointerleave', () => { this.mouse = null; this.emit('hover', null); });
  }
  pick(e) { // ray-march the heightfield (much cheaper than mesh raycasting)
    const rect = this.renderer.domElement.getBoundingClientRect(); const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, this.camera); const o = rc.ray.origin, d = rc.ray.direction;
    let t = 0, step = 30, prev = null;
    for (let k = 0; k < 2400; k++) { const p = o.clone().addScaledVector(d, t); const gx = T.wx2gx(p.x), gy = T.wz2gy(p.z);
      if (gx >= 0 && gy >= 0 && gx < W && gy < H) { const hy = wy(Math.max(T.elevAt(gx, gy), T.water[T.idx(gx, gy)] ? T.LAKE + .6 : 0)); if (p.y <= hy) { if (step > 2) { t -= step; step /= 4; continue; } return { gx, gy, i: T.idx(gx, gy), water: !!T.water[T.idx(gx, gy)] }; } }
      else if (p.y < wy(600)) return null; t += step; step = Math.min(step * 1.02, 80); }
    return null;
  }
  // Push the near clip plane out as the camera rises: a fixed 4 m near plane leaves too little depth precision
  // at distance, so the lake surface (0.6 m above the lakebed) z-fights and flickers as the camera moves.
  syncNear() { const p = this.camera.position, gx = T.wx2gx(p.x), gy = T.wz2gy(p.z);
    const ground = gx >= 0 && gy >= 0 && gx < W && gy < H ? wy(Math.max(T.elevAt(gx, gy), T.LAKE)) : wy(T.LAKE);
    const n = clamp((p.y - ground) * 0.2, 4, 150); if (Math.abs(n - this.camera.near) > 0.5) { this.camera.near = n; this.camera.updateProjectionMatrix(); } }
  setTimeOfDay(f) { this.tod = f; }
  // Title-screen flyover: a slow, wide orbit of the lake at a few hundred metres to a few kilometres up, with the
  // light running from a misty dawn through the day to dusk and the first lit windows. Leaving it puts the camera,
  // light and mist back exactly as they were.
  setMenuFly(on, keepCam) {
    if (this.labelLayer) this.labelLayer.style.visibility = on ? 'hidden' : '';
    if (on && !this.menuFly) { this.menuSave = { p: this.camera.position.clone(), t: this.controls.target.clone(), tod: this.tod, todAuto: this.todAuto, mist: this.mist || 0, weather: this.weather };
      this.menuFly = { t: 0 }; this.anim = null; this.pathAnim = null; this.controls.enabled = false; if (this.weather && this.weather !== 'clear') this.setWeather('clear'); }
    if (!on && this.menuFly) { const m = this.menuSave; this.menuFly = null; this.controls.enabled = true; if (!keepCam) { this.camera.position.copy(m.p); this.controls.target.copy(m.t); } this.tod = m.tod; this.todAuto = m.todAuto; this.mist = m.mist; if (m.weather) this.setWeather(m.weather); this.controls.update(); }
  }
  menuFlyFrame(dt) {
    const a = this.menuFly, still = this.reduced; a.t += still ? 0 : dt; const t = a.t + 24;
    const c = this.menuCentre || (this.menuCentre = worldPos(262, 400)), th = 2.35 + t * 6.2832 / 520, r = 7600 + 2200 * Math.sin(t * 0.0137), h = 1500 + 1000 * (0.5 + 0.5 * Math.sin(t * 0.0211 + 1.3));
    this.camera.position.set(c.x + Math.sin(th) * r, c.y + h, c.z + Math.cos(th) * r);
    this.controls.target.set(c.x + Math.sin(t * 0.017) * 1800 - Math.sin(th) * 1500, c.y, c.z + Math.cos(t * 0.011) * 1800 - Math.cos(th) * 1500);
    this.camera.lookAt(this.controls.target);
    // golden morning → midday → dusk with the first lit windows → back, every three minutes; mist in the valleys at either end
    const k = 0.5 - 0.5 * Math.cos(a.t * 6.2832 / 180 + 0.675); this.tod = still ? 0.2 : 0.05 + 0.91 * k;
    const edge = Math.min(this.tod, 1.0 - this.tod); this.mist = 0.75 * (1 - clamp((edge - 0.02) / 0.16, 0, 1));
  }
  frame(dt, S) {
    this.t += dt; const c = this.controls;
    if (this.anim) { const a = this.anim; a.t += dt; const k = clamp(a.t / a.dur, 0, 1), e = k * k * (3 - 2 * k); this.camera.position.lerpVectors(a.p0, a.p1, e); c.target.lerpVectors(a.q0, a.q1, e); if (k >= 1) this.anim = null; }
    if (this.pathAnim) { const a = this.pathAnim; a.t += dt; const k = clamp(a.t / a.dur, 0, 1); const curve = a.curve || (a.curve = new THREE.CatmullRomCurve3(a.pts)); const e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const p = curve.getPointAt(e), ahead = curve.getPointAt(Math.min(1, e + 0.02)); if (this.heliFollow) { this.heli.position.copy(p); this.heli.lookAt(ahead); this.heli.rotateY(Math.PI); this.heli.visible = true;
        const back = p.clone().sub(ahead).setY(0).normalize().multiplyScalar(this.cockpit ? -2 : 140); this.camera.position.copy(p).add(back).add(new THREE.Vector3(0, this.cockpit ? 1 : 45, 0)); c.target.copy(this.cockpit ? ahead.clone().add(new THREE.Vector3(0, -30, 0)) : ahead); }
      else { this.camera.position.copy(p); c.target.copy(ahead.clone().lerp(curve.getPointAt(Math.min(1, e + .12)), .5)); c.target.y -= 400; }
      if (k >= 1) { this.pathAnim = null; this.heliFollow = false; this.heli.visible = this.heliIdle || false; a.done && a.done(); } }
    if (this.menuFly) this.menuFlyFrame(dt); else if (!this.pathAnim) c.update();
    this.lifeFrame(dt);
    // keyboard camera
    if (this.keys) { const k = this.keys, sp = (this.camSpeed || 1) * dt * this.camera.position.distanceTo(c.target) * 0.9; const fwd = c.target.clone().sub(this.camera.position).setY(0).normalize(), right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
      const mv = new THREE.Vector3(); if (k.w) mv.add(fwd); if (k.s) mv.sub(fwd); if (k.d) mv.add(right); if (k.a) mv.sub(right); if (mv.lengthSq()) { mv.normalize().multiplyScalar(sp); this.camera.position.add(mv); c.target.add(mv); }
      if (k.q || k.e) { const ang = (k.q ? 1 : -1) * dt * 0.9; const off = this.camera.position.clone().sub(c.target); off.applyAxisAngle(new THREE.Vector3(0, 1, 0), ang); this.camera.position.copy(c.target).add(off); } }
    // keep target on the ground
    const tg = c.target, gx = T.wx2gx(tg.x), gy = T.wz2gy(tg.z); if (gx > 0 && gy > 0 && gx < W && gy < H) tg.y += (wy(T.elevAt(gx, gy)) - tg.y) * 0.1;
    tg.x = clamp(tg.x, -W * CELL / 2, W * CELL / 2); tg.z = clamp(tg.z, -H * CELL / 2, H * CELL / 2);
    if (this.camera.position.y < wy(T.elevAt(T.wx2gx(this.camera.position.x), T.wz2gy(this.camera.position.z))) + 25) this.camera.position.y = wy(T.elevAt(T.wx2gx(this.camera.position.x), T.wz2gy(this.camera.position.z))) + 25;
    // time of day: auto cycles gently between morning and evening
    if (this.todAuto && !this.reduced && !this.menuFly) this.tod = 0.1 + 0.84 * (0.5 - 0.5 * Math.cos(this.t / 300 * 6.2832)); // dawn to dusk and back
    const f = this.tod, elevA = Math.sin(f * Math.PI) * 62 - 2, az = 70 + f * 220; // degrees
    const night = clamp((4 - elevA) / 10, 0, 1); this.night = night;
    this.sun.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevA), THREE.MathUtils.degToRad(az));
    const smokeK = this.fireActive ? 1 : 0;
    this.sky.material.uniforms.sunPosition.value.copy(this.sun); this.sky.material.uniforms.turbidity.value = 4 + smokeK * 14 + (this.weather === 'rain' ? 8 : 0);
    const d = this.dir; d.position.copy(c.target).addScaledVector(this.sun, 15000); d.target.position.copy(c.target); d.intensity = (2.6 * clamp(elevA / 18, 0, 1) + 0.05) * (1 - 0.45 * smokeK) * (this.weather === 'rain' ? 0.45 : 1);
    d.color.setHSL(0.09, 0.6, clamp(0.55 + elevA / 120, 0.5, 0.95)); if (smokeK) d.color.setHex(0xffb070);
    const dist = this.camera.position.distanceTo(c.target), sh = clamp(dist * 0.9, 900, 9000); const scam = d.shadow.camera; if (Math.abs(scam.right - sh) > 50) { scam.left = -sh; scam.right = sh; scam.top = sh; scam.bottom = -sh; scam.updateProjectionMatrix(); }
    this.hemi.intensity = 0.14 + 0.86 * (1 - night); this.renderer.toneMappingExposure = 0.5 - night * 0.24;
    // distance haze: blue-grey by day, warm near sunrise and sunset, deep blue at night; it also tints the lowest sky
    const low = clamp(1 - Math.abs(elevA - 4) / 16, 0, 1), fogC = this.fogC || (this.fogC = new THREE.Color()), warm = this.warmC || (this.warmC = new THREE.Color());
    fogC.setHSL(0.585, 0.36, 0.63 - night * 0.5); warm.setHSL(0.075, 0.52, 0.62 - night * 0.36); fogC.lerp(warm, low * 0.8 * (1 - night * 0.6));
    const mist = this.mist || 0; if (mist && !smokeK) { const mc = (this.mistC || (this.mistC = new THREE.Color())).setHex(0xc9d2d6).lerp(warm, low * 0.7); fogC.lerp(mc, mist * 0.5 * (1 - night)); }
    if (smokeK) fogC.setHex(0x8d7a68); if (this.weather === 'rain') fogC.lerp(this.rainC || (this.rainC = new THREE.Color(0x8e98a0)), 0.5);
    this.scene.fog.color.copy(fogC); this.sky.material.uniforms.uHaze.value.copy(fogC).convertLinearToSRGB(); // the sky's uniform is read through a colour-space step the fog skips; this cancels it (measured)
    const camH = Math.max(0, this.camera.position.y - wy(T.LAKE)), fNear = smokeK ? 3000 : (9000 - mist * 6000) + camH * 0.6, fFar = smokeK ? 26000 : (85000 - mist * 45000) + camH * 1.5;
    this.scene.fog.near = fNear; this.scene.fog.far = Math.min(fFar, 200000);
    if (!this.envT || this.t - this.envT > 6) { this.envT = this.t; if (this.envRT) this.envRT.dispose(); const sc = new THREE.Scene(); const s2 = new Sky(); s2.scale.setScalar(1000); Object.entries(this.sky.material.uniforms).forEach(([k, v]) => { if (s2.material.uniforms[k]) s2.material.uniforms[k].value = v.value?.clone ? v.value.clone() : v.value; }); sc.add(s2); this.envRT = this.pmrem.fromScene(sc); this.scene.environment = this.envRT.texture; }
    this.exWalls.material.emissive.setRGB(night * .55, night * .42, night * .2); setNight(night);
    this.waterNormal.offset.x = this.t * 0.01; this.waterNormal.offset.y = this.t * 0.006;
    // traffic
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), pp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    if (this.routes.length) this.carState.forEach((cs, i) => { const rt = this.routes[cs.r]; cs.t += cs.v * dt * 20 / rt.length * (this.timeScale || 1); if (cs.t > 1) cs.t -= 1; if (cs.t < 0) cs.t += 1;
      const f2 = cs.t * (rt.length - 1), k = Math.floor(f2), a = rt[k], b = rt[Math.min(rt.length - 1, k + 1)]; pp.lerpVectors(a, b, f2 - k); const ang = Math.atan2(b.x - a.x, b.z - a.z) + (cs.v < 0 ? Math.PI : 0); q.setFromAxisAngle(up, ang); M.compose(pp, q, s); this.cars.setMatrixAt(i, M); });
    this.cars.instanceMatrix.needsUpdate = true;
    if (this.heli.visible) this.rotor.rotation.y += dt * 40;
    this.weatherFrame(dt); this.fireFrame(dt);
    this.syncNear();
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  }
  placeLabels() {
    const w = this.el.clientWidth, h = this.el.clientHeight, v = new THREE.Vector3(), cp = this.camera.position;
    const place = (d, p, minD, maxD) => { v.copy(p).project(this.camera); const dist = cp.distanceTo(p); if (v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1 || dist > maxD || dist < minD) { d.style.display = 'none'; return; }
      d.style.display = ''; d.style.transform = `translate(-50%,-100%) translate(${(v.x * .5 + .5) * w}px,${(-v.y * .5 + .5) * h}px)`; };
    for (const l of this.labels) place(l.d, l.p, l.cls === 'road' ? 200 : 0, l.cls === 'town' ? 40000 : l.cls === 'village' ? 26000 : l.cls === 'water' ? 45000 : l.cls === 'road' ? 9000 : 16000);
    for (const m of this.siteMarks.values()) place(m.d, m.p, 0, 30000);
    if (this.extraPins) for (const m of this.extraPins) place(m.d, m.p, 0, 30000);
  }
  // ----- weather and fire -----
  setWeather(kind) { this.weather = kind; this.particles.visible = !!kind && kind !== 'clear'; if (kind === 'snow') { this.particles.material.size = 3; this.particles.material.color.set(0xffffff); } else if (kind === 'hail') { this.particles.material.size = 4; this.particles.material.color.set(0xeef4ff); } else if (kind === 'rain') { this.particles.material.size = 2; this.particles.material.color.set(0xaabbd0); } }
  weatherFrame(dt) {
    if (!this.particles.visible) return; const a = this.particles.geometry.attributes.position.array, c = this.camera.position, tg = this.controls.target, R = Math.max(300, c.distanceTo(tg) * 0.8);
    const vy = this.weather === 'snow' ? 40 : this.weather === 'hail' ? 400 : 300;
    for (let i = 0; i < this.pN; i++) { let y = a[i * 3 + 1] - vy * dt; if (y < tg.y - 50 || Math.abs(a[i * 3] - tg.x) > R) { a[i * 3] = tg.x + (Math.random() - .5) * 2 * R; a[i * 3 + 2] = tg.z + (Math.random() - .5) * 2 * R; y = tg.y + Math.random() * R; } a[i * 3 + 1] = y; if (this.weather === 'snow') a[i * 3] += Math.sin(this.t + i) * dt * 8; }
    this.particles.geometry.attributes.position.needsUpdate = true;
  }
  // fire: cells from a footprint ordered by arrival time; progress 0..1 animates the front
  showFire(fire, G, progress) {
    this.fireActive = !!fire; this.smoke.visible = !!fire; this.fireGlow.visible = !!fire;
    if (!fire) return; this.fireData = { fire, G, progress };
  }
  fireFrame(dt) {
    if (!this.fireActive || !this.fireData) return; const { fire, G } = this.fireData; const pr = this.fireData.progress; const maxT = fire.hours * 10;
    const burning = [], burnt = []; for (let p = 0; p < fire.cells.length; p++) { const at = fire.arr[p]; if (at > maxT) continue; const f = at / maxT; if (f <= pr && f > pr - 0.18) burning.push(fire.cells[p]); }
    const glow = new Float32Array(Math.min(burning.length, 1500) * 3); for (let n = 0; n < glow.length / 3; n++) { const k = burning[(n * 7919) % burning.length], gx = (k % G.CW) * 3 + 1.5 + Math.random() - .5, gy = ((k / G.CW) | 0) * 3 + 1.5 + Math.random() - .5; const p = worldPos(gx, gy); glow[n * 3] = p.x; glow[n * 3 + 1] = p.y + 20 + Math.random() * 20; glow[n * 3 + 2] = p.z; }
    this.fireGlow.geometry.setAttribute('position', new THREE.BufferAttribute(glow, 3));
    const a = this.smoke.geometry.attributes.position.array, src = burning.length ? burning : null;
    for (let i = 0; i < this.smokeN; i++) { const s = this.smokeSeed[i]; s[2] += dt * 0.08; if (s[2] > 1 && src) { s[2] = 0; s[0] = src[(Math.random() * src.length) | 0]; }
      if (!src) continue; const k = s[0] | 0, gx = (k % G.CW) * 3 + 1.5, gy = ((k / G.CW) | 0) * 3 + 1.5; const base = worldPos(gx, gy); const rise = s[2] * 1800, drift = s[2] * 2600;
      a[i * 3] = base.x + drift * 0.75 + Math.sin(i) * 120; a[i * 3 + 1] = base.y + 40 + rise; a[i * 3 + 2] = base.z + drift * 0.55 + Math.cos(i) * 120; }
    this.smoke.geometry.attributes.position.needsUpdate = true;
  }
}

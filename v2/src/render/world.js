// Three.js presentation of the real Jindabyne terrain. Reads simulation state; never writes it.
import * as THREE from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from '../geo/terrain.js';
import { clamp, lerp, monthOf, makeRng } from '../core/util.js';
import { buildingMesh, stageOf, setNight } from './buildings.js';
import { IMAGERY } from '../data/imagery.js';
import { Ground, GROUND_PARS } from './ground.js';
import { Grass } from './grass.js';
import { Shrubs } from './shrubs.js';
import { Estate } from './estate.js';
import { buildMainStreet } from './mainstreet.js';
import { CENTRE } from '../geo/towncentre.js';
import { REGION } from '../data/region.js';
import { BAND } from '../data/band.js';
import { b64ToBytes } from '../core/util.js';
import { buildForest, tintForest, buildBandForest, buildPaddockTrees } from './trees.js';
import { buildRocks } from './rocks.js';
import { buildTown } from './town.js';
import { buildTraffic } from './traffic.js';
import { buildAnimals } from './animals.js';
import { buildFarms } from './farms.js';
import { buildConstruction } from './construction.js';
import { hasMeshy, meshyGeometry, meshyTexture } from './meshy.js';
import { uNight as archNight } from './materials.js';
import { SEASON_U } from './scatter.js';
import { loadArchTextures } from './archtex.js';
import { WxOverlay } from './wxoverlay.js';

const { W, H, CELL } = T;
export const VX = { ex: 1.0 }; // vertical exaggeration (display only)
const wy = h => (h - 900) * VX.ex; // world Y from elevation (m)
// painted scrub for the terrain shader: one octave of shrub crowns on a jittered grid of cell size cs (m); returns
// 0..1 darkness, with a lit top edge and a short shadow so each crown reads as a bush, antialiased to the pixel size fp
const SCRUB_GLSL = `
float scrubH(vec2 c, float k) { return fract(sin(dot(c, vec2(127.1, 311.7)) + k) * 43758.5453); }
float scrubL(vec2 p, float cs, float dens, float fp) { vec2 c = floor(p / cs); float acc = 0.0;
  for (int j = 0; j < 4; j++) { vec2 cc = c + vec2(float(j & 1), float(j >> 1)) - 0.5; cc = floor(cc + 0.5);
    float h = scrubH(cc, 1.7); if (h > dens) continue;
    vec2 o = (cc + 0.2 + 0.6 * vec2(scrubH(cc, 3.1), scrubH(cc, 5.3))) * cs; float r = cs * (0.22 + 0.22 * scrubH(cc, 7.9));
    vec2 d = p - o; float aa = fp * 0.9, crown = 1.0 - smoothstep(r - aa, r + aa, length(d)), sh = 1.0 - smoothstep(r - aa, r + aa, length(d - vec2(r * 0.55, r * 0.35)));
    acc = max(acc, max(crown * mix(0.95, 0.5, smoothstep(0.0, -r, d.x * 0.5 + d.y)), sh * 0.5)); }
  return clamp(acc, 0.0, 1.0); }
`;
// the title screen's still view (see menuFlyFrame)
const MENU_POSE = [326, 448, 45, 288, 414, 0, 0.16]; // over the wooded slope east of the town, looking north-west up the lake
export const worldPos = (gx, gy) => new THREE.Vector3(T.gx2wx(gx), wy(T.elevAt(gx, gy)), T.gy2wz(gy));

export class World {
  constructor(el, opts = {}) {
    this.el = el; this.q = opts.quality || 'high'; this.listeners = {}; this.labels = []; this.siteMarks = new Map(); this.propMeshes = new Map(); this.t = 0; this.tod = 0.38; this.todAuto = true; this.reduced = !!opts.reducedMotion;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: this.q !== 'low', powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio, this.q === 'high' ? 1.5 : 1.25)); /* OzBot perf: 2 on a Retina screen drew four times the pixels; adapt() steps it down further if needed */ r.setSize(el.clientWidth, el.clientHeight);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.55; r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = this.q !== 'low'; r.shadowMap.type = THREE.PCFShadowMap;
    el.appendChild(r.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, el.clientWidth / el.clientHeight, 4, 250000);
    this.camera.position.set(2500, 5200, 9800);
    const c = this.controls = new MapControls(this.camera, r.domElement);
    c.enableDamping = true; c.dampingFactor = 0.08; c.maxPolarAngle = 1.45; c.minDistance = 35; c.maxDistance = 32000; c.screenSpacePanning = false; c.zoomSpeed = 1.1;
    c.target.set(1200, 30, 900);
    /* the year on the land (seasons.js): uSnow = snow line (world Y), cover 0..1, raggedness (m); uSeaT = spring flush, summer curing, creek flow, time */
    this.uSea = { uSnow: { value: new THREE.Vector4(2000, 0, 130, 0) }, uSeaT: { value: new THREE.Vector4(0, 0, 0.2, 0) } }; this.wetK = 0; this.cloudK = 0; this.hazeK = 0; this.stormK = 0; this.flash = 0;
    this.buildSky(); this.buildLights(); this.buildTerrain(); this.buildWater(); this.buildRoads(); this.buildCreeks(); this.buildExisting(); this.mainStreet = buildMainStreet(this); this.buildTrees(); this.buildLabels(); this.buildDynamic(); this.buildLife(); this.estate = new Estate(this); this.mainStreet.settle(); this.construction = buildConstruction(this);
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
    const shoreD = new Float32Array(w * h); for (let v = 0; v < w * h; v++) { const i = this.tIdx[v]; shoreD[v] = T.water[i] ? -30 : Math.min(T.dlake[i], 400); }
    g.setAttribute('shoreD', new THREE.BufferAttribute(shoreD, 1));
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
    const G = this.ground = new Ground(this), gq = this.q === 'low' ? 0 : 1;
    const m = this.tMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0, flatShading: false });
    const lakeY = wy(T.LAKE + 0.6);
    m.onBeforeCompile = sh => { sh.uniforms.uDetail = { value: det }; sh.uniforms.uLakeY = { value: lakeY }; Object.assign(sh.uniforms, G.u); Object.assign(sh.uniforms, this.uSea); Object.assign(sh.uniforms, { uBand: { value: this.bandTex }, uBOff: { value: this.bandU.off }, uBSize: { value: this.bandU.size }, uHalf: { value: this.bandU.half } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 ovl; attribute vec2 aux; attribute float shoreD; varying vec4 vOvl; varying vec2 vAux; varying vec3 vWp; varying vec3 vWn; varying float vShore;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOvl = ovl; vAux = aux; vShore = shoreD; vWp = (modelMatrix * vec4(position, 1.0)).xyz; vWn = normalize(mat3(modelMatrix) * normal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDetail; uniform float uLakeY; uniform vec4 uSnow; uniform vec4 uSeaT; uniform sampler2D uBand; uniform vec2 uBOff; uniform vec2 uBSize; uniform vec2 uHalf; varying vec4 vOvl; varying vec2 vAux; varying vec3 vWp; varying vec3 vWn; varying float vShore;\n' + GROUND_PARS + 'float gNearW = 0.0, gHgt = 0.0;' + SCRUB_GLSL)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          // fine ground relief close to the camera: a bump from two octaves of the detail noise, stronger on open,
          // steeper ground (rock and tussock) and fading out with distance, so slopes read as rough ground, not a sheet
          { float camB = length(vWp - cameraPosition), kB = (1.0 - smoothstep(150.0, 2600.0, camB)) * (0.5 + 0.8 * (1.0 - vWn.y) * 3.0);
            if (kB > 0.01) { vec2 p = vWp.xz; float e = 0.9;
              float hx = texture2D(uDetail, (p + vec2(e, 0.0)) / 7.0).r - texture2D(uDetail, (p - vec2(e, 0.0)) / 7.0).r + 0.5 * (texture2D(uDetail, (p + vec2(e, 0.0)) / 2.3).r - texture2D(uDetail, (p - vec2(e, 0.0)) / 2.3).r);
              float hz = texture2D(uDetail, (p + vec2(0.0, e)) / 7.0).r - texture2D(uDetail, (p - vec2(0.0, e)) / 7.0).r + 0.5 * (texture2D(uDetail, (p + vec2(0.0, e)) / 2.3).r - texture2D(uDetail, (p - vec2(0.0, e)) / 2.3).r);
              vec3 nW = normalize(vWn - vec3(hx, 0.0, hz) * 0.55 * kB * (1.0 - 0.7 * gNearW)); normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz); } }
          // fine relief of the close-up ground (grass blades, tussocks, stones, leaves) from the blended height map
          if (gNearW > 0.003) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec2 dh = vec2(dFdx(gHgt), dFdy(gHgt)) * 0.06 * gNearW;
            vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
            normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          // Close-up texture by land cover. Low-frequency noise is kept very weak: it used to add blotches on top of the
          // satellite image's own patchwork. Detail fades in near the camera, where the 10 m image is too soft.
          float camD = length(vWp - cameraPosition), near = 1.0 - smoothstep(250.0, 3200.0, camD), mid = 1.0 - smoothstep(1500.0, 12000.0, camD);
          float d2 = texture2D(uDetail, vWp.xz / 9.0).r, d4 = texture2D(uDetail, vWp.xz / 2.7).r, d5 = texture2D(uDetail, vWp.xz / 23.0 + 0.37).r;
          float tree = vAux.y;
          // eucalypt canopy: clumped crowns with darker gaps; grass: fine tussock grain
          float canopy = smoothstep(0.35, 0.75, d5 * 0.6 + d2 * 0.4);
          vec3 c0 = diffuseColor.rgb;
          // over the map's last ~900 m its 10 m image hands over to the 20 m near-band image that continues outside,
          // so the edge of the playable area is not a visible seam
          float dIn = min(uHalf.x - abs(vWp.x), uHalf.y - abs(vWp.z)), eb = 1.0 - smoothstep(60.0, 900.0, dIn);
          if (eb > 0.0) c0 = mix(c0, texture2D(uBand, vec2((vWp.x + uBOff.x) / uBSize.x, 1.0 - (vWp.z + uBOff.y) / uBSize.y)).rgb, eb * 0.9);
          // sharpen the satellite colour (unsharp mask against a softer mip) so field edges, tracks and tree lines
          // stay defined at medium zoom instead of running into each other
          { float kSh = 0.85 * (1.0 - smoothstep(2500.0, 16000.0, camD)) * (1.0 - eb); vec2 tsz = vec2(textureSize(map, 0)); float lod0 = max(0.0, 0.5 * log2(max(dot(dFdx(vMapUv * tsz), dFdx(vMapUv * tsz)), dot(dFdy(vMapUv * tsz), dFdy(vMapUv * tsz))))); vec3 cBl = textureLod(map, vMapUv, lod0 + 1.8).rgb;
            c0 = clamp(c0 + (c0 - cBl) * kSh, c0 * 0.45, c0 * 1.9 + 0.01); }
          // close-up ground materials, height-blended (see ground.js)
          gNearW = uGOn * (1.0 - smoothstep(${gq ? '600.0, 5200.0' : '300.0, 1600.0'}, camD));
          if (gNearW > 0.003) {
            vec4 mw = texture2D(uGMat, vec2(vMapUv.x, 1.0 - vMapUv.y));
            float lawnK = step(vOvl.b * 1.25, vOvl.g) * step(vOvl.r * 1.05, vOvl.g) * vOvl.a;
            float steepG = 1.0 - smoothstep(0.45, 0.92, vWn.y); // wide range: the 30 m mesh's normals step from triangle to triangle
            // projected from above everywhere: switching to a side projection on steep faces flips per triangle on
            // slopes that face diagonally, which painted bands down the hills
            vec2 p = vWp.xz, ddx = dFdx(p), ddy = dFdy(p);
            // tile sizes: big enough that clumps, tussocks and leaf drifts (0.3-2 m) read at the usual 100-1500 m
            // camera distance, where single blades are smaller than a pixel
            vec4 tP = gLayer(p / 4.2, mix(0.0, 5.0, step(0.5, lawnK)), ddx / 4.2, ddy / 4.2), tT = gLayer(p / 5.5, 1.0, ddx / 5.5, ddy / 5.5), tS = gLayer(p / 3.6, 2.0, ddx / 3.6, ddy / 3.6);
            vec4 tR = gLayer(p / 9.0, 3.0, ddx / 9.0, ddy / 9.0), tL = gLayer(p / 4.8, 4.0, ddx / 4.8, ddy / 4.8);
            // large-scale ragged boundaries between materials: the 10 m weights perturbed by 3-12 m noise
            float nb = texture2D(uDetail, p / 41.0).r - 0.5 + 0.5 * (texture2D(uDetail, p / 13.0).r - 0.5) + 0.3 * (texture2D(uDetail, p / 3.7).r - 0.5);
            // rock on steep faces, except under forest (steep wooded slopes stay leaf litter, not bare granite)
            float rk = steepG * (1.0 - 0.85 * mw.a), wR = rk * 0.75 + mw.b * rk + nb * 0.6 * rk;
            vec4 w4 = clamp(mw * (1.0 - 0.8 * rk) + vec4(nb, -nb, nb * 0.6, -nb * 0.8) * 0.7, 0.0, 1.0);
            float bP = w4.r + tP.a * 0.14, bT = w4.g + tT.a * 0.14, bS = w4.b + tS.a * 0.14, bL = w4.a + tL.a * 0.14, bR = wR + tR.a * 0.14;
            float mx = max(max(max(bP, bT), max(bS, bL)), bR) - 0.05;
            float fP = max(bP - mx, 0.0), fT = max(bT - mx, 0.0), fS = max(bS - mx, 0.0), fL = max(bL - mx, 0.0), fR = max(bR - mx, 0.0), fs = fP + fT + fS + fL + fR + 1e-4;
            // each material's own albedo, tinted so that the materials' average over ~80 m matches the satellite's
            // ~80 m average: the image sets the colour of the land, the materials set where each colour is, with
            // crisp edges, instead of the 10 m pixels smearing into each other
            vec3 aP = pow(tP.rgb, vec3(2.2)), aT = pow(tT.rgb, vec3(2.2)), aS = pow(tS.rgb, vec3(2.2)), aR = pow(tR.rgb, vec3(2.2)), aL = pow(tL.rgb, vec3(2.2));
            vec3 albedo = (aP * fP + aT * fT + aS * fS + aR * fR + aL * fL) / fs;
            // more contrast in the textures' own variation as they shrink with distance (mip averaging flattens them)
            float kC = 1.3 + 1.2 * smoothstep(80.0, 900.0, camD); vec3 aM = (meanW4(fP, fT, fS, fR, fL, fs, lawnK)); albedo = max(aM + (albedo - aM) * kC, albedo * 0.3);
            // projected from above, the textures stretch into streaks down steep faces: calm them there towards the mix's mean
            albedo = mix(albedo, aM, smoothstep(0.86, 0.6, vWn.y) * 0.85);
            // absolute mip levels: a bias is relative to the (negative) close-up level and does nothing near the camera
            vec4 mwL = textureLod(uGMat, vec2(vMapUv.x, 1.0 - vMapUv.y), 4.6); float stL = steepG * (1.0 - 0.85 * mwL.a);
            vec3 meanL = ((lawnK > 0.5 ? uGMean[5] : uGMean[0]) * mwL.r + uGMean[1] * mwL.g + uGMean[2] * mwL.b + uGMean[4] * mwL.a) * (1.0 - 0.8 * stL) + uGMean[3] * 0.8 * stL;
            vec3 cLow = textureLod(map, vMapUv, 4.6).rgb;   // ~250 m: hue and overall brightness of the land only
            // brightness from the image fully, hue only partly (a per-channel ratio turns grey grit blue on brown land)
            float lC = dot(cLow, vec3(0.2126, 0.7152, 0.0722)), lM = dot(meanL, vec3(0.2126, 0.7152, 0.0722));
            vec3 tint = clamp(lC / max(lM, 0.004) * mix(vec3(1.0), (cLow / max(lC, 0.003)) / (meanL / max(lM, 0.003)), 0.55), vec3(0.05), vec3(4.0));
            vec3 matCol = albedo * tint;
            // a little of the (sharpened) 10 m image survives so tracks, sheds and real patches still show
            vec3 rat = c0 / max(cLow, vec3(0.003)); float ratL = clamp(dot(rat, vec3(0.2126, 0.7152, 0.0722)), 0.4, 2.2);
            c0 = mix(c0, matCol * mix(1.0, ratL, 0.1), gNearW * 0.95);
            gHgt = (tP.a * fP + tT.a * fT + tS.a * fS + tR.a * fR + tL.a * fL) / fs * (1.0 + 2.0 * fR / fs);
          }
          c0 *= mix(1.0 + (d2 - 0.5) * 0.12 * mid + (d4 - 0.5) * 0.16 * near, 0.82 + 0.3 * canopy * (0.6 + 0.4 * mid), tree * mid);
          // steep faces show granite: grey, slightly lighter, streaked down the slope
          float steep = 1.0 - smoothstep(0.62, 0.86, vWn.y);
          vec3 rock = vec3(0.34, 0.33, 0.31) * (0.8 + 0.4 * texture2D(uDetail, vec2(vWp.x + vWp.z, vWp.y * 3.0) / 23.0).r);
          c0 = mix(c0, rock, steep * 0.4);
          // painted scrub: from a few hundred metres out the 3D bushes (shrubs.js) are a pixel or two, so the open
          // country also carries a crisp, dense scatter of small dark shrub crowns, sized to stay a few pixels across
          // at any distance, so the land reads as scrub and tussock instead of a soft wash
          { vec4 mwS = texture2D(uGMat, vec2(vMapUv.x, 1.0 - vMapUv.y)); float openK = clamp(mwS.g * 1.15 + mwS.r * 0.85 + mwS.a * 0.45 - mwS.b * 1.2, 0.0, 1.0) * (1.0 - tree * 0.5) * uGOn * (1.0 - steep * 0.6);
            float kS = openK * smoothstep(200.0, 700.0, camD) * (1.0 - smoothstep(9000.0, 22000.0, camD)) * (1.0 - eb);
            if (kS > 0.01) { float fp = max(length(fwidth(vWp.xz)), 0.05), l = log2(max(fp * 3.2 / 2.5, 1.0)), lf = floor(l), bl = l - lf, cs = 2.5 * exp2(lf);
              float dens = 0.34 + 0.45 * mwS.g + 0.2 * mwS.a;
              float sA = scrubL(vWp.xz, cs, dens, fp), sB = scrubL(vWp.xz + 17.3, cs * 2.0, dens, fp), sk = mix(sA, sB, bl);
              c0 *= 1.0 - kS * sk * 0.55; } }
          // the season on open ground: the spring flush greens it, summer cures the grass to gold (the image is from March)
          { float openS = (1.0 - tree) * (1.0 - steep); c0 *= mix(vec3(1.0), vec3(0.8, 1.1, 0.62), uSeaT.x * 0.6 * openS) * mix(vec3(1.0), vec3(1.2, 1.05, 0.68), uSeaT.y * 0.5 * openS); }
          diffuseColor.rgb = c0 * mix(vAux.x, 1.0, 0.6 * gNearW);   // the 30 m valley shading would smear over the sharp ground
          vec3 oc = vOvl.rgb * (0.9 + 0.2 * d2);
          // lawns and paddocks are not one flat green: drier yellowed patches, darker damp hollows and mown texture
          float lawn = step(vOvl.b * 1.25, vOvl.g) * step(vOvl.r * 1.05, vOvl.g);
          oc *= mix(vec3(1.0), mix(vec3(0.8, 0.88, 0.78), vec3(1.22, 1.08, 0.78), smoothstep(0.3, 0.75, d5)) * (0.9 + 0.2 * d4), lawn * near);
          // turned earth on a building site (the red-brown overlay): clods, lighter dry patches and wheel ruts, not a flat wash
          { float earthK = step(vOvl.g * 1.5, vOvl.r) * step(vOvl.b * 1.5, vOvl.g) * near;
            if (earthK > 0.0) { float rut = smoothstep(0.36, 0.5, abs(fract((vWp.x * 0.8 + vWp.z * 0.6) / 2.6 + (d5 - 0.5) * 1.4) - 0.5)) * step(0.45, d2);
              oc *= mix(1.0, (0.62 + 0.8 * d4) * (0.85 + 0.4 * d5) * (1.0 - 0.3 * rut), earthK); } }
          diffuseColor.rgb = mix(diffuseColor.rgb, oc, vOvl.a);
          // the lake's draw-down shore: pale granite sand and gravel from the water up to a few metres above it, a
          // darker wet band right at the waterline, pebbly texture close up, and a ragged edge into the grass above
          float hA = vWp.y - uLakeY, sn = texture2D(uDetail, vWp.xz / 31.0 + 0.11).r, sn2 = texture2D(uDetail, vWp.xz / 5.3).r;
          float shoreBand = (1.0 - smoothstep(35.0, 120.0, vShore + (sn - 0.5) * 60.0)) * (1.0 - smoothstep(2.2, 5.5, hA + (sn - 0.5) * 3.0));
          vec3 sand = vec3(0.3, 0.255, 0.195) * (0.82 + 0.3 * sn2 + 0.12 * d4);
          if (gNearW > 0.003) { vec2 sp = vWp.xz / 3.4; vec4 tSh = textureGrad(uGTex, vec3(sp, 6.0), dFdx(sp), dFdy(sp));   // Will's granite lake-shore texture
            sand = mix(sand, vec3(0.3, 0.255, 0.195) * clamp(pow(tSh.rgb, vec3(2.2)) / uGMean[6], 0.2, 2.5) * (0.9 + 0.2 * sn2), gNearW); }
          sand = mix(sand, vec3(0.2, 0.19, 0.17), smoothstep(0.62, 0.8, sn2) * 0.6 * near);          // stones
          float wet = 1.0 - smoothstep(0.15, 1.1, hA + (d2 - 0.5) * 0.4);
          sand *= 1.0 - 0.42 * wet;
          diffuseColor.rgb = mix(diffuseColor.rgb, sand * vAux.x, shoreBand * 0.92);
          float bed = smoothstep(-0.2, -1.6, hA) * smoothstep(5.0, -25.0, vShore); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.1, 0.08) * (0.8 + 0.3 * sn2), 0.75 * bed);   // lake bed seen through the shallows
          // seasonal snow, per pixel: above the snow line, lower on south faces, ragged at the edge, thin on rock and
          // under the canopy just above the line (the trees stand dark out of it)
          { float sn3 = texture2D(uDetail, vWp.xz / 211.0).r + 0.5 * texture2D(uDetail, vWp.xz / 37.0).r - 0.75;
            float sH = vWp.y - uSnow.x + sn3 * uSnow.z + vWn.z * 160.0;
            float sK = smoothstep(0.0, 110.0, sH) * uSnow.y; sK *= (1.0 - 0.55 * steep) * (1.0 - 0.45 * tree * (1.0 - smoothstep(150.0, 400.0, sH)));
            sK = smoothstep(0.25, 0.75, sK + ((d4 - 0.5) * 0.35 * near + (d2 - 0.5) * 0.2) * smoothstep(0.0, 0.3, sK));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.96) * (0.9 + 0.1 * d2), sK * step(0.5, hA)); }`); };
    m.customProgramCacheKey = () => 'terrain-imagery-v5-' + gq;
    const mesh = this.terrain = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = this.q === 'high'; this.scene.add(mesh);
    this.buildRegion();
    this.colourTerrain(0, 1);
  }
  // The landscape around the game map (display only): real elevation and Sentinel-2 colour for 90 x 90 km, built
  // as rings that start exactly on the game map's edge, then a fogged apron to the horizon. The first 10 km use a
  // sharper near band (20 m colour, 90 m elevation, tools/prep_band.py) so the land does not drop abruptly into
  // blurry 60 m / 180 m country at the map edge; the band fades into the regional data before it runs out, and
  // the map's own image softens over its last kilometre to meet it. Rings are close together near the map and
  // spread out with distance. Lakes in the surrounding country are drawn as water; trees stand in the band.
  buildRegion() {
    const R = REGION, n = R.demW, u16 = new Uint16Array(b64ToBytes(R.elev).buffer), E = new Float32Array(n * n); for (let i = 0; i < n * n; i++) E[i] = u16[i] / 20;
    const B = BAND, bu = new Uint16Array(b64ToBytes(B.elev).buffer), BE = new Float32Array(B.demW * B.demH); for (let i = 0; i < BE.length; i++) BE[i] = bu[i] / 20;
    const M = T.META, regH = (wx, wz) => { // bilinear sample of the regional DEM at a world position
      const e = M.E0 + T.wx2gx(wx) * CELL, nn = M.N1 - T.wz2gy(wz) * CELL, x = clamp((e - R.E0) / R.demRes - .5, 0, n - 1.001), y = clamp((R.N1 - nn) / R.demRes - .5, 0, n - 1.001), x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * n + x0;
      return E[i] * (1 - fx) * (1 - fy) + E[i + 1] * fx * (1 - fy) + E[i + n] * (1 - fx) * fy + E[i + n + 1] * fx * fy; };
    const cub = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
    const bandH = (wx, wz) => { // bicubic sample of the near band DEM (smooth, no 90 m facets)
      const e = M.E0 + T.wx2gx(wx) * CELL, nn = M.N1 - T.wz2gy(wz) * CELL, x = clamp((e - B.E0) / B.demRes - .5, 1, B.demW - 2.001), y = clamp((B.N1 - nn) / B.demRes - .5, 1, B.demH - 2.001), x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0;
      const row = j => { const o = (y0 + j) * B.demW + x0; return cub(BE[o - 1], BE[o], BE[o + 1], BE[o + 2], fx); }; return cub(row(-1), row(0), row(1), row(2), fy); };
    this.bandH = bandH;
    const tp = this.tGeo.attributes.position, tw = this.tW, th = this.tH, step = this.q === 'low' ? 2 : 1, pts = [];
    const sides = [[x => x, tw - 1, 0, -1], [y => y * tw + tw - 1, th - 1, 1, 0], [x => (th - 1) * tw + (tw - 1 - x), tw - 1, 0, 1], [y => (th - 1 - y) * tw, th - 1, -1, 0]];
    const CK = this.q === 'low' ? 8 : 16;
    sides.forEach(([at, len, nx, nz], si) => { const [, , px, pz] = sides[(si + 3) % 4], a0 = Math.atan2(pz, px); let da = Math.atan2(nz, nx) - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      for (let j = 1; j < CK; j++) { const an = a0 + da * j / CK; pts.push([at(0), Math.cos(an), Math.sin(an)]); }
      for (let k = 0; k < len; k += step) pts.push([at(k), nx, nz]); });
    // ring distances: 30 m apart at the edge, never more than ~140 m apart across the near band, then geometric
    const np = pts.length, dists = [0]; let d = 30; const maxS = this.q === 'low' ? 260 : 140; while (d < B.pad + 1500) { dists.push(d); d += clamp(d * 0.14, 30, maxS); }
    while (d < 36000) { dists.push(d); d *= this.q === 'low' ? 1.42 : 1.22; } dists.push(36000, 60000, 110000, 180000);
    const nr = dists.length, pos = new Float32Array(nr * np * 3), uv = new Float32Array(nr * np * 2), fade = new Float32Array(nr * np);
    const bandW = dd => 1 - clamp((dd - B.pad * 0.62) / (B.pad * 0.3), 0, 1); // band elevation and colour fade into the region's between ~6 and 9 km out
    for (let r = 0; r < nr; r++) { const dd = dists[r];
      for (let k = 0; k < np; k++) { const [v, nx, nz] = pts[k], ex = tp.getX(v), ez = tp.getZ(v), eh = tp.getY(v), x = ex + nx * dd, z = ez + nz * dd;
        const ue = (M.E0 + T.wx2gx(x) * CELL - R.E0) / R.size, ve = (R.N1 - (M.N1 - T.wz2gy(z) * CELL)) / R.size, edge = Math.min(ue, 1 - ue, ve, 1 - ve);
        const w = clamp(dd / 450, 0, 1), ws = w * w * (3 - 2 * w), far = Math.max(clamp((dd - 36000) / 60000, 0, 1), 1 - clamp(edge / 0.06, 0, 1));
        const bw = bandW(dd), hb = bw > 0 ? bandH(x, z) : 0, hr = bw < 1 ? regH(x, z) : 0, hh = hb * bw + hr * (1 - bw);
        let h = r === 0 ? eh : lerp(eh, wy(hh), ws); h = lerp(h, wy(1000), far);
        const o = r * np + k; pos[o * 3] = x; pos[o * 3 + 1] = h - (r === 0 ? 0 : 0.3); pos[o * 3 + 2] = z; fade[o] = far;
        const e = M.E0 + T.wx2gx(x) * CELL, nn = M.N1 - T.wz2gy(z) * CELL; uv[o * 2] = (e - R.E0) / R.size; uv[o * 2 + 1] = 1 - (R.N1 - nn) / R.size; } }
    const ind = []; for (let r = 0; r < nr - 1; r++) for (let k = 0; k < np; k++) { const a = r * np + k, b = r * np + (k + 1) % np, c = a + np, e = b + np; ind.push(a, b, c, b, e, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('fade', new THREE.BufferAttribute(fade, 1)); g.setIndex(ind); g.computeVertexNormals();
    const tex = new THREE.TextureLoader().load(R.img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy()); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    const btex = this.bandTex = new THREE.TextureLoader().load(B.img); btex.colorSpace = THREE.SRGBColorSpace; btex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy()); btex.wrapS = btex.wrapT = THREE.ClampToEdgeWrapping;
    const ctex = this.bandCover = new THREE.TextureLoader().load(B.cover, t => this.onBandCover(t.image)); ctex.wrapS = ctex.wrapT = THREE.ClampToEdgeWrapping; ctex.magFilter = THREE.LinearFilter;
    const halfW = (tw - 1) * CELL * step / 2, halfH = (th - 1) * CELL * step / 2;
    // band texture coordinates from world x/z: u east, v north (image rows run south)
    this.bandU = { off: new THREE.Vector2(W * CELL / 2 + (M.E0 - B.E0), H * CELL / 2 + (B.N1 - M.N1)), size: new THREE.Vector2(B.w, B.h), half: new THREE.Vector2(halfW, halfH), pad: B.pad };
    const m = this.regionMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 });
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, this.uSea); Object.assign(sh.uniforms, { uDetail: { value: this.detailTex }, uBand: { value: btex }, uCover: { value: ctex }, uBOff: { value: this.bandU.off }, uBSize: { value: this.bandU.size }, uHalf: { value: this.bandU.half }, uPad: { value: B.pad } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fade; varying float vFade; varying vec3 vWp; varying vec3 vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade; vWp = (modelMatrix * vec4(position, 1.0)).xyz; vWn = normalize(mat3(modelMatrix) * normal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uSnow; uniform vec4 uSeaT; uniform sampler2D uDetail; uniform sampler2D uBand; uniform sampler2D uCover; uniform vec2 uBOff; uniform vec2 uBSize; uniform vec2 uHalf; uniform float uPad; varying float vFade; varying vec3 vWp; varying vec3 vWn;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 bUv = vec2((vWp.x + uBOff.x) / uBSize.x, 1.0 - (vWp.z + uBOff.y) / uBSize.y);
        float dEdge = max(abs(vWp.x) - uHalf.x, abs(vWp.z) - uHalf.y), bw = 1.0 - smoothstep(uPad * 0.62, uPad * 0.92, dEdge);
        vec4 bc = texture2D(uBand, bUv); vec4 cov = texture2D(uCover, bUv);
        diffuseColor.rgb = mix(diffuseColor.rgb, bc.rgb, bw);
        float camD = length(vWp - cameraPosition), mid = 1.0 - smoothstep(1500.0, 14000.0, camD);
        float d2 = texture2D(uDetail, vWp.xz / 9.0).r, d5 = texture2D(uDetail, vWp.xz / 23.0 + 0.37).r, rd = texture2D(uDetail, vWp.xz / 260.0).r, rd2 = texture2D(uDetail, vWp.xz / 41.0).r;
        // the same close-up treatment as the map: clumped canopy where the band's cover image says trees, granite on steep faces
        float tree = cov.r * bw, canopy = smoothstep(0.35, 0.75, d5 * 0.6 + d2 * 0.4);
        diffuseColor.rgb *= mix(1.0 + (d2 - 0.5) * 0.12 * mid, 0.82 + 0.3 * canopy * (0.6 + 0.4 * mid), tree * mid);
        diffuseColor.rgb *= 0.95 + 0.07 * rd + 0.05 * rd2;
        float steep = 1.0 - smoothstep(0.62, 0.86, vWn.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.33, 0.31) * (0.8 + 0.4 * d2), steep * 0.35);
        // open water: from the band's cover image, and outside it from the regional colour (near-black and flat)
        float lumR = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float water = max(smoothstep(0.35, 0.65, cov.g) * bw, (1.0 - bw) * (1.0 - smoothstep(0.004, 0.009, lumR)) * smoothstep(0.985, 0.998, vWn.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.075, 0.11), water);
        // the season, as on the map: flush and curing on open country, snow on the ranges (the Main Range to the west whitens first)
        { float openS = (1.0 - tree) * (1.0 - steep) * (1.0 - water); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 1.1, 0.62), uSeaT.x * 0.6 * openS) * mix(vec3(1.0), vec3(1.2, 1.05, 0.68), uSeaT.y * 0.5 * openS);
          float sH = vWp.y - uSnow.x + (rd + 0.5 * rd2 - 0.75) * uSnow.z + vWn.z * 160.0, sK = smoothstep(0.0, 110.0, sH) * uSnow.y * (1.0 - 0.55 * steep) * (1.0 - water);
          sK = smoothstep(0.25, 0.75, sK + (d2 - 0.5) * 0.2); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.96), sK); }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.14, 0.1), vFade);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, water);'); };
    m.customProgramCacheKey = () => 'region-terrain-v3';
    const mesh = this.region = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.frustumCulled = false; this.scene.add(mesh);
  }
  // trees in the near band, from its cover image: thinner than on the map, and fewer further out
  onBandCover(img) {
    let px; try { const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0); px = cx.getImageData(0, 0, img.width, img.height).data; } catch (e) { return; }
    this.bandTrees = buildBandForest(this, px, img.width, img.height); this.stats = { ...(this.stats || {}), bandTrees: this.bandTrees.count };
    if (this.imgPx) this.recolourTrees();
  }
  onImagery(img) {
    try { const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0); this.imgPx = cx.getImageData(0, 0, cv.width, cv.height).data; this.imgW = cv.width; this.imgH = cv.height; } catch (e) { return; }
    this.ground?.setImagery(this.imgPx, this.imgW, this.imgH);
    if (this.ground?.mat) { this.paddockTrees = buildPaddockTrees(this, this.ground.mat, this.imgW, this.imgH); this.stats = { ...(this.stats || {}), paddockTrees: this.paddockTrees.count }; this.estate?.reapply(); }
    this.siteKey = null; this.recolourTrees(); this.scatterAt = null; this.emit('imagery');
  }
  // linear RGB of the satellite image at a grid position (3x3 average to avoid speckle)
  imgCol(gx, gy, out) { const px = this.imgPx; if (!px) return null; const sx = this.imgW / W, sy = this.imgH / H; let r = 0, g = 0, b = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = clamp((gx * sx + dx) | 0, 0, this.imgW - 1), y = clamp((gy * sy + dy) | 0, 0, this.imgH - 1), o = (y * this.imgW + x) * 4; r += px[o]; g += px[o + 1]; b += px[o + 2]; }
    const L = v => { v /= 9 * 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; out = out || [0, 0, 0]; out[0] = L(r); out[1] = L(g); out[2] = L(b); return out; }
  recolourTrees() { if (this.forest && this.imgPx) tintForest(this.forest, this); if (this.paddockTrees && this.imgPx) tintForest(this.paddockTrees, this); }
  colourTerrain(day, snowQ, scorched) { this.lastTerr = [day, snowQ, scorched]; const sites = this.siteCells, earth = [0.2, 0.112, 0.058]; /* freshly turned clay: a deeper red-brown than the pale scraped lots and the paddock, so a site under construction shows from the air */
    const m = monthOf(day); this.farms?.setMonth(m); this.shrubs?.setMonth(m); const col = this.tGeo.attributes.color.array, ov = this.tGeo.attributes.ovl.array, idx = this.tIdx;
    const green = [0, 0, 0, .05, .2, .35, .45, .55, .65, .6, .35, .1][m];
    const dry = [.85, .85, .7, .5, .3, .18, .12, .12, .18, .3, .55, .75][m];   // summer curing of grass
    const winter = [0, 0, 0, 0, .1, .55, .95, 1, .7, .25, 0, 0][m];
    const snowLine = 1700 - winter * 420 * (snowQ ?? 1) - (snowQ > 1.1 ? 80 : 0);
    const C = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, garden = C(0x687046);
    const forest = C(0x3a5130), forest2 = C(0x4c5f37), shrub = C(0x6f7448), grassG = C(0x8da05a), grassD = C(0xb3a273), crop = C(0xb4a873), built = C(0x9d968a), bare = C(0x8a8478), wet = C(0x5f7a5e), alp = C(0x8c9466), snow = C(0xf4f6f8), shore = C(0xb9ad8e), burnt = C(0x2b2622);
    // gardens reach a couple of cells past each house's centre cell; without this the bright roofs and concrete of the
    // satellite image showed as a pale halo around every street
    if (!this.nearB) { const nb = this.nearB = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (!T.bcount[y * W + x]) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const d = Math.max(Math.abs(dx), Math.abs(dy)), k = yy * W + xx; nb[k] = Math.max(nb[k], 3 - d); } } }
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
      if (T.bcount[i] || l === 50 || this.nearB[i]) { oa = Math.max(oa, T.bcount[i] ? .85 : this.nearB[i] === 2 ? .75 : this.nearB[i] === 1 ? .55 : .5); oc = garden; }
      /* snow is drawn per pixel by the terrain shader now (setSeason), so the snow line moves a little every day */
      if (sites && sites.has(i)) { if (sites.get(i) === 2) { oa = 0.8; oc = earth; } else if (oa < 0.5) { oa = 0.5; oc = garden; } }   /* a site being built reads as cleared earth from far off too */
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
    // red channel: distance from the shore inside the water (7.5 m texels, two-pass chamfer, 0..255 = 0..~190 m), for
    // the colour of the shallows and the lapping line; green stays the shoreline mask the alpha test reads
    { const D = new Float32Array(uw * uh); for (let i = 0; i < uw * uh; i++) D[i] = data[i * 4 + 1] > 128 ? 1e6 : 0;
      for (let y = 0; y < uh; y++) for (let x = 0; x < uw; x++) { const i = y * uw + x; if (x) D[i] = Math.min(D[i], D[i - 1] + 1); if (y) D[i] = Math.min(D[i], D[i - uw] + 1); if (x && y) D[i] = Math.min(D[i], D[i - uw - 1] + 1.41); if (y && x < uw - 1) D[i] = Math.min(D[i], D[i - uw + 1] + 1.41); }
      for (let y = uh - 1; y >= 0; y--) for (let x = uw - 1; x >= 0; x--) { const i = y * uw + x; if (x < uw - 1) D[i] = Math.min(D[i], D[i + 1] + 1); if (y < uh - 1) D[i] = Math.min(D[i], D[i + uw] + 1); if (x < uw - 1 && y < uh - 1) D[i] = Math.min(D[i], D[i + uw + 1] + 1.41); if (x && y < uh - 1) D[i] = Math.min(D[i], D[i + uw - 1] + 1.41); }
      for (let i = 0; i < uw * uh; i++) data[i * 4] = Math.min(255, D[i] * 10); }
    const tex = new THREE.DataTexture(data, uw, uh); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
    // procedural ripple normal map
    const N = 256, nd = new Uint8Array(N * N * 4), rr = makeRng(7).next, waves = Array.from({ length: 14 }, () => [rr() * 6.28, 2 + rr() * 14, rr() * 6.28]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let dx = 0, dy = 0; for (const [a, f, ph] of waves) { const k = f * 6.2832 / N, s = Math.cos((x * Math.cos(a) + y * Math.sin(a)) * k + ph); dx += Math.cos(a) * s; dy += Math.sin(a) * s; }
      const o = (y * N + x) * 4; nd[o] = 128 + dx * 9; nd[o + 1] = 128 + dy * 9; nd[o + 2] = 255; nd[o + 3] = 255; }
    const nt = this.waterNormal = new THREE.DataTexture(nd, N, N); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(w / 6, h / 6);
    // mipmaps + anisotropic filtering: without them the tiny ripples alias into a sparkling, flashing pattern whenever the camera moves
    nt.magFilter = THREE.LinearFilter; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.generateMipmaps = true; nt.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy()); nt.needsUpdate = true;
    const m = this.waterMat = new THREE.MeshPhysicalMaterial({ color: 0x24506a, roughness: 0.08, metalness: 0.0, transmission: 0, transparent: true, alphaMap: tex, alphaTest: 0.35, normalMap: nt, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.1, clearcoat: 0.6, clearcoatRoughness: 0.15 });
    // shallows: clear, sandy-green water over the shore shelf deepening to the lake's blue, and a faint moving line
    // of lapping water right at the edge
    m.onBeforeCompile = sh => { sh.uniforms.uShoreT = { value: tex }; sh.uniforms.uWT = this.uWaterT = { value: 0 };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uShoreT; uniform float uWT;')
        .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
          vec4 shT = texture2D(uShoreT, vAlphaMapUv); float dS = shT.r * 191.0; // metres from the shore (approx.)
          float shallow = 1.0 - smoothstep(4.0, 70.0, dS);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.15, 0.14), shallow * 0.7);
          diffuseColor.a *= mix(1.0, 0.72, shallow * shallow);
          float lap = (1.0 - smoothstep(0.0, 6.0, dS)) * (0.55 + 0.45 * sin(uWT * 1.6 + vAlphaMapUv.x * 900.0 + vAlphaMapUv.y * 700.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.78, 0.76), lap * 0.35);`); };
    m.customProgramCacheKey = () => 'water-shallows';
    const g = new THREE.PlaneGeometry(w * CELL, h * CELL); g.rotateX(-Math.PI / 2);
    const mesh = this.water = new THREE.Mesh(g, m); mesh.position.set(T.gx2wx(x0 + w / 2), wy(T.LAKE + 0.6), T.gy2wz(y0 + h / 2)); mesh.receiveShadow = true; this.scene.add(mesh);
    this.waterBox = { x0, y0, w, h };
  }
  buildRoads() {
    const W_ = { 1: 9, 2: 8, 3: 7, 4: 6, 5: 4, 6: 3.2 }, COL = { 1: 0x45433f, 2: 0x4a4844, 3: 0x4e4c47, 4: 0x5a5752, 5: 0x6c675e, 6: 0x8f7c5c };
    const pos = [], col = [], ind = [], rdA = []; let vi = 0; const c = new THREE.Color();
    for (const r of T.ROADS) { const pts = []; for (let k = 0; k < r.p.length; k += 2) pts.push([r.p[k], r.p[k + 1]]);
      const dense = []; for (let k = 0; k < pts.length - 1; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], L = Math.hypot(x1 - x0, y1 - y0) * CELL, n = Math.max(1, Math.ceil(L / 12)); for (let j = 0; j < n; j++) dense.push([x0 + (x1 - x0) * j / n, y0 + (y1 - y0) * j / n]); }
      dense.push(pts[pts.length - 1]); if (dense.length < 2) continue;
      const hw = W_[r.k] / 2 / CELL; c.set(COL[r.k]); // THREE.Color.set already converts the sRGB hex to linear
      let along = 0;
      for (let k = 0; k < dense.length; k++) { const a = dense[Math.max(0, k - 1)], b = dense[Math.min(dense.length - 1, k + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
        if (k) along += Math.hypot(dense[k][0] - dense[k - 1][0], dense[k][1] - dense[k - 1][1]) * CELL;
        const [x, y] = dense[k]; for (const s of [-1, 1]) { const px = x - dy * hw * s, py = y + dx * hw * s; pos.push(T.gx2wx(px), wy(T.elevAt(px, py)) + 1.2 + (r.k <= 2 ? .4 : 0), T.gy2wz(py)); col.push(c.r, c.g, c.b); rdA.push(s, along, r.k); }
        if (k > 0) { const o = vi + (k - 1) * 2; ind.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
      vi += dense.length * 2; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('rd', new THREE.Float32BufferAttribute(rdA, 3)); g.setIndex(ind); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    // road surface detail: asphalt grain and wear in the wheel tracks, white edge lines on highways, a broken centre
    // line on sealed roads, a darker gutter on town streets, and loose gravel with a grassy crown on fire trails
    m.onBeforeCompile = sh => { sh.uniforms.uDetail = { value: this.detailTex };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rd; varying vec3 vRd; varying vec3 vWpR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRd = rd; vWpR = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDetail; varying vec3 vRd; varying vec3 vWpR;').replace('#include <map_fragment>', `#include <map_fragment>
        float side = vRd.x, al = vRd.y, kind = vRd.z, a = abs(side); vec3 col = diffuseColor.rgb;
        float n1 = texture2D(uDetail, vWpR.xz / 3.1).r, n2 = texture2D(uDetail, vWpR.xz / 0.7).r;
        float fw = fwidth(al) + fwidth(side) * 4.0, fade = 1.0 - smoothstep(0.4, 3.0, fw); // markings fade out where they would alias
        if (kind < 5.5) { col *= 0.86 + 0.2 * n2 + 0.1 * n1; col *= 1.0 + 0.1 * (1.0 - smoothstep(0.1, 0.25, abs(a - 0.5))); // grain, polished wheel tracks
          if (kind < 3.5) col = mix(col, vec3(0.82), fade * (smoothstep(0.84, 0.86, a) - smoothstep(0.9, 0.92, a)));                       // edge lines
          if (kind < 4.5) col = mix(col, vec3(0.8), fade * (1.0 - smoothstep(0.025, 0.045, a)) * step(fract(al / 12.0), 0.25));          // broken centre line
          if (kind > 3.5) col *= 1.0 - 0.25 * smoothstep(0.85, 1.0, a); }                                                              // kerb and gutter
        else { col *= 0.8 + 0.35 * n2; col = mix(col, col * vec3(0.75, 0.85, 0.6), (1.0 - smoothstep(0.0, 0.25, a)) * 0.6); col *= 1.0 - 0.3 * smoothstep(0.7, 1.0, a); }
        diffuseColor.rgb = col;`); };
    m.customProgramCacheKey = () => 'roads-v2';
    this.roads = new THREE.Mesh(g, m); this.roads.receiveShadow = true; this.scene.add(this.roads);
    // route list for traffic: major roads only
    this.routes = T.ROADS.filter(r => r.k <= 3 && r.p.length >= 6).map(r => { const pts = []; for (let k = 0; k < r.p.length; k += 2) pts.push(new THREE.Vector3(T.gx2wx(r.p[k]), wy(T.elevAt(r.p[k], r.p[k + 1])) + 3, T.gy2wz(r.p[k + 1]))); return pts; });
  }
  // Creeks and rivers from the map's drainage lines, as one ribbon mesh: thin trickles in late summer, swollen and
  // white with snow melt in spring (uSeaT.z, set by setSeason). The width is applied in the vertex shader.
  buildCreeks() {
    const pos = [], dir = [], cr = [], ind = []; let vi = 0;
    for (const r of T.RIVERS) { const p = r.p, big = r.c === 'river' ? 1 : 0, hw = big ? 5 : 1.6; let run = [];
      const flush = () => { if (run.length > 1) { let along = 0; for (let k = 0; k < run.length; k++) { const a = run[Math.max(0, k - 1)], b = run[Math.min(run.length - 1, k + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
            if (k) along += Math.hypot(run[k][0] - run[k - 1][0], run[k][1] - run[k - 1][1]) * CELL; const [x, y] = run[k], h = wy(T.elevAt(x, y)) + 0.5, end = k === 0 || k === run.length - 1 ? 0 : 1;
            for (const sd of [-1, 1]) { pos.push(T.gx2wx(x), h, T.gy2wz(y)); dir.push(-dy * sd * hw * end, 0, dx * sd * hw * end); cr.push(sd, along, big); }
            if (k > 0) { const o = vi + (k - 1) * 2; ind.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } } vi += run.length * 2; } run = []; };
      for (let k = 0; k + 3 < p.length; k += 2) { const x0 = p[k], y0 = p[k + 1], x1 = p[k + 2], y1 = p[k + 3], L = Math.hypot(x1 - x0, y1 - y0) * CELL, n = Math.max(1, Math.ceil(L / 18));
        for (let j = 0; j < n; j++) { const x = x0 + (x1 - x0) * j / n, y = y0 + (y1 - y0) * j / n; if (x < 1 || y < 1 || x > W - 2 || y > H - 2 || T.water[T.idx(x, y)] || T.dlake[T.idx(x, y)] < 20) { flush(); continue; } run.push([x, y]); } }
      flush(); }
    if (!ind.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('cdir', new THREE.Float32BufferAttribute(dir, 3)); g.setAttribute('cr', new THREE.Float32BufferAttribute(cr, 3)); g.setIndex(ind);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((v, i) => i % 3 === 1 ? 1 : 0), 3));
    const m = new THREE.MeshStandardMaterial({ color: 0x1f4a52, roughness: 0.18, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, this.uSea);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 cdir; attribute vec3 cr; uniform vec4 uSeaT; varying vec3 vCr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCr = cr; transformed += cdir * (0.4 + 1.5 * uSeaT.z);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uSeaT; varying vec3 vCr;').replace('#include <map_fragment>', `#include <map_fragment>
        float a = abs(vCr.x), flow = uSeaT.z, fw = fwidth(vCr.y) + 0.001;
        // white water: streaks running downstream, more of them the fuller the creek; faded out where they would alias
        float st = sin(vCr.y * 0.9 - uSeaT.w * (1.5 + 2.5 * flow) + sin(vCr.x * 4.0 + vCr.y * 0.13) * 2.0) * 0.5 + 0.5;
        float white = smoothstep(0.72, 0.95, st) * smoothstep(0.25, 0.9, flow) * (1.0 - smoothstep(0.5, 2.5, fw)) * (1.0 - a * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.8, 1.25, flow), vec3(0.72, 0.8, 0.82), white * 0.7);
        diffuseColor.a = (1.0 - smoothstep(0.55, 1.0, a)) * mix(0.55, 0.9, clamp(flow, 0.0, 1.0));`); };
    m.customProgramCacheKey = () => 'creeks-v1';
    this.creeks = new THREE.Mesh(g, m); this.creeks.renderOrder = 1; this.creeks.frustumCulled = false; this.scene.add(this.creeks); this.stats = { ...(this.stats || {}), creekTris: ind.length / 3 };
  }
  // the real town from OSM footprints, in detail (town.js); exList is kept for anything that lists them
  buildExisting() { this.wy = wy; const t0 = performance.now(); this.exList = T.BUILDINGS.filter(b => b[2] * b[3] >= 25); this.town = buildTown(this);
    this.stats = { ...(this.stats || {}), buildings: this.town.count, parkedCars: this.town.nCars, streetLights: this.town.nLights, townMs: Math.round(performance.now() - t0) }; }
  buildTrees() { this.wy = wy; const t0 = performance.now(); this.forest = buildForest(this, this.town?.garden || []); const t1 = performance.now(); this.rocks = buildRocks(this); this.stats = { ...(this.stats || {}), trees: this.forest.count, treeMs: Math.round(t1 - t0), rocks: this.rocks.count, rockMs: Math.round(performance.now() - t1) }; }
  // ----- close-up detail: grass tussocks, shrubs and rocks near the camera; boats and cars -----
  buildLife() {
    const cap = { low: [2500, 900, 400], mid: [7000, 2200, 900], high: [12000, 3500, 1500] }[this.q] || [7000, 2200, 900];
    const tus = (() => { const pos = [], rr = makeRng(3).next; for (let k = 0; k < 9; k++) { const a = rr() * 6.283, l = 0.75 + rr() * 0.5, lean = 0.25 + rr() * 0.35, bw = 0.06, ox = Math.cos(a) * 0.12, oz = Math.sin(a) * 0.12, tx = ox + Math.cos(a) * lean, tz = oz + Math.sin(a) * lean, px = -Math.sin(a) * bw, pz = Math.cos(a) * bw;
      pos.push(ox - px, 0, oz - pz, ox + px, 0, oz + pz, tx, l, tz); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; })(); // a tussock: a clump of leaning blades
    const shr = new THREE.IcosahedronGeometry(0.6, 0); shr.scale(1, 0.7, 1); shr.translate(0, 0.35, 0);
    const rock = new THREE.DodecahedronGeometry(0.6, 0); rock.scale(1.2, 0.55, 0.9); rock.translate(0, 0.1, 0);
    const mk = (g, n, o) => { const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, ...o }), n); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = this.q === 'high'; this.scene.add(m); return m; };
    this.scat = [mk(tus, cap[0], { side: THREE.DoubleSide }), mk(shr, cap[1], {}), mk(rock, cap[2], { color: 0xffffff })];
    // real 3D grass (grass.js) replaces the old tussock cards where the quality setting allows it
    this.grass = new Grass(this); if (!this.grass.off) this.scat[0].visible = false;
    // native ground cover everywhere in the open country: tussocks, heath, tea-tree, wildflowers, stones (shrubs.js)
    this.shrubs = new Shrubs(this); this.stats = { ...(this.stats || {}), shrubs: this.shrubs.count };
    // boats on deep water
    const deep = []; for (let y = 4; y < H - 4; y += 2) for (let x = 4; x < W - 4; x += 2) { let ok = 1; for (let d = -4; d <= 4 && ok; d += 2) for (let e = -4; e <= 4 && ok; e += 2) if (!T.water[T.idx(x + d, y + e)]) ok = 0; if (ok) deep.push([x, y]); }
    this.deepOk = (gx, gy) => { for (let d = -3; d <= 3; d += 3) for (let e = -3; e <= 3; e += 3) if (!T.water[T.idx(gx + d, gy + e)]) return false; return true; };
    const hull = new THREE.BoxGeometry(2.4, 1, 7); hull.translate(0, 0.3, 0); const cab = new THREE.BoxGeometry(1.8, 1.2, 2.2); cab.translate(0, 1.2, -0.6);
    const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const bg = mergeGeometries([paint(hull, 0xf4f4f0), paint(cab, 0x2b3a46)]);
    const r = makeRng(77).next, nb = Math.min(9, deep.length);
    this.boats = Array.from({ length: nb }, () => { const [x, y] = deep[(r() * deep.length) | 0]; return { x, y, h: r() * 6.28, v: 0.08 + r() * 0.12, turn: 0 }; });
    // Meshy AI models when embedded: aluminium tinnies and sailing dinghies; otherwise the simple hull above.
    // Both models face -z here, the way the boat heading below expects.
    const kinds = hasMeshy('boat') && hasMeshy('sailboat') ? [['boat', 0], ['sailboat', 1]] : null;
    this.boats.forEach((b, i) => { b.kind = kinds && i % 3 === 2 ? 1 : 0; if (b.kind) b.v *= 0.55; });
    this.boatMeshes = (kinds || [[null, 0]]).map(([name, k]) => { const n = Math.max(1, this.boats.filter(b => b.kind === k).length), m = name
      ? new THREE.InstancedMesh(meshyGeometry(name, 0), new THREE.MeshStandardMaterial({ map: meshyTexture(name), roughness: 0.45, metalness: name === 'boat' ? 0.5 : 0.05 }), n)
      : new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), n); m.castShadow = true; m.frustumCulled = false; m.count = 0; this.scene.add(m); return m; });
    this.boats.forEach(b => { b.slot = this.boatMeshes[b.kind].count++; });
    const wake = new THREE.PlaneGeometry(3, 26); wake.rotateX(-Math.PI / 2); wake.translate(0, 0, 15);
    this.wakeMesh = new THREE.InstancedMesh(wake, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }), nb); this.scene.add(this.wakeMesh);
    // traffic on the real road network (traffic.js)
    this.traffic = buildTraffic(this);
    // kangaroos, cattle and sheep in the paddocks (animals.js)
    this.animals = buildAnimals(this); if (this.animals) this.stats = { ...(this.stats || {}), animals: this.animals.count, herds: this.animals.herds };
    // the farms: crop paddocks, fences, homestead yards, stock, windmills and working tractors (farms.js)
    { const t0 = performance.now(); this.farms = buildFarms(this); this.stats = { ...(this.stats || {}), farm: { ...this.farms.stats, ms: Math.round(performance.now() - t0) } }; }
    this.lifeT = 0;
  }
  lifeFrame(dt) {
    if (!this.scat) return; const cam = this.camera.position, tgt = this.controls.target, dist = cam.distanceTo(tgt);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    // ground scatter, anchored to world positions so it doesn't swim as you pan
    const showS = dist < 2600; this.scat.forEach((m, k) => m.visible = showS && !(k === 0 && this.grass && !this.grass.off));
    this.grass?.update(cam, tgt, this.t || 0); this.shrubs?.update(cam, tgt, this.t || 0, this.weather === 'rain' || this.weather === 'hail' ? 2.2 : this.fireActive ? 1.8 : 1);
    if (showS && this.imgPx !== undefined) { const gx0 = T.wx2gx(tgt.x), gy0 = T.wz2gy(tgt.z);
      if (!this.scatterAt || Math.hypot(gx0 - this.scatterAt[0], gy0 - this.scatterAt[1]) > 4) { this.scatterAt = [gx0, gy0]; const R = Math.min(18, 6 + dist / 90), sp = 0.24, o = [0, 0, 0], col = new THREE.Color(); const n = [0, 0, 0], caps = this.scat.map(m => m.instanceMatrix.count);
        for (let y = Math.floor(gy0 - R); y <= gy0 + R; y += sp) for (let x = Math.floor(gx0 - R); x <= gx0 + R; x += sp) {
          const h = (Math.imul(Math.round(x / sp) | 0, 73856093) ^ Math.imul(Math.round(y / sp) | 0, 19349663)) >>> 0, u1 = (h % 1000) / 1000, u2 = ((h >>> 10) % 1000) / 1000, u3 = ((h >>> 20) % 1000) / 1000;
          const px = x + (u2 - .5) * sp, py = y + (u3 - .5) * sp; if (Math.hypot(px - gx0, py - gy0) > R || !T.inb(px, py)) continue; const i = T.idx(px, py);
          if (T.water[i] || T.bcount[i] || T.droad[i] < 8 || (T.dlake[i] < 90 && T.elev[i] < T.LAKE + 5)) continue; const l = T.lc[i], sl = T.slope[i];
          const kind = (l === 30 || l === 40 || l === 90 || l === 20 || l === 100 || (l === 10 && u1 < .5)) ? 0 : -1; // tussock grass only: shrubs and rocks are now full 3D scatter (trees.js, rocks.js)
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
        q.setFromAxisAngle(up, b.h + Math.PI); pv.set(T.gx2wx(b.x), lv + Math.sin(this.t * 1.7 + i) * 0.08, T.gy2wz(b.y)); sv.set(1, 1, 1); M.compose(pv, q, sv); this.boatMeshes[b.kind].setMatrixAt(b.slot, M); pv.y = lv + 0.05; M.compose(pv, q, sv); this.wakeMesh.setMatrixAt(i, M); });
      this.boatMeshes.forEach(m => { m.instanceMatrix.needsUpdate = true; m.visible = dist < 9000; }); this.wakeMesh.instanceMatrix.needsUpdate = true; this.wakeMesh.visible = dist < 9000; }
    this.traffic?.update(dt, this.camera.position, this.controls.target, this.night || 0, this.timeScale || 1);
    this.animals?.update(dt, this.camera.position, this.controls.target, this.timeScale || 1);
    this.farms?.update(dt, this.camera.position, this.controls.target, this.t || 0, this.timeScale || 1, this.weather === 'rain' || this.weather === 'hail' ? 2 : 1);
  }
  hideTreesNear(gx, gy, rCells) { this.forest?.clearAround(T.gx2wx(gx), T.gy2wz(gy), rCells * CELL + 6); this.paddockTrees?.clearAround(T.gx2wx(gx), T.gy2wz(gy), rCells * CELL + 6); this.rocks?.clearAround(T.gx2wx(gx), T.gy2wz(gy), rCells * CELL + 4); }
  buildLabels() {
    const L = this.labelLayer = document.createElement('div'); L.className = 'labels'; this.el.appendChild(L);
    const add = (text, gx, gy, cls, yOff = 60) => { const d = document.createElement('div'); d.className = 'lbl ' + cls; d.textContent = text; L.appendChild(d); const p = worldPos(gx, gy); p.y += yOff; this.labels.push({ d, p, cls }); return d; };
    for (const p of T.PLACES) add(p.n, p.x, p.y, p.c === 'town' ? 'town' : p.c === 'village' ? 'village' : 'hamlet', 80);
    add('Lake Jindabyne', 268, 240, 'water', 10);
    add('Town centre', CENTRE.x + 0.6, CENTRE.y - 0.2, 'hamlet centre', 30); add('Snowy River Avenue', 267.6, 401.8, 'road', 12); add('Mountainside', 214, 420, 'hamlet', 30);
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
    this.particles = new THREE.Points(pg, new THREE.PointsMaterial({ size: 3, transparent: true, opacity: .75, color: 0xffffff, depthWrite: false, sizeAttenuation: false /* sizes in pixels: rain and snow stay visible from any height */ })); this.particles.visible = false; this.particles.frustumCulled = false; this.scene.add(this.particles);
    this.wxOverlay = new WxOverlay(this.scene); /* rain, hail and snow across the picture (wxoverlay.js) */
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
  // Building sites on the ground: where a player's property is under construction the land is cleared to bare earth
  // and gravel (ground texture and the far colour); a finished one gets lawn and garden. Repainted only when the
  // list changes.
  markSites(S) {
    if (!this.ground?.mat) return; const list = [], cells = new Map();
    for (const p of S.props) { if (p.owner !== 'player' && !p.projId) continue; const b = p.status === 'construction' ? 1 : 0; list.push([p.gx, p.gy, b, p.id]);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = Math.floor(p.gx) + dx, y = Math.floor(p.gy) + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const d = Math.hypot(x + 0.5 - p.gx, y + 0.5 - p.gy); if (d > 1.1) continue; const i = y * W + x; cells.set(i, Math.max(cells.get(i) || 0, b ? 2 : 1)); } }
    const key = list.map(l => l[3] + ':' + l[2]).join(','); if (key === (this.siteKey ?? '')) return; this.siteKey = key; this.siteCells = cells;
    this.ground.paintSites(list); if (this.lastTerr) this.colourTerrain(...this.lastTerr);
  }
  syncProps(S, night) {
    const seen = new Set(); this.estate?.sync(S); this.markSites(S);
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
  // Title screen: one still view from a bushy slope above Lake Jindabyne, as much native plant life in frame as the
  // map has (gums, tea-tree and heath thickets, tussock, wildflowers and granite in the foreground, forest
  // running down to the water), in warm late-afternoon light. The camera does not move; only the scene does:
  // the trees and grass sway, the water ripples, boats cross and a few birds wheel over the lake.
  // Leaving it puts the camera, light and mist back exactly as they were.
  setMenuFly(on, keepCam) {
    if (this.labelLayer) this.labelLayer.style.visibility = on ? 'hidden' : '';
    this.construction?.setVisible(!!on); if (this.birds) this.birds.m.visible = !!on;
    if (on && !this.menuFly) { this.menuSave = { p: this.camera.position.clone(), t: this.controls.target.clone(), tod: this.tod, todAuto: this.todAuto, mist: this.mist || 0, weather: this.weather };
      this.menuFly = { t: 0 }; this.anim = null; this.pathAnim = null; this.controls.enabled = false; if (this.weather && this.weather !== 'clear') this.setWeather('clear'); }
    if (!on && this.menuFly) { const m = this.menuSave; this.menuFly = null; this.controls.enabled = true; if (!keepCam) { this.camera.position.copy(m.p); this.controls.target.copy(m.t); } this.tod = m.tod; this.todAuto = m.todAuto; this.mist = m.mist; if (m.weather) this.setWeather(m.weather); this.controls.update(); }
  }
  // [camera gx, gy, metres above the ground, look-at gx, gy, metres above the ground there, time of day]
  menuPose() { return this.menuPoseOverride || MENU_POSE; }
  // two loose flocks of birds (cockatoos and ravens, as dark and pale silhouettes) wheeling slowly over the lake in
  // front of the camera; each bird is a shallow V whose wings beat by flexing the instance's vertical scale
  menuBirds(t, still) {
    if (!this.birds) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.35, -0.95, 0.25, -0.2, 0, 0, -0.25, 0, 0, 0.35, 0, 0, -0.25, 0.95, 0.25, -0.2, 0, 0.02, 0.4, 0, 0.02, -0.55, 0.05, 0.02, 0], 3)); g.computeVertexNormals();
      const n = 26, m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0x1d1f22, side: THREE.DoubleSide }), n); m.frustumCulled = false; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      const r = makeRng(99).next; this.birds = { m, b: Array.from({ length: n }, (_, i) => ({ f: i < 14 ? 0 : 1, ox: (r() - 0.5) * 40, oy: (r() - 0.5) * 10, oz: (r() - 0.5) * 40, ph: r() * 6.28, sp: 6 + r() * 2, s: 0.8 + r() * 0.4 })) };
      this.birds.b.forEach((b, i) => m.setColorAt(i, new THREE.Color(b.f ? 0xe8e6e0 : 0x1d1f22))); this.scene.add(m); }
    const B = this.birds, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
    B.m.visible = !!this.menuFly; const cam = this.camera.position, fw = this.controls.target.clone().sub(cam).setY(0).normalize();
    B.b.forEach((b, i) => { // each flock circles a point some way out over the water, a lap every couple of minutes
      const R = b.f ? 260 : 380, w = (b.f ? 0.05 : -0.04), a = t * w + (b.f ? 0 : 2.4), cx = cam.x + fw.x * (b.f ? 900 : 1500), cz = cam.z + fw.z * (b.f ? 900 : 1500);
      const x = cx + Math.cos(a) * R + b.ox + Math.sin(t * 0.3 + b.ph) * 3, z = cz + Math.sin(a) * R + b.oz + Math.cos(t * 0.27 + b.ph) * 3, y = cam.y + (b.f ? 10 : 45) + b.oy + Math.sin(t * 0.5 + b.ph) * 1.5;
      const flap = still ? 0.6 : Math.sin(t * b.sp + b.ph), hd = Math.atan2(-Math.sin(a) * Math.sign(w), Math.cos(a) * Math.sign(w));
      E.set(0, hd + Math.sin(t * 0.2 + b.ph) * 0.2, 0); Q.setFromEuler(E); V.set(x, y, z); S.set(b.s * 0.9, b.s * flap * 1.6, b.s * 0.9); M.compose(V, Q, S); B.m.setMatrixAt(i, M); });
    B.m.instanceMatrix.needsUpdate = true; B.m.instanceColor.needsUpdate = true;
  }
  menuFlyFrame(dt) {
    const a = this.menuFly, still = this.reduced; a.t += still ? 0 : dt; const K = this.menuPose();
    const gAt = (gx, gy) => wy(Math.max(T.LAKE, T.elevAt(gx, gy)));
    const p = new THREE.Vector3(T.gx2wx(K[0]), gAt(K[0], K[1]) + K[2], T.gy2wz(K[1])), l = new THREE.Vector3(T.gx2wx(K[3]), gAt(K[3], K[4]) + K[5], T.gy2wz(K[4]));
    this.camera.position.copy(p); this.controls.target.copy(l); this.camera.up.set(0, 1, 0); this.camera.lookAt(l);
    // the title and menu cover the left of the screen, so frame the view a little right of centre
    if (this.camera.aspect > 1.2) this.camera.rotateY(Math.atan(0.34 * Math.tan(this.camera.fov * Math.PI / 360) * this.camera.aspect));
    this.menuBirds(a.t, still);
    this.tod = K[6]; this.mist = 0.08;
  }
  /* OzBot perf: if the last two seconds ran slower than about 40 frames a second, twice in a row, step the resolution down (to 1 at the least). */
  adapt(dt) {
    const P = this._perf ||= { t: 0, n: 0, slow: 0 }; if (document.hidden || !(dt > 0)) return;
    P.t += dt; P.n++; if (P.t < 2) return;
    const avg = P.t / P.n, pr = this.renderer.getPixelRatio(); P.t = 0; P.n = 0; P.slow = avg > 0.025 ? P.slow + 1 : 0;
    if (P.slow >= 2 && pr > 1) { this.renderer.setPixelRatio(Math.max(1, pr - 0.25)); this.resize(); P.slow = 0; }
  }
  frame(dt, S) {
    this.t += dt; const c = this.controls;
    if (this.anim) { const a = this.anim; a.t += dt; const k = clamp(a.t / a.dur, 0, 1), e = k * k * (3 - 2 * k); this.camera.position.lerpVectors(a.p0, a.p1, e); c.target.lerpVectors(a.q0, a.q1, e); if (k >= 1) this.anim = null; }
    if (this.pathAnim) { const a = this.pathAnim; a.t += dt; const k = clamp(a.t / a.dur, 0, 1); const curve = a.curve || (a.curve = new THREE.CatmullRomCurve3(a.pts)); const e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const p = curve.getPointAt(e), ahead = curve.getPointAt(Math.min(1, e + 0.02)); if (this.heliFollow) { this.heli.position.copy(p); this.heli.lookAt(ahead); this.heli.rotateY(Math.PI); this.heli.visible = true;
        const back = p.clone().sub(ahead).setY(0).normalize().multiplyScalar(this.cockpit ? -2 : 140); this.camera.position.copy(p).add(back).add(new THREE.Vector3(0, this.cockpit ? 1 : 45, 0)); c.target.copy(this.cockpit ? ahead.clone().add(new THREE.Vector3(0, -30, 0)) : ahead); }
      else { this.camera.position.copy(p); c.target.copy(ahead.clone().lerp(curve.getPointAt(Math.min(1, e + .12)), .5)); c.target.y -= 400; }
      if (k >= 1) { this.pathAnim = null; this.heliFollow = false; this.heli.visible = this.heliIdle || false; a.done && a.done(); } }
    if (this.menuFly) this.menuFlyFrame(dt); else { this.camera.up.set(0, 1, 0); if (!this.pathAnim) c.update(); }
    this.lifeFrame(dt);
    /* the camera controls shared by every OzBot map (oz-nav.js): WASD, arrows, + and -, the buttons, trackpad scrolling */
    if (this.nav && !this.menuFly && !this.pathAnim && this.nav.update(dt)) this.anim = null;
    this.adapt(dt);
    // keep target on the ground
    const tg = c.target, gx = T.wx2gx(tg.x), gy = T.wz2gy(tg.z); if (gx > 0 && gy > 0 && gx < W && gy < H) tg.y += (wy(T.elevAt(gx, gy)) - tg.y) * 0.1;
    tg.x = clamp(tg.x, -W * CELL / 2, W * CELL / 2); tg.z = clamp(tg.z, -H * CELL / 2, H * CELL / 2);
    if (this.camera.position.y < wy(T.elevAt(T.wx2gx(this.camera.position.x), T.wz2gy(this.camera.position.z))) + 14) this.camera.position.y = wy(T.elevAt(T.wx2gx(this.camera.position.x), T.wz2gy(this.camera.position.z))) + 14;
    // time of day: auto cycles gently between morning and evening
    if (this.todAuto && !this.reduced && !this.menuFly) this.tod = 0.1 + 0.84 * (0.5 - 0.5 * Math.cos(this.t / 300 * 6.2832)); // dawn to dusk and back
    const f = this.tod, elevA = Math.sin(f * Math.PI) * 62 - 2, az = 70 + f * 220; // degrees
    const night = clamp((4 - elevA) / 10, 0, 1); this.night = night;
    this.sun.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevA), THREE.MathUtils.degToRad(az));
    const smokeK = this.fireActive ? 1 : 0;
    this.sky.material.uniforms.sunPosition.value.copy(this.sun); this.sky.material.uniforms.turbidity.value = 4 + smokeK * 14 + this.wetK * 9 + this.cloudK * 4 + this.hazeK * 11;
    const d = this.dir; d.position.copy(c.target).addScaledVector(this.sun, 15000); d.target.position.copy(c.target); d.intensity = (2.6 * clamp(elevA / 18, 0, 1) + 0.05) * (1 - 0.45 * smokeK) * (1 - 0.6 * this.wetK) * (1 - 0.3 * this.cloudK) * (1 - 0.3 * this.hazeK);
    d.color.setHSL(0.09, 0.6, clamp(0.55 + elevA / 120, 0.5, 0.95)); if (smokeK) d.color.setHex(0xffb070); else if (this.hazeK) d.color.lerp(this.hazeSun || (this.hazeSun = new THREE.Color(0xffa860)), this.hazeK * 0.7);
    const dist = this.camera.position.distanceTo(c.target), sh = clamp(dist * 0.9, 900, 9000); const scam = d.shadow.camera; if (Math.abs(scam.right - sh) > 50) { scam.left = -sh; scam.right = sh; scam.top = sh; scam.bottom = -sh; scam.updateProjectionMatrix(); }
    this.hemi.intensity = 0.14 + 0.86 * (1 - night); this.renderer.toneMappingExposure = 0.5 - night * 0.24;
    /* lightning in a thunderstorm: a double flash now and then (not with reduced motion) */
    if (this.stormK && !this.reduced) { if (this.flash > 0) this.flash -= dt * 3.2; else if (Math.random() < dt * 0.22) { this.flash = 1; this.emit('thunder'); } const fl = this.flash > 0.72 || (this.flash > 0.3 && this.flash < 0.45) ? 1 : 0; this.hemi.intensity += fl * 2.6; this.renderer.toneMappingExposure += fl * 0.12; } else this.flash = 0;
    // distance haze: blue-grey by day, warm near sunrise and sunset, deep blue at night; it also tints the lowest sky
    const low = clamp(1 - Math.abs(elevA - 4) / 16, 0, 1), fogC = this.fogC || (this.fogC = new THREE.Color()), warm = this.warmC || (this.warmC = new THREE.Color());
    fogC.setHSL(0.585, 0.36, 0.63 - night * 0.5); warm.setHSL(0.075, 0.52, 0.62 - night * 0.36); fogC.lerp(warm, low * 0.8 * (1 - night * 0.6));
    const mist = Math.max(this.mist || 0, this.mistWx || 0); if (mist && !smokeK) { const mc = (this.mistC || (this.mistC = new THREE.Color())).setHex(0xc9d2d6).lerp(warm, low * 0.7); fogC.lerp(mc, mist * 0.5 * (1 - night)); }
    if (smokeK) fogC.setHex(0x8d7a68); if (this.wetK) fogC.lerp(this.rainC || (this.rainC = new THREE.Color(0x8e98a0)), 0.6 * this.wetK * (1 - night * 0.7)); if (this.hazeK && !smokeK) fogC.lerp(this.hazeC || (this.hazeC = new THREE.Color(0xb59a78)), 0.65 * this.hazeK * (1 - night * 0.7));
    this.scene.fog.color.copy(fogC); this.sky.material.uniforms.uHaze.value.copy(fogC).convertLinearToSRGB(); // the sky's uniform is read through a colour-space step the fog skips; this cancels it (measured)
    const camH = Math.max(0, this.camera.position.y - wy(T.LAKE)), wxF = 1 - 0.5 * this.wetK - 0.5 * this.hazeK, fNear = smokeK ? 3000 : ((9000 - mist * 6000) + camH * 0.6) * wxF, fFar = smokeK ? 26000 : ((85000 - mist * 45000) + camH * 1.5) * wxF;
    this.scene.fog.near = fNear; this.scene.fog.far = Math.min(fFar, 200000);
    if (!this.envT || this.t - this.envT > 6) { this.envT = this.t; if (this.envRT) this.envRT.dispose(); const sc = new THREE.Scene(); const s2 = new Sky(); s2.scale.setScalar(1000); Object.entries(this.sky.material.uniforms).forEach(([k, v]) => { if (s2.material.uniforms[k]) s2.material.uniforms[k].value = v.value?.clone ? v.value.clone() : v.value; }); sc.add(s2); this.envRT = this.pmrem.fromScene(sc); this.scene.environment = this.envRT.texture; }
    archNight.value = night; setNight(night); this.town?.update(this.camera.position, night, { low: 1000, high: 2300 }[this.q] || 1700); this.mainStreet?.update(this.camera.position, night);
    if (this.uWaterT) this.uWaterT.value = this.t; this.uSea.uSeaT.value.w = this.t; this.waterNormal.offset.x = this.t * 0.01; this.waterNormal.offset.y = this.t * 0.006;
    if (this.heli.visible) this.rotor.rotation.y += dt * 40;
    this.construction?.update(dt, night);
    this.weatherFrame(dt); this.fireFrame(dt);
    this.syncNear();
    const windK = this.wetK > 0.5 || this.weather === 'wind' || this.weather === 'firedanger' ? 2.2 : this.fireActive ? 1.8 : 1; this.forest?.update(this.camera.position, this.t, windK); this.bandTrees?.update(this.camera.position, this.t, windK); this.paddockTrees?.update(this.camera.position, this.t, windK); this.rocks?.update(this.camera.position, this.t, 0);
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
  lazyTextures() { loadArchTextures(this.renderer); }
  // kind: clear, cloud, mist, rain, storm, flood, hail, snow, smoke, firedanger, wind (render/seasons.js); null = clear
  setWeather(kind) { const k = kind || 'clear'; this.weather = k; const P = { snow: [3.5, 0xffffff], hail: [4, 0xeef4ff], rain: [2, 0xb4c4d8], storm: [2.6, 0xaab9d0], flood: [3, 0xaab9d0] }[k];
    this.particles.visible = !!P; if (P) { this.particles.material.size = P[0]; this.particles.material.color.set(P[1]); } this.wxOverlay?.set(k);
    this.wetK = { rain: 0.6, storm: 1, flood: 1, hail: 0.9 }[k] || 0; this.cloudK = { cloud: 0.5, mist: 0.25, snow: 0.6, wind: 0.2 }[k] || 0; this.hazeK = { smoke: 0.85, firedanger: 0.4 }[k] || 0; this.stormK = k === 'storm' || k === 'flood' || k === 'hail' ? 1 : 0; this.mistWx = k === 'mist' ? 1 : k === 'snow' ? 0.7 : 0; }
  // the season on the land, from seasons.js seasonAt(day): snow line, flush, curing, autumn colour in the town's trees, creek flow
  setSeason(s) { if (!s) return; this.uSea.uSnow.value.set(wy(s.snowLine), s.snowK, 130, 0); const t = this.uSea.uSeaT.value; t.x = s.flush; t.y = s.dry; t.z = s.melt; SEASON_U.value.set(s.autumn, s.bare, s.blossom, 0); }
  weatherFrame(dt) {
    if (this.wxOverlay) { const cam = this.camera, e = cam.matrixWorld.elements; this.wxOverlay.frame(dt, cam, cam.aspect, clamp(e[9], 0, 1), this.night || 0, this.reduced, this.renderer.domElement.height); } /* e[9]: how far the view looks down */
    if (!this.particles.visible) return; const a = this.particles.geometry.attributes.position.array, c = this.camera.position, tg = this.controls.target, R = Math.max(300, c.distanceTo(tg) * 0.8);
    const vy = this.weather === 'snow' ? 40 : this.weather === 'hail' ? 400 : this.stormK ? 360 : 300;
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

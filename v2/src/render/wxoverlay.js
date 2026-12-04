// Rain, hail and snow on the lens: one full-screen triangle drawn after the scene, with the falling weather made in
// its fragment shader. Three depths for each kind: big, fast, sparse streaks or flakes close to the camera, a
// middle layer, and a fine dense one far off, plus a light veil when the weather is heavy. The world-space
// particles (world.js) stay underneath for depth. One draw call, no textures, no work on the CPU, and nothing at
// all is drawn in clear weather. Display only.
import * as THREE from 'three';

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform float uT, uK, uKind, uAsp, uSlant, uLen, uAz, uVeil, uRes; uniform vec3 uCol;
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// streaks, sized in pixels of a 900-pixel-high picture: columns colW wide, each with drops wid wide and len long
// running down it at its own speed (speed in picture heights a second). The bright head leads, the tail fades.
float rain(float colW, float wid, float len, float speed, float dens, float seed) {
  float s = uRes / 900.0; colW *= s; wid = max(wid * s, 0.8); len *= s;
  vec2 p = vec2((vUv.x * uAsp + vUv.y * uSlant) * uRes + uAz * uRes * 0.5 + seed * 131.0, vUv.y * uRes);
  float c = floor(p.x / colW), fx = (fract(p.x / colW) - 0.5) * colW, a = h1(c + seed * 17.0), b = h1(c * 1.7 + 3.1 + seed);
  float cell = len * 3.0, y = p.y / cell + uT * speed * uRes / cell * (0.75 + 0.5 * a) + b * 7.0, r = floor(y), tl = fract(y) * 3.0;
  float on = step(h2(vec2(c, r + seed)), dens);
  float x = abs(fx - (h2(vec2(c + 5.0, r)) - 0.5) * max(colW - 2.0 * wid, 0.0));
  float body = smoothstep(0.0, 0.1, tl) * (1.0 - smoothstep(0.3, 1.0, tl));
  return on * body * (1.0 - smoothstep(wid * 0.45, wid, x));
}
// flakes: one soft disc in some cells of a drifting grid
float snow(vec2 uv, float cols, float speed, float rad, float dens, float seed) {
  vec2 p = vec2(uv.x * uAsp + uAz * (8.0 / cols), uv.y) * cols; p.y += uT * speed + seed * 3.7;
  p.x += sin(uT * 0.7 + p.y * 0.45 + seed) * 0.35 + uT * uSlant * speed * 0.6 + seed * 1.3;
  vec2 c = floor(p), f = fract(p) - 0.5; float h = h2(c + seed);
  vec2 o = (vec2(h2(c + seed + 1.3), h2(c + seed + 2.7)) - 0.5) * 0.6; float r = rad * (0.55 + 0.75 * h2(c + 9.1));
  return step(h, dens) * (1.0 - smoothstep(r * 0.35, r, length(f - o)));
}
void main() {
  float a = 0.0;
  if (uKind < 0.5) {            // rain
    a += rain(26.0, 1.5, 150.0 * uLen, 2.2, 0.5 * uK, 1.0) * 0.6;
    a += rain(13.0, 1.15, 84.0 * uLen, 1.7, 0.56 * uK, 2.0) * 0.46;
    a += rain(7.0, 0.95, 38.0 * uLen, 1.3, 0.6 * uK, 3.0) * 0.32;
  } else if (uKind < 1.5) {     // snow
    a += snow(vUv, 9.0, 0.55, 0.2, 0.3 * uK, 1.0) * 0.62;
    a += snow(vUv, 22.0, 0.75, 0.2, 0.46 * uK, 2.0) * 0.52;
    a += snow(vUv, 52.0, 1.0, 0.22, 0.58 * uK, 3.0) * 0.42;
  } else {                      // hail: short, bright, steep
    a += rain(30.0, 2.2, 18.0, 2.6, 0.42 * uK, 1.0) * 0.85;
    a += rain(14.0, 1.5, 11.0, 2.1, 0.5 * uK, 2.0) * 0.6;
  }
  a = min(a, 0.85) * smoothstep(0.0, 0.25, uK);
  // heavy weather: a light veil, thicker towards the top of the picture where the view is deepest
  float veil = uVeil * uK * (0.35 + 0.65 * vUv.y);
  gl_FragColor = vec4(uCol, clamp(a + veil * (1.0 - a), 0.0, 0.9));
}`;

export class WxOverlay {
  constructor(scene) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.u = { uT: { value: 0 }, uK: { value: 0 }, uKind: { value: 0 }, uAsp: { value: 1.6 }, uSlant: { value: 0.12 }, uLen: { value: 1 }, uAz: { value: 0 }, uVeil: { value: 0 }, uRes: { value: 900 }, uCol: { value: new THREE.Color(0.8, 0.86, 0.92) } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FRAG });
    const mesh = this.mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 9999; mesh.visible = false; mesh.matrixAutoUpdate = false; scene.add(mesh);
    this.k = 0; this.target = 0;
  }
  // kind: a weather name from seasons.js; anything that does not fall from the sky fades the overlay out
  set(kind) {
    const P = { rain: [0, 0.65, 0.13, 0.16, 0xc9d5e0], storm: [0, 1, 0.2, 0.3, 0xc4d0dd], flood: [0, 1, 0.24, 0.24, 0xc4d0dd], hail: [2, 0.9, 0.15, 0.2, 0xf2f6ff], snow: [1, 0.9, 0.12, 0.1, 0xffffff] }[kind];
    this.target = P ? P[1] : 0; if (!P) return; if (this.u.uKind.value !== P[0]) this.k = Math.min(this.k, 0.15); /* a change of kind fades in again */
    this.u.uKind.value = P[0]; this.u.uVeil.value = P[2]; this.u.uSlant.value = P[3]; this.u.uCol.value.setHex(P[4]);
  }
  // each frame. pitch 0 looking at the horizon, 1 straight down (rain seen from above is short dashes); night dims it
  frame(dt, camera, aspect, pitch, night, reduced, resY) {
    this.k += (this.target - this.k) * Math.min(1, dt * 1.6); if (Math.abs(this.target - this.k) < 0.004) this.k = this.target;
    const on = this.mesh.visible = this.k > 0.01; if (!on) return; const u = this.u;
    u.uT.value = (u.uT.value + dt * (reduced ? 0.45 : 1)) % 600; u.uK.value = this.k * (reduced ? 0.85 : 1) * (1 - 0.45 * night); u.uRes.value = resY || 900; u.uAsp.value = aspect; u.uLen.value = 1 - 0.6 * pitch;
    u.uAz.value = Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10]);
  }
}

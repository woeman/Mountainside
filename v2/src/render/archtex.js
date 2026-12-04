// Photo textures for the buildings: Will's concrete, brick, sandstone, timber, painted timber, corrugated iron and
// galvanised corrugated iron (assets/tex, 512 px). They load after the first frames into ONE texture array that
// every building material shares (materials.js), so there are no extra draw calls or materials. Each is applied
// as grain around its own mean colour: a wall keeps the colour it was painted and gains the photo's joints, wear,
// stains and rust. Until they arrive, or if they cannot be read, the procedural patterns stand alone.
import * as THREE from 'three';
import { ASSET_BASE, ARCH_INLINE } from '../assetbase.js';

export const ARCH_LAYERS = ['concrete', 'brick', 'sandstone', 'timber', 'painted-timber', 'corrugated-iron', 'galv-corrugated'];
export const ARCH_U = { uArchTex: { value: null }, uArchOn: { value: 0 }, uArchMean: { value: ARCH_LAYERS.map(() => new THREE.Vector3(0.2, 0.2, 0.2)) } };
export const ARCH_GLSL = `
uniform highp sampler2DArray uArchTex; uniform float uArchOn; uniform vec3 uArchMean[${ARCH_LAYERS.length}];
// uv in tiles; amt 0..1 how much of the photo; hue 0..1 how much of its colour variation (0 = light and dark only)
vec3 archGrain(vec2 uv, int layer, float amt, float hue) {
  if (uArchOn < 0.5) return vec3(1.0);
  vec3 t = pow(texture(uArchTex, vec3(uv, float(layer))).rgb, vec3(2.2)) / uArchMean[layer]; float l = dot(t, vec3(0.2126, 0.7152, 0.0722));
  return mix(vec3(1.0), clamp(mix(vec3(l), t, hue), 0.25, 2.6), amt * uArchOn); }
// the same for masonry: each band of courses (one tile high) is slid along by a whole number of bricks or stones, so
// the photo does not repeat in a grid up a wall. units = bricks across one tile. The filter width comes from the
// unshifted coordinates, so the jump between bands leaves no seam.
vec3 archGrainBond(vec2 uv, int layer, float amt, float hue, float units) {
  if (uArchOn < 0.5) return vec3(1.0);
  vec2 u2 = uv; u2.x += floor(fract(sin(floor(uv.y) * 91.7) * 43758.5453) * units) / units;
  vec3 t = pow(textureGrad(uArchTex, vec3(u2, float(layer)), dFdx(uv), dFdy(uv)).rgb, vec3(2.2)) / uArchMean[layer]; float l = dot(t, vec3(0.2126, 0.7152, 0.0722));
  return mix(vec3(1.0), clamp(mix(vec3(l), t, hue), 0.25, 2.6), amt * uArchOn); }
`;
let started = false;
export function loadArchTextures(renderer) {
  if (started) return; started = true; const N = 512, L = ARCH_LAYERS.length, data = new Uint8Array(N * N * 4 * L); let left = L, bad = false;
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const cx = cv.getContext('2d', { willReadFrequently: true });
  const done = () => { if (--left || bad) return;
    const t = new THREE.DataArrayTexture(data, N, N, L); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; ARCH_U.uArchTex.value = t; ARCH_U.uArchOn.value = 1; };
  ARCH_LAYERS.forEach((name, l) => { const im = new Image();
    im.onload = () => { try { cx.clearRect(0, 0, N, N); cx.drawImage(im, 0, 0, N, N); const px = cx.getImageData(0, 0, N, N).data; data.set(px, l * N * N * 4);
        let r = 0, g = 0, b = 0; for (let i = 0; i < px.length; i += 16) { r += (px[i] / 255) ** 2.2; g += (px[i + 1] / 255) ** 2.2; b += (px[i + 2] / 255) ** 2.2; } const n = px.length / 16; ARCH_U.uArchMean.value[l].set(r / n, g / n, b / n); } catch (e) { bad = true; }
      done(); };
    im.onerror = () => { bad = true; done(); };
    im.src = ARCH_INLINE?.[name] || `${ASSET_BASE}tex/${name}-512.webp`; });
}

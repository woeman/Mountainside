// Renders the in-game building models once into small images for the property catalogue.
// A short-lived second WebGL context is used and then released.
import * as THREE from 'three';
import { previewMesh } from './buildings.js';
export function renderPreviews(types, w = 320, h = 210) {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(w, h, false); r.setPixelRatio(1);
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.9; r.outputColorSpace = THREE.SRGBColorSpace;
  const out = {};
  for (const t of types) {
    const sc = new THREE.Scene(); sc.background = new THREE.Color(0xd8ccb2); const m = previewMesh(t); sc.add(m);
    sc.add(new THREE.HemisphereLight(0xf4efe4, 0x7a6a50, 1.5)); const d = new THREE.DirectionalLight(0xffe2bc, 2.6); d.position.set(40, 60, 50); sc.add(d);
    const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()); c.y = box.min.y + size.y * 0.35;
    const cam = new THREE.PerspectiveCamera(28, w / h, 0.5, 2000); const dist = Math.max(size.x, size.z) * 1.65; cam.position.set(c.x + dist * 0.62, c.y + dist * 0.42, c.z + dist * 0.78); cam.lookAt(c);
    r.render(sc, cam); out[t] = r.domElement.toDataURL('image/jpeg', 0.86); m.traverse(o => o.isMesh && o.geometry.dispose());
  }
  r.dispose(); r.forceContextLoss?.(); return out;
}

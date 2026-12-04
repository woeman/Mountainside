// Procedural architectural materials. Instead of modelling every window, board and roof sheet, the walls and
// roofs carry their own texture coordinates in metres and a few style numbers, and the fragment shader draws
// the detail: weatherboards, brick coursing, render, timber cladding, corrugated iron, windows with frames,
// sills and glazing bars, doors and garage doors, roof sheeting and tiles, gutters, solar panels. Lit windows
// at night are chosen per window, so a street lights up unevenly the way a real one does.
//
// Attributes on every surface vertex:
//   uv  : (u along the face, v height above the floor) in metres
//   fac : (style, storey height, seed 0..1, half face length) for walls; (style, -, seed, -) for roofs
import * as THREE from 'three';
import { ARCH_U, ARCH_GLSL } from './archtex.js';

export const SURF = { plain: 0, weather: 1, brick: 2, render: 3, corrugated: 4, timber: 5, solar: 6, shop: 7, garage: 8, stone: 9, glass: 10, paling: 11, colorbond: 12, lattice: 13 };
export const ROOF = { corrugated: 0, tile: 1, flat: 2, shingle: 3 };
export const uNight = { value: 0 }, uTime = { value: 0 };

const HASH = `
  float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float h1(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
`;
function base(opts, key, frag) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, ...opts });
  m.onBeforeCompile = sh => { sh.uniforms.uNight = uNight; sh.uniforms.uTime = uTime; Object.assign(sh.uniforms, ARCH_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fac; varying vec4 vFac; varying vec2 vUvM; varying vec3 vWpos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFac = vec4(fac.x, fac.y / 40.0, fac.z / 255.0, fac.w / 4.0); vUvM = uv; vWpos = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uNight; uniform float uTime; varying vec4 vFac; varying vec2 vUvM; varying vec3 vWpos;\n${HASH}${ARCH_GLSL}`);
    frag(sh); };
  m.customProgramCacheKey = () => key + '-tex1'; return m;
}

// ---- walls and other patterned surfaces ----
export function surfaceMaterial() {
  return base({ roughness: 0.82 }, 'arch-surface', sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float st = vFac.x, sH = max(vFac.y, 2.4), seed = vFac.z, hl = vFac.w; vec2 w = vUvM;
      float glass = 0.0, lit = 0.0, metal = 0.0, rough = 0.0; vec3 col = diffuseColor.rgb;
      float fwx = max(fwidth(w.x), 0.002), fwy = max(fwidth(w.y), 0.002);
      // ---- cladding ----
      if (st > 0.5 && st < 1.5) { float b = fract(w.y / 0.19); col *= 0.86 + 0.14 * smoothstep(0.0, 0.22, b) * (1.0 - smoothstep(0.85, 1.0, b) * 0.4) ; col *= archGrain(w / vec2(1.7, 1.14) + vec2(seed * 3.0, 0.09), 3, 0.7, 0.15); }   // weatherboards with shadow lines, timber grain
      else if (st > 1.5 && st < 2.5) { float row = floor(w.y / 0.086), bx = fract(w.x / 0.23 + row * 0.5), by = fract(w.y / 0.086);
        float mort = max(1.0 - smoothstep(0.0, 0.09, by), 1.0 - smoothstep(0.0, 0.04, bx)); col *= mix(0.85 + 0.3 * h1(vec2(floor(w.x / 0.23 + row * 0.5), row)), 1.55, mort * 0.85) * archGrain(w / 2.6, 0, 0.5, 0.0);
        if (uArchOn > 0.5) col = mix(col, diffuseColor.rgb * archGrainBond(w / vec2(0.72, 0.688), 1, 1.0, 0.6, 3.0) * (0.93 + 0.14 * vnoise(w * 0.7 + seed * 9.0)), 0.96 * uArchOn); }   // the photo's bricks at their real size (86 mm courses) take over from the drawn courses
      else if (st > 2.5 && st < 3.5) { col *= (0.94 + 0.1 * vnoise(w * 3.0) + 0.04 * vnoise(w * 23.0)) * archGrain(w / 3.2, 0, 0.55, 0.2); }                                      // rendered masonry
      else if (st > 3.5 && st < 4.5) { float rb = 0.5 + 0.5 * cos(w.x / 0.076 * 6.2832); col *= 0.82 + 0.28 * rb; col *= archGrain(w / vec2(1.52, 2.4), 5, 0.6, 0.45); metal = 1.0; }              // corrugated iron, weathered
      else if ((st > 4.5 && st < 5.5)) { float b = fract(w.x / 0.14 + 0.03 * vnoise(w * 0.6)); col *= (0.82 + 0.22 * h1(vec2(floor(w.x / 0.14), 3.0))) * (0.8 + 0.2 * smoothstep(0.0, 0.12, b)) * archGrain(w / vec2(0.84, 1.7) + vec2(0.156, seed * 5.0), 4, 0.55, 0.0); } // vertical timber boards, paint wearing off: the photo's six boards on six drawn boards
      else if (st > 8.5 && st < 9.5) { vec2 g = w / vec2(0.55, 0.32); float r = floor(g.y); vec2 f = fract(vec2(g.x + r * 0.37, g.y)); float j = 1.0 - smoothstep(0.0, 0.1, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
        col *= (0.75 + 0.45 * h1(floor(vec2(g.x + r * 0.37, r)))) * (1.0 - 0.45 * j);
        if (uArchOn > 0.5) col = mix(col, diffuseColor.rgb * archGrainBond(w / 1.3, 2, 1.0, 0.5, 4.0), 0.94 * uArchOn); }                                                         // dry stone base
      else if (st > 11.5 && st < 12.5) { float rb = fract(w.x / 0.2); col *= 0.88 + 0.12 * smoothstep(0.1, 0.3, rb) * (1.0 - smoothstep(0.7, 0.9, rb)); metal = 0.6; } // Colorbond fence panels
      else if (st > 10.5 && st < 11.5) { float b = fract(w.x / 0.11); col *= (0.8 + 0.25 * h1(vec2(floor(w.x / 0.11), 7.0))) * (0.75 + 0.25 * smoothstep(0.0, 0.2, b)); }    // timber palings
      else if (st > 12.5 && st < 13.5) { vec2 g = fract((w + vec2(w.y, -w.x)) / 0.35); col *= 0.55 + 0.45 * smoothstep(0.1, 0.25, min(g.x, g.y)); }                   // lattice under a deck
      // ---- solar panels: dark cells in a silver grid ----
      if (st > 5.5 && st < 6.5) { vec2 g = fract(w / vec2(1.0, 1.65)); vec2 c = fract(w / vec2(0.166, 0.165)); float fr = 1.0 - smoothstep(0.0, 0.04, min(min(g.x, 1.0 - g.x), min(g.y, 1.0 - g.y)));
        col = mix(vec3(0.015, 0.025, 0.06) * (0.8 + 0.4 * smoothstep(0.0, 0.08, min(c.x, c.y))), vec3(0.5), fr); glass = 1.0 - fr; }
      // ---- glazing: shopfronts and curtain wall ----
      if (st > 9.5 && st < 10.5) { vec2 g = fract(w / vec2(1.5, sH)); float fr = 1.0 - smoothstep(0.0, 0.03, min(min(g.x, 1.0 - g.x), min(g.y, 1.0 - g.y))); glass = 1.0 - fr; col = mix(col, vec3(0.2), fr); lit = step(0.45, h1(vec3(floor(w / vec2(1.5, sH)), seed))); }
      // ---- windows and doors on habitable walls ----
      bool habit = (st > 0.5 && st < 3.5) || (st > 4.5 && st < 5.5) || (st > 6.5 && st < 7.5);
      if (habit && hl > 1.4) {
        float fl = floor(w.y / sH), fy = w.y - fl * sH;
        float shop = st > 6.5 && fl < 0.5 ? 1.0 : 0.0;
        float sx = shop > 0.5 ? 3.6 : 2.6 + 1.6 * fract(seed * 7.3);
        float n = max(1.0, floor((hl * 2.0 - 1.2) / sx)); float sx2 = (hl * 2.0 - 1.0) / n;  // fit a whole number of bays on the face
        float id = floor((w.x + hl - 0.5) / sx2), cx = (w.x + hl - 0.5) - (id + 0.5) * sx2;
        float hw = shop > 0.5 ? sx2 * 0.46 : (0.45 + 0.45 * fract(seed * 13.1 + fl * 0.7)) , y0 = shop > 0.5 ? 0.15 : 0.95, y1 = shop > 0.5 ? sH - 0.55 : min(sH - 0.45, y0 + 1.25 + 0.5 * fract(seed * 5.7));
        float hs = h1(vec3(id, fl, seed * 91.0));
        bool door = fl < 0.5 && abs(id - floor(n * fract(seed * 3.1))) < 0.5 && shop < 0.5 && hl < 14.0;
        if (door) { hw = 0.5; y0 = 0.0; y1 = 2.1; }
        float inside = step(abs(cx), hw) * step(y0, fy) * step(fy, y1) * step(hs, 0.9 + shop) * step(abs(w.x), hl - 0.35);
        if (inside > 0.5) {
          float ex = hw - abs(cx), ey = min(fy - y0, y1 - fy), e = min(ex, ey);
          float frame = 1.0 - smoothstep(0.05, 0.08, e);
          if (door) { col = mix(vec3(0.16, 0.1, 0.06) * (0.8 + 0.2 * vnoise(w * vec2(2.0, 18.0))), vec3(0.9), frame); }
          else { float bars = (1.0 - smoothstep(0.015, 0.03, abs(cx))) * (shop > 0.5 ? 0.0 : 1.0) + (1.0 - smoothstep(0.015, 0.03, abs(fy - (y0 + y1) * 0.5))) * 0.0;
            float fr = max(frame, bars); vec3 fc = fract(seed * 17.0) > 0.5 ? vec3(0.92, 0.92, 0.9) : vec3(0.08, 0.08, 0.08);
            // glazing: dark with a hint of curtain or interior, reflecting the sky through the env map
            vec3 gc = mix(vec3(0.03, 0.045, 0.06), vec3(0.18, 0.15, 0.12), step(0.7, h1(vec3(id, fl, 5.0))) * smoothstep(y1 - 0.5, y1, fy));
            col = mix(gc, fc, fr); glass = 1.0 - fr; lit = step(0.5, h1(vec3(id, fl, seed * 17.0 + 3.0))) * glass; }
        }
        // sill and head shadow
        float below = step(abs(cx), hw + 0.08) * step(y0 - 0.06, fy) * step(fy, y0) * step(hs, 0.9 + shop) * step(abs(w.x), hl - 0.35);
        if (below > 0.5 && !door) col = vec3(0.85);
        if (shop > 0.5 && fy > sH - 0.5 && fy < sH - 0.05) col = mix(col, vec3(0.9, 0.88, 0.8), 0.7); // shop sign band
      }
      // ---- garage door: horizontal panels ----
      if (st > 7.5 && st < 8.5) { float p = fract(w.y / 0.5); col *= 0.85 + 0.15 * smoothstep(0.0, 0.08, p); metal = 0.5; }
      // grime at the foot of walls
      if (st > 0.5 && st < 10.5) col *= 0.82 + 0.18 * smoothstep(0.0, 0.6, w.y);
      diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.06, glass); roughnessFactor = mix(roughnessFactor, 0.45, metal);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      metalnessFactor = mix(metalnessFactor, 0.55, metal) + glass * 0.2;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += lit * uNight * vec3(1.0, 0.68, 0.36) * (1.2 + 0.8 * h1(vec2(seed, floor(vUvM.y / sH))));`);
  });
}

// ---- roofs: (u along the ridge, v up the slope) in metres ----
export function roofMaterial() {
  return base({ roughness: 0.55, metalness: 0.25 }, 'arch-roof', sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float st = vFac.x, seed = vFac.z; vec2 w = vUvM; vec3 col = diffuseColor.rgb; float metal = 0.0, rough = 0.0;
      if (st < 0.5) { float rb = 0.5 + 0.5 * cos(w.x / 0.19 * 6.2832); col *= 0.84 + 0.2 * smoothstep(0.2, 1.0, rb); metal = 1.0;            // corrugated / Colorbond sheet
        col *= (0.95 + 0.08 * vnoise(vec2(w.x * 0.3, w.y * 0.1) + seed * 40.0)) * archGrain(w / vec2(2.3, 3.1) + seed * 7.0, 6, 0.5, 0.3); }
      else if (st < 1.5) { float row = floor(w.y / 0.33), f = fract(w.y / 0.33), tx = fract(w.x / 0.3 + row * 0.5);                          // terracotta / concrete tiles
        col *= (0.8 + 0.3 * h1(vec2(floor(w.x / 0.3 + row * 0.5), row) + seed)) * (0.7 + 0.3 * smoothstep(0.0, 0.25, f)) * (0.9 + 0.1 * smoothstep(0.0, 0.12, min(tx, 1.0 - tx))); rough = 1.0; }
      else if (st < 2.5) { col *= (0.9 + 0.15 * vnoise(w * 1.7) + 0.05 * vnoise(w * 9.0)) * archGrain(w / 4.0 + seed * 3.0, 0, 0.6, 0.15); rough = 1.0; }                                       // flat membrane / gravel
      else { float row = floor(w.y / 0.25), f = fract(w.y / 0.25); col *= (0.75 + 0.35 * h1(vec2(floor(w.x / 0.35 + row * 0.37), row))) * (0.75 + 0.25 * smoothstep(0.0, 0.2, f)); rough = 1.0; } // shingles
      // weathering: slightly darker and streaky towards the gutter
      col *= 0.88 + 0.12 * smoothstep(0.0, 1.5, w.y) - 0.04 * vnoise(vec2(w.x * 2.0, w.y * 0.15));
      diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(0.42, 0.85, rough);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      metalnessFactor = metal * 0.45;`);
  });
}
// everything else: posts, rails, decks, tanks, chimneys, cars (vertex colours, no pattern)
export function plainMaterial() { return base({ roughness: 0.75 }, 'arch-plain', () => {}); }

# Asset manifest and credits

Every asset is embedded in `dist/index.html` at build time, so the game is still one file. Assets are declared in
`src/assets.js`. To add new art, place the file in `assets/`, add one entry to the manifest, and rebuild.

## Supplied artwork (in use)

| Key | File | Size | Used for | Rules |
|---|---|---|---|---|
| `dawn` | `assets/art/01_alpine_dawn.webp` | 1672×941 | Main menu (slow pan), Act I briefing, ambition choice, loading screen | |
| `boardroom` | `assets/art/02_boardroom_twilight.webp` | 1672×941 | Headquarters, annual review and board, Act IV briefing and route decision, company failure | |
| `dusk` | `assets/art/03_alpine_dusk.webp` | 1672×941 | Act completion, Act II, V and Legacy briefings, the 2050 epilogue | |
| `aftermath` | `assets/art/04_bushfire_aftermath.webp` | 1672×941 | Bushfire loss reports and the Act III briefing only | Never shown for hail, flood or wind. Always captioned as an illustration, not the modelled footprint |

The originals came with the V2 brief. They were converted to WebP at the same size. Each has a fallback gradient in
the palette, so a missing file degrades without breaking the layout.

## Generated in the game (no files)

| What | How |
|---|---|
| Character portraits | Procedural painted SVG (`src/story/portraits.js`), twelve characters with moods |
| Catalogue pictures of the eight building types | Rendered once from the in-game 3D models (`src/render/preview.js`) |
| Building models | Procedural (`src/render/buildings.js`) |
| Music, ambience and interface sounds | Synthesised with Web Audio (`src/audio.js`) |
| Terrain imagery | Copernicus Sentinel-2 L2A, 4 March 2024 (see `DATA_SOURCES.md`) |

## Slots ready for future art

| Key | Suggested size | Where it would appear | Stand-in now |
|---|---|---|---|
| `portrait.<character>.<mood>` | 512×614 WebP | Dialogue, adviser cards, board | Procedural portraits |
| `building.<type>.<variant>` | 800×560 WebP | Property catalogue cards | Renders of the 3D models |
| `event.flood`, `event.storm`, `event.landslip` | 1672×941 WebP | Loss reports for non-fire events | Plain dark report |
| `scene.winter`, `scene.spring` | 1672×941 WebP | Seasonal act briefings | Existing art by act |

## Fonts

* Cormorant Garamond (headings) and Inter (interface and figures), both under the SIL Open Font Licence. They load
  from Google Fonts when online and fall back to Georgia and system sans-serif offline.

## Libraries

* Three.js r160 (MIT).
* esbuild, used for the build only (MIT).

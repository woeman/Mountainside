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

## Art pack, 28 November 2026 (in use)

Concept art from the *Mountainside art direction and story handoff* pack. The PNG sources are kept outside the build
(project files: `000_MOUNTAINSIDE_ART_AND_STORY_HANDOFF.zip`). `python3 tools/prep_art.py <pack>/assets` makes the
WebP files below; the sources are not changed.

| Key | File | Size | Used for | Rules |
|---|---|---|---|---|
| `flood` | `assets/art/event/flood.webp` | 1672×941, 243 KB | Heavy-rain loss reports where flood did most of the damage | Caption: "A difficult morning along the lake road." Never for other events |
| `landslip` | `assets/art/event/landslip.webp` | 1672×941, 238 KB | Heavy-rain loss reports where landslip did most of the damage | Caption: "The hill has left its mark on the road." |
| `storm` | `assets/art/event/storm.webp` | 1672×941, 202 KB | Hailstorm and severe-wind loss reports | Caption: "The ranges disappear behind the weather." |
| `portrait.<id>` | `assets/art/portraits/<id>.webp` | 240×288, 7–14 KB each | Neutral portraits at 40 px and larger (dialogue 92 px, Rhys card 56 px, speech 40–48 px) | Neutral mood only |
| `portrait.<id>` face | `assets/art/portraits/<id>_face.webp` | 120×144, 3–4 KB each | Neutral portraits under 40 px (board views 30 px, icons 22 px): tighter head crop | Neutral mood only |

Characters: Harry, Ollie, Rhys, Liam, Chris, Jon, Roxanne, Leila, Ralph, Tim, Alex, Kristine. Captions always add
"It is not a picture of this event or where it struck." The report figures come from the simulation, never the
picture.

## Ground textures, 29 November 2026 (in use)

Six square, top-down, seamless ground textures made by Will for the close-up terrain. Sources are in
`assets/ground/` (quality-95 JPEG converted from the supplied PNGs); `python3 tools/prep_ground.py` packs them into
`src/data/ground.js` (a 768 px, 7-layer texture array with height maps derived from their fine detail).

| File | Used for |
|---|---|
| `ground_01_summer_alpine_grass.jpg` | Snow-grass tussock on the open hills |
| `ground_02_irrigated_pasture_lawn.jpg` | Lawns in town, and (desaturated, blended with straw) the paddocks |
| `ground_03_eucalyptus_forest_floor.jpg` | Leaf litter under trees and around single paddock trees |
| `ground_04_weathered_granite_scree.jpg` | Steep and rocky ground |
| `ground_05_granite_lakeshore.jpg` | The draw-down beach around the lake |
| `ground_06_cleared_earth_gravel.jpg` | Bare ground, tracks and earthworks |

The shop names on the main street (`src/render/mainstreet.js`) are made up; they are not Jindabyne businesses.

## Generated in the game (no files)

| What | How |
|---|---|
| Character mood expressions | Procedural SVG (`src/story/portraits.js`), twelve characters, ten moods. Neutral uses the painted portrait |
| Catalogue pictures of the eight building types | Rendered once from the in-game 3D models (`src/render/preview.js`) |
| Building models | Procedural (`src/render/buildings.js`) |
| Music, ambience and interface sounds | Synthesised with Web Audio (`src/audio.js`) |
| Terrain imagery | Copernicus Sentinel-2 L2A, 4 March 2024 (see `DATA_SOURCES.md`) |

## Slots ready for future art

| Key | Suggested size | Where it would appear | Stand-in now |
|---|---|---|---|
| `portrait.<character>.<mood>` | 512×614 WebP | Painted mood expressions, once an approach is approved | Procedural expressions |
| `building.<type>.<variant>` | 800×560 WebP | Property catalogue cards | Renders of the 3D models |
| `scene.winter`, `scene.spring` | 1672×941 WebP | Seasonal act briefings | Existing art by act |

## Credits

* The four V2 paintings and the 28 November art pack (portraits and event scenes) were supplied by Will as
  concept art for this game.
* Terrain imagery: Copernicus Sentinel-2 (see `DATA_SOURCES.md`).

## Fonts

* Cormorant Garamond (headings) and Inter (interface and figures), both under the SIL Open Font Licence. They load
  from Google Fonts when online and fall back to Georgia and system sans-serif offline.

## Libraries

* Three.js r160 (MIT).
* esbuild, used for the build only (MIT).

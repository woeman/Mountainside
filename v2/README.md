# Mountainside: Jindabyne

*Fortune favours the well insured.*

Mountainside is version 2 of *High Stakes: Jindabyne*. It is a browser-based 3D strategy game about property development,
insurance, reinsurance and catastrophe. You play it on the **real terrain of Jindabyne and Lake Jindabyne, NSW**,
from 2027 to 2050.

You run Harry's development company and work through a five-act campaign. Choose an ambition, build and insure, and
take the advice of a team who often disagree. Get through fires, floods and insurance crises, and leave the company
and the town better off by 2050.

V2 keeps the V1 economic, development, catastrophe, insurance and reinsurance models unchanged, with one deliberate
exception: High Country Mutual's balance (cheaper reinsurance and a capacity limit, so the Mutual can break even and
chapter 13 can be won; see `docs/CHANGELOG.md`). A test proves everything else still matches V1. On top of that model, V2 adds a campaign structure, victory paths, headquarters and board meetings, a
newspaper, cinematic catastrophe reports, rebuilt 3D buildings, audio and a new visual identity built on the four
supplied artworks.

## Play it

* Open `dist/index.html` in Chrome (or Edge, Firefox or Safari). It is a single self-contained file of about
  22 MB, including the artwork, portraits and satellite image, and it works offline. Fonts fall back to system fonts.
  The radio's music is read from `assets/audio/` beside it in this repository; moved on its own, the page plays without the radio.
* For a web address, build `node tools/build-web.mjs --out <folder>` instead (this is what the OzBot site serves):
  a small page, a 1.3 MB program, six data files fetched side by side, and the paintings as separate files fetched
  as they are needed. It shows its loading screen at once and needs a web server.
* On a slow machine, choose *Settings → Graphics quality → Medium* or *Low* and reload. High draws the most
  trees, rocks and town detail.
* Saves are kept in this browser under a new name, so V1 saves are never touched. To open a V1 game, use
  *Load game*, then *Games from High Stakes: Jindabyne (version 1)*.

## Build from source

```
npm install          # three@0.160.0 and esbuild
npm run build        # writes dist/index.html
npm test             # simulation tests, including the V1 baseline comparison
node tools/bot.mjs 7 mixed     # balancing bot: an automated developer plays to 2050
NODE_PATH=<playwright> node tests/e2e/v2_campaign.cjs   # browser play-through
```

## Linked to OzBot

Mountainside can also run as one business on the OzBot map of Australia (the hub, `woeman/ozbot`). Nothing changes
for the standalone game: the link is only active when the page is opened inside the hub's frame with `?linked=1`.

* The hub's national economy (cash rate, lending spread, dollar, inflation, building costs, tourism, snow and
  ENSO) replaces this game's own random economy for a linked company. The company's monthly business report goes
  back to the hub. Insurance stays here: the hub only hears the share of uninsured homes and the month's insured
  and uninsured disaster losses.
* When nobody is playing, a manager (`src/linked/autopilot.js`) runs the company.
* A linked company is a sandbox game, not the story campaign, and the hub owns its save.
* `npm run build:linked` writes `dist/ms-geo.js` and `dist/ms-linked.js`, the headless engine the hub loads.
  `npm run build:web` writes `dist/web/`, the game as several smaller files for hosts with a file size limit.
  The hub's `tools/sync-mountain.sh` runs both and copies the results.

## Layout

| Path | What |
|---|---|
| `assets/art/` | The four supplied artworks (WebP), embedded at build time |
| `src/assets.js` | Asset manifest: every illustrated asset, its role, and slots for future art (see `docs/ASSET_MANIFEST.md`) |
| `src/sim/` | Simulation: hazards, catastrophe model, insurers, economy, development finance, accounts (unchanged from V1 apart from two neutral hooks and the V2.2 Mutual balance) |
| `src/sim/paths.js` | **V2:** the five ambitions, act milestones, the board stress test. Read-only on the state |
| `src/sim/board.js` | **V2:** board resolutions (money-conserving), advisers' data-driven views on resolutions and plans |
| `src/story/campaign.js` | Chapters, now grouped into acts. Includes the new Act IV route, *A Safer Mountain* |
| `src/story/chronicle.js` | **V2:** *The Alpine Chronicle*, a monthly paper generated from game events |
| `src/ui/scenes.js` | **V2:** full-screen scenes: menu, briefings, HQ, annual review, Chronicle, loss reports, epilogue, failure |
| `src/ui/theme_v2.css` | **V2:** the visual system (palette, type, glass chrome, parchment documents) |
| `src/render/buildings.js` | **V2:** rebuilt building models: eight types, variants, landscaping, seven construction stages, lit windows |
| `src/render/preview.js` | **V2:** catalogue pictures rendered from the in-game models |
| `src/audio.js` | **V2:** procedural music and ambience with separate volume controls |
| `src/oz-ui.js` | The look and kit shared by every OzBot game (copied from `woeman/ozbot` `hub/theme/oz-ui.js`; do not edit here): theme tokens, the goal banner, the radio |
| `src/ui/polish.js`, `src/ui/theme_oz.css` | The shared look on Mountainside, the goal banner, the radio (Alpine Country standalone, the hub's radio when framed), the season and weather chip |
| `src/story/goal.js` | What the goal banner says: the current chapter step, the act's milestones and progress through the five acts |
| `src/render/seasons.js` | The Snowy Mountains year and daily weather (display only): snow line, spring flush, autumn colour, creek flow |
| `src/render/archtex.js`, `assets/tex/` | Seven photo textures for buildings in one shared texture array, loaded after the first frames |
| `assets/audio/` | The radio's music and the rain, storm and fire sound beds (files beside the page, not inside it) |
| `src/linked/` | The link with the OzBot hub: economy adapter, monthly report, the manager, and the page's side of the conversation with the hub |
| `tests/` | Node tests, the V1 baseline fingerprint, and browser play-throughs in `tests/e2e/` |
| `docs/` | Brief, roadmap and audit, asset manifest, changelog, test results, data sources, models |

## Important

Hazard maps, premiums, land values, characters and all companies are fictional game models. They are not hazard
assessments, valuations or advice, and nothing in the game describes a real property or owner. The bushfire
aftermath painting is an illustration, not the modelled fire's footprint. See `docs/MODELS.md` and
`docs/DATA_SOURCES.md`.

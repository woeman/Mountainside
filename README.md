# Mountainside

*Fortune favours the well insured.*

Mountainside is a 3D strategy game set on the real terrain of Jindabyne and Lake Jindabyne in the
Snowy Mountains, NSW. You run a small property development company in 2027 and try to grow it into a
regional property and insurance business by 2050. Along the way you buy land, design and build
lodges and homes, insure them, and live through bushfires, floods, storms and insurance crises.
A team of advisers (Harry, Ollie, Liam, Leila, Alex, Ralph, Tim, Kristine and your guide Rhys)
help you, and they often disagree.

Underneath the story is a detailed simulation of property development, insurance, reinsurance
and catastrophe risk. The hills, lake, roads and vegetation come from real public map data. The
hazard maps, prices and companies are made up for the game and are not real advice.

## How to play

The game is a single web page file. You don't need to install anything.

1. Open [`v2/dist/index.html`](v2/dist/index.html) on GitHub.
2. Click the **Download raw file** button (the arrow pointing down, near the top right of the file view).
3. Double-click the downloaded file. It opens in your web browser. Chrome works best.

It's about 12 MB and works offline. If it runs slowly, open **Settings → Graphics quality → Low**
in the game and reload the page.

The earlier version (V1, called *High Stakes: Jindabyne*) is kept as a backup at
[`v1/dist/index.html`](v1/dist/index.html) and plays the same way.

## What's in this repository

| Folder | What it holds |
|---|---|
| [`v2/`](v2/) | **Mountainside V2**, the current game: source code, artwork, tests, tools and docs. `v2/dist/index.html` is the playable game. |
| [`v2/assets/art/`](v2/assets/art/) | The four atmospheric artworks (dawn, boardroom, dusk, bushfire aftermath). |
| [`v2/docs/`](v2/docs/) | Changelog, test results, feature list, asset manifest, data sources and the V2 roadmap. |
| [`v1/`](v1/) | **High Stakes: Jindabyne (V1)**, the original version, kept unchanged as a backup. |
| [`v1/reference/`](v1/reference/) | Will's original *Harbourline Mutual* prototype, kept exactly as uploaded. |
| [`briefs/`](briefs/) | The design briefs the game was built from. |
| [`docs/PROJECT_HISTORY.md`](docs/PROJECT_HISTORY.md) | The requests, decisions and delivery notes from the chat where the game was made. |

Sound: the music, ambience and interface sounds are generated live in the browser by
[`v2/src/audio.js`](v2/src/audio.js), so there are no separate audio files.

## For developers: build and test

You need [Node.js](https://nodejs.org/) 20 or newer.

```
cd v2
npm install      # installs three.js and esbuild
npm test         # 12 simulation tests, including a check that V2's maths matches V1
npm run build    # rebuilds v2/dist/index.html
```

V1 builds the same way from the `v1/` folder. See [`v2/README.md`](v2/README.md) for the code layout
and [`v2/docs/DATA_SOURCES.md`](v2/docs/DATA_SOURCES.md) for where the terrain data comes from.

## Credits and data

Terrain: Copernicus GLO-30 elevation, ESA WorldCover 2021 land cover, Sentinel-2 imagery, and
OpenStreetMap data via Overture Maps. Full attributions are in
[`v2/docs/DATA_SOURCES.md`](v2/docs/DATA_SOURCES.md). The artwork is illustrative concept art,
not exact geography.

# Data sources and provenance

The landscape in High Stakes: Jindabyne is built from genuine public geodata. Everything
about hazards, insurance, prices and people is simulated. This page separates the two.

## Genuine data

| Layer | Dataset | Where it came from | Licence / attribution |
|---|---|---|---|
| Elevation | **Copernicus DEM GLO-30**, tile `Copernicus_DSM_COG_10_S37_00_E148_00_DEM` | Public AWS Open Data bucket `copernicus-dem-30m` | © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA. Free use with attribution. |
| Land cover, tree cover | **ESA WorldCover 10 m 2021 v200**, tile `S39E147` | Public AWS bucket `esa-worldcover` | © ESA WorldCover project 2021 / contains modified Copernicus Sentinel data (2021) processed by the ESA WorldCover consortium. CC BY 4.0. |
| Satellite image draped on the terrain | **Copernicus Sentinel-2 L2A**, scene `S2B_55HFV_20240304_0_L2A` (4 March 2024, 0.01% cloud), true-colour (TCI) product | Public AWS Open Data bucket `sentinel-cogs` (Element 84), fetched by `tools/prep_imagery.py` | Contains modified Copernicus Sentinel data 2024. Free and open under the Copernicus data licence. Resampled to 10 m on the game grid; brightness +12% and contrast +8% for display, then a display colour grade (`tools/imgrade.py`, V2.3): large-scale brightness differences between forest and pasture are pulled 45% towards the area average over a ~400 m neighbourhood, saturation −18%, a slight olive tint and lifted shadows. Appearance only. |
| Surrounding landscape (display only, V2.3) | **Copernicus DEM GLO-30** tiles S37/S36 × E148/E149, averaged to 180 m; **Sentinel-2 L2A** TCI tiles `S2B_55HFV_20240304_0_L2A` and `S2B_55HFA_20240304_0_L2A` (same pass as the game image), averaged to 60 m, same colour grade | Same public AWS buckets, fetched by `tools/prep_region.py` | Same attributions as above. A 90 × 90 km square centred on the game map, including the Main Range and Mt Kosciuszko. It is drawn around the map out to about 35 km and then fades into haze. The simulation never reads it. |
| Near band around the map (display only, V2.4) | **Copernicus DEM GLO-30** tile S37 E148 averaged to 90 m; **Sentinel-2 L2A** TCI tiles `S2B_55HFV_20240304_0_L2A` and `S2B_55HFA_20240304_0_L2A` averaged to 20 m and graded like the game image; a 100 m tree-cover / open-water estimate classified from that colour (dark green = trees, near-black flat = water). Prepared by `tools/prep_band.py` into `src/data/band.js` | Same public AWS buckets | Contains modified Copernicus Sentinel data 2024 and Copernicus DEM data. The tree and water layer is an image classification for display, **not survey data** |
| Roads, building footprints, lake outline, place names | **OpenStreetMap**, via **Overture Maps Foundation** release `2026-11-18.0` (themes: transportation, buildings, base/water, divisions) | Public AWS bucket `overturemaps-us-west-2`, read with a bounding-box filter | © OpenStreetMap contributors, ODbL 1.0. Overture distribution under ODbL for OSM-derived layers. |

Study area: longitude 148.53–148.73 E, latitude 36.305–36.505 S (Jindabyne, East Jindabyne,
Tyrolean Village, Kalkite, Creel Bay, Mowenbah, Moonbah). Resampled to a **30 m grid in
GDA94 / MGA zone 55 (EPSG:28355)**: 584 × 729 cells, about 17.5 × 21.9 km. Elevation is
bilinearly resampled; land cover uses the nearest 10 m pixel plus a 3 × 3 tree-cover fraction.

OpenStreetMap could not be queried directly from the build environment (the Overpass API was
blocked), which is why the Overture Maps distribution of the same OSM data was used.

## Derived from the genuine data (by `tools/prep_terrain.py`)

* **Lake Jindabyne surface**: the DEM's flat water surface (about 906 m) inside the OSM
  reservoir polygon.
* **Slope and aspect**: central differences on the 30 m DEM.
* **Drainage**: priority-flood depression filling, D8 flow directions and flow accumulation;
  **height above nearest drainage** (HAND); a stream-network contributing area.
* **Lake views**: line-of-sight to the lake along 16 bearings up to 5.3 km.
* **Distance to road**: Euclidean distance transform on rasterised OSM roads.
* **Topographic position**: local elevation minus a 450 m neighbourhood mean.

## Approximations, labelled in the game

* The DEM is a surface model (it includes some trees and buildings), not bare earth.
* 30 m resolution smooths small cuttings and creek banks.
* Fire fuel classes are a simple mapping from WorldCover classes and tree cover.
* Flood depth is an index from HAND and contributing area, not hydraulic modelling.
* Landslip susceptibility uses gradient, curvature proxy and drainage only (no geology).
* Property values for existing buildings are simulated from footprint area, not real values.
* National park boundaries, zoning and the real cadastre are not modelled. The twelve
  development sites are fictional opportunities on real terrain; their names are invented and
  no real owner is identified.

## Simulated (not real)

All insurers (Southern Alpine General, Meridian Risk, Summit Specialty, High Country Mutual),
premiums, hazard scores, catastrophe events, land prices, construction costs, the regional
fund, the economy and all characters are fictional. The 1 July reinsurance renewal is a game
convention for the Mutual. The game's hazard maps are not hazard assessments and must not be
used for any real decision.

## Display-only detail added in V2.4 (approximations)

* **Trees** stand where WorldCover says there is tree cover, at a density from its tree-cover fraction, with heights
  graded by elevation (taller eucalypts in the valleys, snow gums higher up). Positions within a cell are random, so
  individual trees are not surveyed trees. Garden trees are placed around real house footprints.
* **Rocks** are placed from the DEM: tors on knolls, scree on steep slopes, boulders on bare and alpine ground and
  stones along the lake's draw-down shore. Their positions are generated, not mapped.
* **Buildings** use the real OSM footprints and heights where tagged; walls, roofs, windows, decks, solar panels,
  tanks, fences, driveways and parked cars are generated from the footprint's size and use, so they are plausible
  rather than a record of each property.
* **Traffic** drives the real road network at about the speed limit for each class of road. Car numbers are not
  traffic counts.

# Changelog

## 2.10.0, 25 December 2026: playtest fixes (the bank, the guide, the link, the facts)

From the playtest of 24 December (findings M01 to M27). **The rules changed on purpose** (the bank, stamp duty);
saves from earlier versions load and carry on: projects already lodged keep the terms they were lodged on.

**The bank (M04, M05, M08, M12, M13, M16, M24)**

* **The overdraft costs money and has a limit.** A negative bank balance pays the cash rate plus 8 points
  (`OVERDRAFT_MARGIN`), and the bank stops paying at 15% of net worth, at least $250,000 (`overdraftLimit`). At the
  limit builders stop (the project shows "work stopped: unpaid"), and premiums and repairs wait. Before this a
  negative balance was free and unlimited, and overspending made the company richer.
* **Our money goes in first.** A project's own share (`pr.eq0`) is spent before the construction loan is drawn.
  `lodgeCheck` is the one test for the player, the linked manager and every mode: no loan on a plan that loses
  money (pay for it all yourself with a 100% equity share), cash for the fees on the day, and our share of this
  plan plus what projects under way still need must fit in cash plus the overdraft.
* **A way out of a stalled build.** In Finance, "Ask the bank to fund the finish": if the finished homes cover the
  debt at 90%, the bank lends the rest for a 2% fee and 3 points more on the whole loan (`workout`).
* **Construction loans float** with the cash rate at the margin they were written at, as Leila says they do.
* **A building site is carried at cost**, written down if the finished project will not sell for it (`wipValue`).
  It was valued at 90% of building work, so net worth fell through every profitable build.
* **Land is bought once.** The land moves into the first project on it; later stages use the room left
  (`siteRoom`, `siteCap`) and pay no second land price or duty; a full or sold-out site cannot be built on again.
* **One notice when the account goes overdrawn and one at the limit**, each listing what can be done, instead of
  an "Out of cash" notice every month. A rescue (linked) or collapse now takes the place of that notice.
* **Stamp duty follows the NSW transfer duty scale for 2026-27** (Revenue NSW: $11,602 plus 4.5% over $387,000,
  and so on) instead of a flat 5.5%. Premium duty and the foreign purchaser surcharge are left out.
* **V1 baseline test.** `tests/fingerprint.mjs` sets `S.scen.v1Money`, which keeps V1's bank and duty for that run,
  so the fingerprint still checks everything else against V1. `tests/bank.test.mjs` covers the new rules.

**Insurance (M05, M06)**

* The premium on a held property is paid from the overdraft like any other bill. When it cannot be paid the
  message says so ("at the bank's overdraft limit") instead of "Nobody would insure".
* The note about finished buildings names the insurer that took them and why the one chosen at lodgement
  declined; the quote table shows each insurer's reason for declining.
* The Mutual's Overview explains capital and room, and what to do when the company has no cash to inject.

**The guide and the screen (M01, M02, M03, M07, M14, M15, M19, M25)**

* The camera pad moves left of an open panel and above the map legend; it no longer covers the planner.
* "Show me where" works for every step (it threw an error), and only points: Hold my hand no longer finishes
  steps by itself.
* Chapter 3's lesson matches the three sites' own numbers. Chapter 6: "Feasibility before we buy" opens the
  planner on land we do not own. Chapter 7's hint says which rentals pay and that worker housing needs our own
  money; its winter counts once the rentals are held. Chapter 10 opens on this fire's report.
* The annual review compares with last January (the opening capital in the first year), hides zero changes,
  handles one project or delay, lists what was lodged and how net assets moved, and no longer calls a year with
  an overdraft quiet.
* Project milestones at each month's close (approved, a delay, finished, sold out) are shown as toasts.
* What-if rows share the base case's hazard loading; "Insurance premiums double" can no longer beat the base.

**The link with OzBot (M10, M17)**

* The month's cash rate applies from the first day of the month (`previewEconomy`; the page asks the hub for it
  on arrival and after each month closes). It used to show last month's rate until the books closed.
* Coming back to Jindabyne after the manager has run it shows "While you were away" with the manager's notes.

**Facts (M09, M18, M23)**

* Fire danger uses the Australian Fire Danger Rating System levels: Moderate, High, Extreme, Catastrophic.
  A total fire ban is announced at Extreme and Catastrophic. Fires are "the Ingebirah fire"; places read
  "near X" or "about 5 km from X".
* Chapter 9's fire comes in summer: about four weeks away in December or January, otherwise on 20 December,
  and the opening lines follow the season and the El Niño or La Niña outlook. The chapter closes after the loss
  report, not before it.

## 2.9.1, 4 December 2026: polish round 2 (speed first)

The rules and saves are unchanged. Display and loading only.

* **Trees cost about half as much.** The scatter (`src/render/scatter.js`, `trees.js`) now has six rings of detail
  instead of three: the full Meshy tree only right by the camera and its lighter model out to about 200 m, a new
  coarse near tree (a sixth of the triangles) for the next few hundred metres, the old mid tree to about a
  kilometre, a new 26-triangle mid tree beyond, and a 4-triangle far tree (was 8). Far chunks draw only the trees
  that survive the distance thinning. **Shadows are cast by stand-ins**: each ring casts the next ring's cheaper
  model into the shadow map, which cannot show the difference. Rings whose shader code is the same share one
  compiled program, so there are no more shaders to compile than before.
* **The first picture comes sooner.** In the web build (`tools/build-web.mjs`, what the OzBot site serves) the
  page shows the loading screen from its own markup straight away, with a bar that follows the downloads; the
  program and the six data files download side by side instead of one after the other; and the paintings and
  portraits are separate files fetched when first shown (and quietly once the game is up), so the program is
  1.3 MB instead of 5.5 MB. In both builds the title screen no longer waits for the catastrophe library: it is
  built by the worker while the landscape is built, and a game started before it is ready brings the loading
  bar back until it is. The one-file `dist/index.html` still opens with a double-click.
* **The Music slider works again.** Settings, *Music (the radio)*, is the radio's volume, live while dragging;
  inside OzBot that is the hub's radio. The keyboard list in Settings now matches the keys.
* **Rain, hail and snow you can see** (`src/render/wxoverlay.js`). One full-screen pass draws three depths of
  streaks or flakes, big and sparse near the camera and fine far off, with a light veil in heavy weather. Looking
  straight down, rain shortens to dashes. No textures, no work on the processor, nothing drawn in clear weather.
* **Brick, stone and boards at real size.** Bricks are 86 mm courses (they were 70% too big) and each band of
  courses is slid along by whole bricks so the photo does not repeat in a grid; the stone base is finer;
  weatherboards and vertical boards line up with the photo's own boards.
* **Building sites show.** A property under construction sits on dark, turned red-brown earth with clods, dry
  patches and wheel ruts, clearly different from the pale scraped lots and the paddock; lots being built on in
  the estate get the same churned ground.
* **Camera pad in the shared look**: teal glass, gold hairline, cream ink (CSS only; `oz-nav.js` is untouched).

## 2.9.0, 4 December 2026: the OzBot polish

The rules and saves are unchanged (same V1 baseline fingerprint; nothing new is written to a save). Display only.

* **One look across OzBot.** The game loads the shared kit (`src/oz-ui.js`, a copy of the hub's) and its bars,
  dock, panels, buttons and dialogs now use the shared tokens: eucalypt teal, deco gold, ochre and parchment,
  Cinzel for display and Alegreya Sans for text (`src/ui/theme_oz.css`).
* **A goal you cannot miss.** A banner at the top centre always says what to do now, read from the real chapter
  step and act milestones, with a meter for the whole story: five acts, finished with the company solvent. The bar
  turns amber or red when the company is overdrawn. Click it to fold it away. Sandbox and hub-linked companies get
  their ambition or the Jindabyne Score instead (`src/story/goal.js`). The objective tracker keeps the detail.
* **A radio.** Standalone it plays Alpine Country (the five Kurrajong Downs country tracks). Framed by the hub it
  is the hub's radio, so the music carries on between screens and this page plays none of its own. The generated
  chords are silent either way, so there is one music source; wind, birds, building sites and effects stay.
  Rain, storms and bushfires bring in a sound bed under the music.
* **Seasons you can see, every game day** (`src/render/seasons.js`). The snow line is drawn per pixel and creeps
  down the range from June, lowest in August, lower on south faces and in a big snow year, and it now whitens the
  Main Range outside the map as well. Spring greens the open country and fills the creeks with white water (the
  creeks and rivers are new: one ribbon mesh from the map's drainage lines). Summer cures the grass to gold and
  brings thunderstorms with lightning, and smoke haze in dry years. In autumn the exotic trees in Jindabyne's
  gardens turn red and gold, each at its own time; they stand bare in winter and come back pale green.
  A chip under the date shows the season, the month and the day's weather. The simulation's own events (flood
  rain, hail, wind, fire, fire-danger warnings) override the day's weather.
* **Building sites clear to earth.** Where a property is under construction the ground switches to the
  cleared-earth-and-gravel texture and reads as a brown scar from a distance; a finished one gets lawn.
* **Ground textures with hashed tiling.** Each ground layer is sampled in two placements picked by a noise mask
  instead of a two-scale average, so repeats are hidden and both stay sharp. Same number of texture reads.
* **Photo textures on buildings.** Brick, sandstone, concrete, timber, painted timber, corrugated iron and
  galvanised iron (512 px) load after the first frames into one texture array shared by every building material.
  They are applied as grain around their own mean, so each building keeps its colour.
* **Lighter.** Far-away trees lost a trunk that was under a pixel wide (6 of their 14 triangles): 8 to 20% fewer
  triangles a frame. Loading is unchanged; the new textures and music load after the first frames. Numbers in
  `docs/TEST_RESULTS.md`.
* Builds: `build:web` copies `assets/audio` and `assets/tex` beside the page. The one-file build reads the music
  from `../assets/audio` and carries the small building textures inside the page.

## 2.8.0, 29 November 2026: linked to the OzBot map

The standalone game is unchanged: same rules, same saves, same V1 baseline fingerprint.

* **Mountainside can run as a business on the OzBot map of Australia.** Opened inside the hub (`?linked=1`), the
  company takes its interest rates, dollar, inflation, building costs, tourism, snow and ENSO from the hub's
  national economy, and reports its month back: output, sales, completions, jobs, local spending, cash and debt.
  Insurance stays inside Mountainside. The hub is told only the share of homes with no insurance and the month's
  insured and uninsured disaster losses.
* **A manager runs the company when nobody is playing** (`src/linked/autopilot.js`): buys land, starts projects
  that clear a margin, insures what it builds, keeps debt under half of assets, and is rescued by new investors
  if it fails, so Jindabyne never drops off the map.
* **Time.** Each time a month closes in Jindabyne the whole country moves on a month. The page asks the hub first,
  so a decision waiting on the map holds the month open.
* **Saves.** The hub owns a linked company's save. The game page writes nothing to the browser for it.
* **Three small hooks in the rules**, all inert without a link: the economy's monthly drivers can be supplied
  (`setLinkedMacro` in `src/sim/economy.js`), loan rates add a lending spread that is zero standalone, and the
  January ENSO draw and monthly hazard rates can be set by the hub.
* New builds: `npm run build:linked` (headless engine for the hub) and `npm run build:web` (the game as several
  files under 16 MB each). New tests in `tests/linked.test.mjs`.

## 2.7.0, 29 November 2026: native ground cover and a still title view

The rules are unchanged. Everything here is display only.

* **Bushes and ground cover over all the open country.** The soft grass texture is now covered with native
  Monaro and Snowy Mountains plants and stone: snow-grass (Poa) tussocks, rounded alpine heath shrubs that thicken
  with height, upright tea-tree and Kunzea along the forest edges and gullies below about 1,400 m, patches of Billy
  buttons and snow daisies, and loose granite through the grass, more on steep and bare ground. No outback plants.
  Heath and tea-tree flower white and pink from October to January. Everything is placed on the GPU from the 10 m
  ground map, so plants keep off water, roads, buildings, the estate's works, crops and farm yards, and the density
  costs no memory (`src/render/shrubs.js`). Three size classes, each with a model fitted to its distance: small
  plants and stones close up, shrubs out to about a kilometre, and shrub thickets several metres across out to a
  few kilometres, which is what breaks up the ground at the usual playing zoom.
* **Crisp scrub at the usual playing zoom.** From a few hundred metres out a 3D bush is only a pixel or two, so the
  ground shader also paints a dense scatter of small shrub crowns, each with a lit side and a short shadow, over the
  open country. Their size follows the camera distance so they stay a few pixels across at any zoom, and they fade
  under forest, on bare ground, on steep rock and at the map edge. This is what turns the soft green-brown wash on
  the hills into scrubby, tussocky country when zoomed out (`SCRUB_GLSL` in `src/render/world.js`).
* **More trees and rocks.** More scattered snow gums and eucalypts in the open grassland (more again on the slopes),
  denser shrubland and forest, and more granite floaters in the paddocks and tors on the knolls.
* **Density follows the graphics setting.** High draws everything; Medium about 60%; Low about a third, with only the
  shrub and thicket classes.
* **A still title view.** The helicopter-style flight is gone. The title now holds one view from a bushy slope above
  Lake Jindabyne in late-afternoon light. The camera does not move; trees and grass sway, the water ripples, boats
  cross and birds wheel over the lake (`World.menuFlyFrame`, pose in `MENU_POSE`).

## 2.6.0, 29 November 2026: farmland and a live title screen

The rules are unchanged. Everything here is display only.

* **Farms around Jindabyne.** 22 grazing and mixed farms with 362 fenced paddocks on the open, gentle pasture
  country where the satellite shows paddocks: the Monaro east of the lake, the Barry Way and Thredbo valley to the
  south, and the foreshore country west of the lake, kept clear of the town, the villages and every development
  site. Each farm's land is cut into paddocks on a slightly irregular grid lined up with its road
  (`src/geo/farms.js`).
* **Crops that look worked.** Wheat, barley, oats, canola, lucerne, ploughed fallow, cut hay and stubble, drawn
  exactly on the terrain with drill rows, sprayer tramlines, headlands, raked windrows, header passes and furrows.
  Their colours follow the season (green through winter, canola flowering yellow in spring, gold at harvest, then
  stubble). Close up the 3D grass grows as the crop: tall cereal, canola with yellow heads, short lucerne, straw.
  Trees, rocks and wild herds keep out of the crops and yards.
* **Farm buildings and life.** Homesteads (a new Meshy weatherboard homestead with a verandah), hay sheds stacked
  with round bales, machinery sheds, woolsheds with sheep yards, cattle yards with loading ramps, silos, tanks, farm
  utes, gravel yards and tracks, and pine windbreaks. Out in the paddocks: star-picket and wire fences with timber
  strainers, about 70 turkey-nest dams with earth banks, 39 windmills whose fans turn in the wind, round bales in the
  hay paddocks, big old shade gums and bleached dead gums (from Will's Kurrajong Downs models), mobs of cattle and
  merino sheep that graze inside their fences, a few emus, and tractors working the fallow in long passes with dust
  behind them (`src/render/farms.js`). Fences, bales, yards and moving stock are only drawn for farms near the camera.
* **A live title screen.** The title now glides low over Lake Jindabyne on a loop around the lake, past boats and
  their wakes, with flocks of birds crossing ahead, looking along the shore at the town, the Snowy Mountains and up
  the lake, from a misty golden morning to dusk. Building work is under way on three lots in the distance: an
  apartment block going up in concrete at East Jindabyne Point with a tower crane slewing loads, houses at every
  stage on the Mountainside estate with a truck crane and an excavator digging, and two chalets in timber frame
  with a second crane on Tyrolean Ridge. Trucks run between the sites and the road, and the cranes' warning lights
  blink at dusk. The sites are only shown on the title screen (`src/render/construction.js`, `World.menuFlyFrame`).

## 2.5.0, 29 November 2026: sharp ground, Mountainside and a main street

The rules are unchanged apart from where Mountainside sits (below). All 17 tests pass, including the V1 baseline
fingerprint, which keeps the V1 position of Harry's Hill.

* **The land is sharp close up.** The 10 m satellite image used to smear into one blur at medium and close zoom.
  Each 10 m pixel now gets a material mix (pasture, snow-grass tussock, bare earth, granite, forest floor, lawn, lake
  shore) worked out from its colour, the WorldCover class and the slope. Will's six seamless ground textures are
  blended by height, so the edges between grass, earth and rock are crisp and ragged, with a little relief shading.
  The satellite still sets the large-scale colour, so every field keeps its real colour (`src/render/ground.js`,
  `tools/prep_ground.py`, `assets/ground/`).
* **Real 3D grass.** Up to 180,000 tufts of curved, wind-blown blades near the camera on Medium and High: short green
  pasture in the paddocks and tall straw tussock on the hills, coloured from the image under them. Nothing grows on
  roads, buildings, forest floor, bare ground or water. Lone paddock trees and shrubs stand where the image shows
  them, instead of dark smudges (`src/render/grass.js`, `buildPaddockTrees` in `trees.js`).
* **Mountainside, a 75-lot extension of the town.** Harry's Hill is now *Mountainside, Stage 1*: 8 lots off Barry
  Way beside Snowy Mountains Grammar, where the real Mountainside estate is. Stages 2 to 4 (a new site, 67 lots)
  run further up the slope. The estate has its own street plan (Mountainside Drive and five side streets), and houses
  go on its surveyed lots. Once a stage is bought, its streets go in with kerbs, footpaths and street lights, empty
  lots show as cleared pads with survey pegs, built lots get driveways, fences and letterboxes, and a stone entry wall
  stands at Barry Way (`src/geo/estate.js`, `src/render/estate.js`).
* **A clear town centre.** Snowy River Avenue and the top of Thredbo Terrace are now a real main street: a wide
  carriageway with parallel parking and parked cars, kerbs, paved footpaths up to the shopfronts, continuous awnings
  with painted fascias and shop signs (the names are made up), street trees, benches, banner poles, zebra crossings and
  a small paved square with a shelter. Labels mark the town centre, the avenue and the estate
  (`src/geo/towncentre.js`, `src/render/mainstreet.js`).

## 2.4.0, 29 November 2026: a town and a forest in three dimensions

No simulation changes (all 17 tests pass, including the V1 baseline fingerprint). Display only.

* **Real 3D trees everywhere there is tree cover.** About 765,000 trees on the map, placed from ESA WorldCover tree
  cover and graded by elevation (tall eucalypts in the valleys, twisted snow gums higher up, shrubs, and garden trees
  around houses), plus about 100,000 more in the band around the map. Close up each tree has a trunk, limbs and leafy
  crowns that sway in the wind; further out they turn into simpler shapes and then into a canopy, so the whole forest
  costs a few draw calls (`src/render/scatter.js`, `src/render/trees.js`).
* **3D granite.** About 69,000 boulders: tors on the knolls, scree on steep faces, boulders on bare and alpine ground
  and stones along the lake shore (`src/render/rocks.js`).
* **Every building in town rebuilt in detail.** All 4,346 real (OSM) building footprints now have proper walls, eaves,
  gable, hip and skillion roofs, L-shaped plans, chimneys and flues, decks with balustrades on the downhill side,
  carports, garages, solar panels on north-facing roofs, rainwater tanks, fences, driveways and wheelie bins. Walls and
  roofs are drawn by procedural shaders: weatherboard, brick, render, timber, corrugated iron, Colorbond and tiles,
  with framed windows, doors and garage doors. After dark windows light up unevenly, like a real street. About 1,500
  parked cars and 1,600 street lights with pools of light. The player's own buildings use the same detail
  (`src/render/town.js`, `archgeo.js`, `materials.js`, `cars.js`).
* **Moving traffic.** Up to 240 cars, 4WDs with roof racks, utes and delivery trucks drive the real roads on the left,
  at about the speed limit for each road, following the slope, with headlights and tail lights at night
  (`src/render/traffic.js`).
* **Roads are visible.** The road surface had been facing downwards since V2.0 and was never drawn. It now has
  asphalt grain, edge lines, a dashed centre line on main roads, and gravel on tracks. Houses, trees and rocks keep
  off the roads and out of each other (`src/render/groundmask.js`).
* **No abrupt edge.** Between the 10 m map and the coarse surround there is now a 10 km band of sharper landscape
  (20 m Sentinel-2, 90 m elevation, with 3D trees and its own lakes), and the last 900 m of the map blends into it, so
  the edge of the playable area fades out gradually instead of dropping into blurry, blocky country
  (`tools/prep_band.py`, `src/data/band.js`, about 1.7 MB).
* **A better beach.** The lake's draw-down shore is now pale granite sand and gravel with a darker wet band at the
  waterline and pebbly texture close up; the shallows are a clear green-blue that deepens away from the shore with a
  soft lapping line; the lawns and paddocks in town have dry and damp patches instead of one flat green, and the pale halo the satellite
  image's roofs left around every street is gone.
* Old placeholder tussock cones, white rock blobs and the box cars are gone.
* New screenshot harness `tests/e2e/detail_shots.cjs` (close views of town, forest, edge, shore and night).

## 2.3.0, 28 November 2026: a landscape worth looking at

No simulation changes (all 17 tests pass, including the V1 baseline fingerprint). Display only.

* **Less patchy land.** The satellite image is now colour graded when it is prepared (`tools/imgrade.py`): the big
  brightness jumps between dark eucalypt forest and sunburnt March pasture are evened out over a ~400 m neighbourhood
  while roads, houses and tree texture are kept, the orange of the cured grass is softened and the shadows lifted.
  The terrain shader no longer multiplies two large, blotchy noise layers over the image (they added patchiness of
  their own). Instead it adds close-up texture by land cover (clumped canopy in forest, fine grain in grass, granite
  on steep faces) that fades in near the camera, and soft valley shading from the DEM (gullies and hollows slightly
  darker, ridges slightly lighter).
* **No more white edges.** The map is now surrounded by the real landscape: 90 × 90 km of Copernicus elevation and
  Sentinel-2 colour from the same March 2024 pass (`tools/prep_region.py`, `src/data/region.js`, about 1.2 MB), drawn
  as rings that start exactly on the map's edge, out to about 35 km (the Main Range and Kosciuszko on the western
  horizon), then fading into haze. The old dark base box is gone. The distance haze is now blue-grey by day and warm
  at sunrise and sunset, and the lowest part of the sky melts into exactly the same colour, so the hills fade into the
  horizon instead of stopping against a white band. Fog distance now grows with camera height.
* **A living title screen.** The menu opens on the painted dawn and then dissolves into a live flyover of the real
  landscape: a slow, wide orbit of the lake with the light running from a misty golden morning through midday to dusk
  with the first lit windows, every three minutes. The menu column keeps its dark backing so it stays readable. Going
  back to a game restores its camera and light exactly; starting a game glides from the flyover into the start view.
  With *Reduce motion* on, the painted dawn stays and the camera does not move.
* New screenshot harness `tests/e2e/terrain_shots.cjs` (title screen at chosen times, six terrain views).

## 2.2.1, 28 November 2026: steadier water, painted portraits everywhere

No simulation changes (all 17 tests pass, including the V1 baseline fingerprint).

* **Water no longer flashes when the camera moves.** The lake's ripple texture had no mipmaps and used nearest-pixel
  sampling, so from any distance the tiny ripples aliased into a sparkling pattern that changed with every small
  camera movement. It now uses mipmaps and anisotropic filtering (the shoreline mask too). The camera's near clip
  plane also moves out as the camera rises (4 m to 150 m), which gives the depth buffer about 35 times more
  precision at normal viewing heights, so the lake surface no longer fights with the lakebed 0.6 m below it.
  Measured with `tests/e2e/water_flicker.cjs`: lake pixels that change when the camera is nudged by 35 cm fell from
  3.4% / 1.6% / 2.2% to 2.0% / 0.2% / 0.6% in the three widest views.
* **Painted portraits in every mood.** Characters now always show their painted portrait, at every size and in every
  place (dialogue, Rhys card, speech bubbles, toasts, board views, icons). This replaces the earlier rule that only
  the neutral mood was painted. A mood now shows as a thin tinted ring around the portrait (gold for upbeat, blue
  for thoughtful, amber for worried, red for alarmed) and in the hover title. The procedural faces remain only as a
  fallback for a character with no painting.

## 2.2.0, 28 November 2026: High Country Mutual balance

The only deliberate change to the simulation since V1. It affects High Country Mutual and nothing else:
development, the other insurers, the player's own property insurance and the catastrophe model are unchanged.

**Why.** Reinsurance took about 77% of the Mutual's premium (65–100% across test runs), so the Mutual lost money in
an average year whatever the player did, and every extra home made it worse. In the chapter 13 insurance crisis it
took on about 2,500 homes overnight and went insolvent at every setting tried, so chapter 13 could not be won. Full
analysis: `mutual-reinsurance-balance.md` in the project's proposals folder.

* **Cheaper reinsurance** (`priceTower()` in `src/sim/cat.js`). The reinsurer's load falls from 1.2 + 0.15 × layer to
  1.1 + 0.1 × layer, and the minimum rate on line from 2.0% / 1.1% / 0.7% / 0.5% to 1.2% / 0.6% / 0.4% / 0.3% of the
  layer. The V1 values are kept as `V1_REINS`. Reinsurance now takes about 45–75% of premium before the crisis.
  At ×1.25 the Mutual roughly breaks even in an average year; at the default ×1.1 it loses a little.
* **A capacity limit** (`mutualCapacity()` in `src/sim/insurance.js`). The Mutual turns away new homes once taking
  more would push its projected solvency at the next 1 July renewal below 130%. Existing customers always renew. The
  projection uses the capital requirement and reinsurance cost per dollar of premium measured at the last binding
  (cautious defaults before the first one) and assumes an average year breaks even, so the part of next July's
  reinsurance bill not yet covered by premium still to come is set aside. The player can move the
  limit between 110% and 200% on the Pricing tab. The Overview tab shows whether the Mutual is accepting new
  customers, the price preview shows homes turned away, and Kristine warns once when the Mutual is full.
* **Jon's pricing hint.** Below ×1.25 on the Pricing tab, Jon reminds the player that reinsurance takes well over
  half of every premium dollar.
* **Chapter 13 goal.** "Protection gap below 12%" becomes "below 20%", or 3 points above the gap just before the
  crisis if that was already higher. V1's 12% was below the pre-crisis gap in most games. It now also needs nine
  months of renewals since the crisis (otherwise it was met on day one, before households had been dropped), a
  reinsurance binding since the crisis, and a projected solvency of at least 120% (shown on the Mutual's Overview as
  "Solvency forecast for next 1 July"). The Act IV milestone uses the same gap target.
* **V1 baseline test.** The Mutual's numbers now differ from V1 on purpose. `tests/fingerprint.mjs` switches the
  capacity limit off (`capLimit = 0`), which restores V1's rules for that run; the fingerprint never prices
  reinsurance, so the cheaper pricing does not enter it. Seeds 11, 23 and 2027 still match V1 exactly, which proves
  nothing outside the Mutual moved. `tests/mutual_balance.test.mjs` checks the deliberate differences.

## 2.1.0, 28 November 2026: campaign validation and the art pack

### Fixes found by playing Act V and Legacy
* **Blocker:** the bank refused any loss-making project before chapter 15, even one paid entirely from the company's
  own cash. Worker housing loses money on every site at every date in the model (it pays its way in rent, not in
  book profit), so the Community Builder landmark (120 worker beds) could not be built in Act V. Hill Top
  Panorama houses also lose money in small stages until the late 2030s. The bank now refuses only plans that borrow;
  a plan with a 100% equity share goes ahead, and the toast and chapter 14 hint say so. No simulation maths changed.
* The Act V summary said "Next: Act Epilogue". It now says "Next: Your Legacy, free play to 2050".
* Yes/no milestones showed "Not yet / Passed". They now show only "Not yet".
* The 2050 epilogue said "You set out to be the Mountainside Dynasty". Reworded.

### Art pack (approved concepts, 28 November 2026)
* Twelve painted neutral portraits replace the procedural face when a character is neutral. Every other mood keeps
  its procedural expression. Icons under 40 px use a tighter head crop.
* Flood, storm and landslip illustrations on the matching loss reports only, each with a caption saying it is an
  illustration, not the event. Heavy rain shows flood or landslip, whichever did more damage in that event
  (`strike()` now also records damage by cause; no result changes). Hail and wind use the storm scene. The fire
  painting stays fire-only.
* `tools/prep_art.py` converts the PNG sources to the shipped WebP files.

### Story (from the art direction and story handoff, checked against existing dialogue)
* The 2050 epilogue adds "Your record": projects and dwellings, worker beds, what was built at Hill Top, the Act IV
  route, the Mutual, retrofits, gifts to the regional fund, catastrophes and the uninsured share, and debt. All
  from tracked state.
* Act IV briefing: Roxanne and Harry frame the route choice in one line each.
* Flood and landslip reports: one line from Liam on why water collected or the hill gave way.
* Not added, because the game already says it: the draft lines restating the illustration caption, Tim's
  walk-through of the report order (the report shows it), and the Act IV lines on Mutual capital and reinsurance
  (the route-choice screen and chapter 12 already cover them).

## 2.0.0 (Mountainside), 28 November 2026

### Campaign and goals
* Five acts plus Legacy:
  * I *The First Million*;
  * II *The Alpine Boom*;
  * III *The Mountain Burns*;
  * IV *The Protection Gap*;
  * V *The Last Frontier*;
  * Legacy, which runs to 2050.
* Each act has a painted briefing, milestones with progress bars, a reward and an act summary. An act ends only when
  its milestones are met.
* Act I milestones:
  * finish and sell or let a project;
  * reach $1m of profit, counting profit made and profit expected on projects under way;
  * keep loans in good standing and cash above zero.
* Act rewards change real parameters:
  * Act I: loan rate −0.25%;
  * Act II: sales demand +10% for a year;
  * Act IV: reinsurance −10%.
* Act IV starts with a board decision. Found the Mutual (chapters 11 to 13), or take the new route, *A Safer
  Mountain*: fund the regional resilience fund, retrofit 300 homes on the bush edge and keep all your own properties insured through the crisis. (Tested: retrofits lower premiums for the homes they touch but do not by themselves undo an insurer withdrawing, so this route does not promise a smaller protection gap.)
* Act V's landmark depends on your ambition:
  * Property Magnate: 30 dwellings at Hill Top;
  * Insurance Titan: 800 Mutual policies at 150% solvency;
  * Community Builder: 120 worker beds;
  * Resilience Architect: 300 retrofits.
  * Act V also requires passing the board stress test.
* Five ambitions with published targets:
  * Property Magnate;
  * Insurance Titan;
  * Community Builder;
  * Resilience Architect;
  * Mountainside Dynasty (all four at 75% or better).
* You choose an ambition at the start and can change it in HQ. The sandbox can use one too.
* A 2050 epilogue judges the record against the chosen ambition.
* Company failure:
  * Running short of cash is survivable, with the existing warning.
  * Six months overdrawn while owing more than you own ends the company, on a failure screen with options.

### Company
* Headquarters, with six tabs:
  * Portfolio: projects with cost and profit, holdings and the land bank;
  * Funding: loans, plus gifts to the regional fund;
  * Insurance: cover by insurer, and an "insure everything" button;
  * Risk: the stress test, the catastrophe history and modelled exposure;
  * Board;
  * Ambition.
* Annual review every January: the year's figures against last year, what happened, progress on your ambition, and
  the advisers' views.
* One board resolution a year. Each has real, money-conserving effects. The options are:
  * hold cash;
  * a marketing campaign;
  * a dividend, which lowers the loan rate for a year;
  * a regional resilience fund contribution;
  * recapitalising the Mutual.
* Each director takes a position computed from the live numbers.
* In the planner, Harry, Leila, Liam and Roxanne each take a position on the plan in front of you.

### The world
* *The Alpine Chronicle*: a monthly fictional paper generated from events, with an archive of 60 editions. It
  covers:
  * catastrophes, with damage and uninsured shares;
  * completions, land deals and planning;
  * insurer withdrawal, the Mutual and retrofits;
  * snow seasons, rates, rents and the protection gap.
* Catastrophes:
  * a warning banner, with a shortcut to our cover;
  * the fire spread animation;
  * a full loss report.
* The bushfire aftermath painting appears only for fires, captioned as an illustration.

### Look and sound
* New visual identity:
  * the brief's palette;
  * Cormorant Garamond headings with tabular Inter figures;
  * glass chrome over the map, parchment for documents.
* New main menu on the dawn painting, with the tagline, a one-sentence goal, Continue, New Campaign, Sandbox,
  Scenarios, Load game, Settings, How to play and Credits.
* A persistent objective tracker shows the act, the current step, the milestones and your ambition. It can be
  collapsed.
* Rhys's card is now compact, with a *More…* toggle.
* A season indicator in the top bar.
* Buildings rebuilt:
  * eight types with seeded variants (materials, roof forms, decks, carports, awnings, pools, solar);
  * a driveway, fence, garden and a parked car;
  * visible mitigation: cleared defensible space, tanks, raised floors, retaining walls, drainage swales and
    impact-rated roofs;
  * seven construction stages: surveyed lot, earthworks with an excavator, slab, frame, roof (with a crane on
    multi-storey jobs), lock-up with wrap and scaffold, then finished;
  * damaged buildings scaffolded and tarped until repaired;
  * windows that light up at night.
  * Each building is merged into one mesh per material.
* A property catalogue with pictures rendered from the game's own models.
* Camera presets: whole lake, town, selected site, close-up. Any drag cancels a move.
* Light presets: planning daylight, living light, dawn, dusk, night.
* Winter and autumn mist. A darker, properly lit night.
* Procedural audio:
  * music that shifts between calm, winter, tension and menu moods, with a fanfare for milestones;
  * wind, lake water, birds and building-site sounds;
  * fire crackle;
  * separate master, music, ambience and effects volumes, and a mute.

### Saves and settings
* V2 saves use the `msv2-save-` namespace and V2 settings use `msv2-settings`. V1 saves are left untouched and can be
  opened as a copy.
* A save file from V1 loads with neutral V2 defaults (`migrateV2`).
* Reduced motion now also stops the menu pan. Large and extra-large text are unchanged from V1.
* New keyboard shortcuts: B for headquarters, N for the Chronicle, V for camera views.

### Unchanged on purpose
* All economic, development, catastrophe, insurance and reinsurance calculations. The baseline test passes for
  seeds 11, 23 and 2027.

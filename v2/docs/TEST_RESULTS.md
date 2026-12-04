# Test results

## Mountainside 2.2 (High Country Mutual balance), run 28 November 2026

### Simulation (`npm test`)
17 of 17 pass. The V1 baseline fingerprint (seeds 11, 23 and 2027) still matches V1 exactly. It now runs with the
Mutual's capacity limit switched off, because the Mutual's numbers differ from V1 on purpose; it never prices
reinsurance, so the cheaper pricing does not enter it. Three new tests in `tests/mutual_balance.test.mjs`: the
reinsurer's margin is under 60% of V1's for the same tower, while prices stay above expected losses; a capped
Mutual holds fewer homes than an uncapped one, stays within its capacity and still renews its customers; and the
chapter 13 gap target, which can no longer be met on the day the crisis starts.

### Chapter 13, headless (`$8m` founding capital, Kristine's tower bound every 1 July, crisis about 13 months in)
The goal check is the game's own (`gapMet()`): gap below target, nine months since the crisis, reinsurance bound
since the crisis, projected solvency at least 120%. "Active play" is ×1.25 prices, 90% risk-based, 2,500 retrofits
with the regional fund paying 20%, a 40% subsidy and $8m more capital.

| | Before the change | After |
|---|---|---|
| Active play | 0 of 4 seeds (3, 7, 9, 11), two strategies each, met even the old 12% goal. Solvency at the first post-crisis binding 33–108%, then near zero: the Mutual absorbed the dropped homes and could not pay for reinsurance | 5 of 6 seeds met it: seeds 3 and 9 about 10 months after the crisis, 11 and 7 after 2.6–2.8 years, and 42 (gap already 24% before the crisis, target 28%) after 10 months. Seed 23, hit by catastrophes, did not |
| Doing nothing after the crisis (×1.1) | Insolvent by the second July (seed 7) | Not met in any of 6 seeds (gap 26–44%): the chapter needs the tools |
| Reinsurance as a share of premium, before the crisis | 65–88% (proposal's runs) | 43–76% (3 seeds, 5 years, no crisis) |

Trade-off, as the proposal expected: with the cap, the gap after the crisis is higher (16–30% at the end of the
active-play runs, against 10–14% when an uncapped Mutual absorbed everyone and went bust). Solvency still drifts
down in the second and third years after the crisis if prices are left alone, because reinsurance stays dear; the
player has to keep pricing. Analysis scripts: `mutual-balance-analysis/` next to the proposal in the project files.

## Mountainside 2.1 (campaign validation and art pack), run 28 November 2026

Headless Chromium with software WebGL (SwiftShader), as before. Screenshots in `screenshots/` (`m01`–`m08`).

### Simulation (`npm test`)
13 of 13 pass, including the V1 baseline fingerprint (seeds 11, 23 and 2027 match V1 exactly) and a new test that
each heavy-rain event picks the flood or landslip illustration by its own damage, and that the new damage-by-cause
record adds up to the gross loss.

### Act V and Legacy (`tests/e2e/v2_act5_legacy.cjs`, about 35 minutes)
Played from a chapter 14 jump with the Property Magnate ambition, seed 7. The jump gives $14.3m; the script adds
$30m of "earlier profits" to stand in for a company that has grown through Acts I to IV.
* Act V briefing, tracker, landmark "Complete 30 dwellings at Hill Top Panorama" and the board stress test shown.
* 30 houses at Hill Top on 40% equity: the bank refuses (the plan loses $1.0m). The same plan at 100% equity has no
  finance cost, shows a $0.4m profit and is lodged.
* Built and insured by 2029: landmark ✓, stress test ✓, Act V summary, then the Legacy briefing and chapter 15.
* Save and load in Legacy: identical state.
* Played month by month to 2050 (18 annual reviews and 25 catastrophe loss reports): the epilogue
  appeared in January 2050. No annual review after that. The game keeps running after "Keep playing".
* The landmark follows each ambition: Titan 800 policies at 150% solvency, Community 120 worker beds,
  Resilience 300 retrofits, Dynasty uses Hill Top.
* `tests/e2e/v2_epilogue.cjs` repeats the short version and moves the clock to late 2049 to read the epilogue
  text and take the screenshot.

### Art (`tests/e2e/v2_art.cjs`)
* All 12 painted portraits load at 92, 56, 48, 30 and 22 px; faces stay recognisable at 22 px with the head crop.
  Other moods still show the procedural expression.
* Real library events struck in the game: heavy rain gave both the flood and the landslip report depending on
  which did more damage; hail and wind gave the storm report. Every report shows its caption and the simulated
  figures on solid panels, readable over the picture.

### Fixed in this round
* Loss-making plans could not be built before chapter 15 even with no loan. This blocked worker housing (it never
  shows a book profit in the model) and so the Community Builder landmark.
* A fire animation still running when a new game started or a save loaded threw an error (`scorch` was null).
* "Next: Act Epilogue" on the Act V summary; "Not yet / Passed" on yes/no milestones; Dynasty epilogue wording.

### Still not verified, or known
* Acts I to IV were not replayed end to end in this round; the earlier `v2_campaign.cjs` results stand. The
  chapter 13 Mutual goal was unwinnable after the insurance crisis; fixed in 2.2 (see above).
* Insurance Titan targets and the Titan landmark were not reached in play.
* Hill Top houses lose money in small stages until the late 2030s, so the Magnate landmark is costly in an early
  Act V. Paying from our own cash works; this is by design ("a long way from the water main"), but play-test it.
* On the Resilience route the Act IV goal already requires 300 retrofits, so the Resilience landmark is met as
  soon as Act V starts.
* After a chapter jump the Magnate net-assets target is 20 times the jump's starting money ($286m in the test),
  so the 2050 verdict after a jump is harsher than in a full campaign.
* Painted neutral portraits and procedural moods are different styles, so a character's look changes between
  lines (as asked: moods stay procedural until an expression approach is approved).
* Build size: 13.0 MB (was 11.9 MB). Art adds 1.1 MB.

---

## Mountainside V2 (2.0.0), run 28 November 2026

All browser runs use headless Chromium with software WebGL (SwiftShader). That is far slower than any Mac GPU, so
frame times below compare settings and versions; they are not the speed you will see in Chrome on a Mac.

### Simulation (`npm test`)
12 of 12 pass. This includes the baseline test, which replays seeds 11, 23 and 2027 and checks the economic,
development, catastrophe, insurance and reinsurance results match V1 exactly. No V2 change altered the maths.

### Browser tests (`tests/e2e/`, 0 console or page errors in every run)
| Script | What it plays |
|---|---|
| `v2_slice.cjs` | Main menu, ambition picker, Act I briefing, tracker, HQ tabs, catalogue, Chronicle, annual review and a board resolution, chapter 9 fire with the loss report and aftermath art (fire only). |
| `v2_campaign.cjs` | A full Act I from the menu: buy, plan, Liam, Alex, cover, lodge, helicopter, fire map, build and sell, Leila's feasibility, a second project above 12%. Act I summary and Act II briefing appear; save and load give an identical state. Then Act III to IV from a chapter jump: the fire, Tim's claims report, Act III summary, Act IV briefing, the route choice, founding the Mutual. |
| `buildings.cjs` | Eight building types, seven construction stages, night lighting with lit windows, dusk town view. |
| `perf.cjs` | Frame time and draw calls early on and with 210 extra finished buildings. |

### Performance (software WebGL, 1280×800)
| Quality | Early game | With 210 extra buildings | Draw calls (early / late) |
|---|---|---|---|
| Low | 883 ms per frame | 905 ms | 19 / 1,405 |
| High | 3,491 ms | 3,705 ms | 20 / 1,406 |

V2.3 (surrounding landscape, new terrain shader), measured back to back with the V2.2.1 build on the same machine:
low 1,426 / 1,422 ms (V2.2.1: 1,608 / 1,641 ms), high 5,034 / 5,275 ms (V2.2.1: 5,352 / 5,446 ms). The surrounding
landscape adds about 33k triangles on low and 170k on high; frame time did not get worse (differences are within
the noise of software rendering). Water flicker check (`water_flicker.cjs high`): worst lakebed-through 0.17%, lake
pixels changed by a 35 cm nudge 2.0% / 0.2% / 0.6% / 0.1% / 0.2%, the same as V2.2.1.

V2.4 (3D trees, rocks, detailed town, traffic, near band), measured back to back with the V2.3 build in the same
session. Early / with 210 extra buildings:

| Quality | V2.3 | V2.4 | Triangles V2.3 → V2.4 | Draw calls early V2.3 → V2.4 |
|---|---|---|---|---|
| Low | 891 / 945 ms | 1,064 / 1,091 ms | 1.39m → 1.28m | 19 → 130 |
| High | 3,654 / 3,354 ms | 5,535 / 6,241 ms | 6.0m → 8.5m | 20 → 174 |

Software rendering runs every vertex shader on the CPU, so the instanced forest (about 765,000 trees, each choosing
its own level of detail in the vertex shader) costs far more here than on a real GPU; script time per frame (tree
gathering, town, traffic) is under 1 ms. A first version drew 13.5m triangles on High; the mid-distance trees were
simplified and handed to the far shapes sooner, which cut it to 8.5m. Late-game draw calls are unchanged (about
1,340–1,380, from the player's buildings). Not yet measured on a real Mac GPU: if High stutters, Medium draws about 60%
of the trees and rocks. Water flicker (`water_flicker.cjs high`): worst lakebed-through 0.21% (V2.3: 0.17%), within
the noise. Memory: about 290–340 MB JavaScript heap on High after load (V2.3: about 200 MB).

The terrain is most of the cost (1.4m triangles on low, 5.8m on high). 210 buildings add about 3–6% to frame time
and 100k triangles. Each building is one mesh per material, so a very large town reaches about 1,400 draw calls;
merging buildings by material across a whole site is the next optimisation if a Mac struggles late in a game.

### Fixes found by these runs
* Chapter 4 could stall: lodging the plans cleared the chosen cover before the "choose cover" step was ticked.
  Earlier steps now count as done once the plans are lodged (same for Leila's feasibility once a second project
  exists).
* The annual review showed falling debt in red. It is now green.
* Night lighting was too bright; it is now darker with lit windows.

### Not yet verified
* Acts V and Legacy were not played through in the browser tests.
* Insurance Titan targets are estimates; the balancing bot (`tools/bot.mjs`) does not run a Mutual.
* Audio was checked for errors only; it has not been listened to on real speakers.

---

## V1 results (27 November 2026)

## Simulation tests (`npm test`, Node test runner)

9 of 9 pass (about 10 s).

| # | Test | What it checks |
|---|------|----------------|
| 1 | Money conservation | Five simulated years with development, insurance, claims, the Mutual, reinsurance and council spending. The total across all seven accounts never changes and every account's ledger reconciles to its balance. |
| 2 | Development lifecycle | A project draws its loan, capitalises interest, completes, sells and repays the loan in full. |
| 3 | Claims follow policy terms | Paid = min(sum insured, loss − excess); excluded perils pay nothing. |
| 4 | No retroactive cover | A policy bound after an event does not pay for it. |
| 5 | Reinsurance | Layers respond per occurrence, reinstatements are used up, the cat bond triggers correctly. |
| 6 | Monte Carlo | Same seed gives identical results; results converge as years increase; buying the tower lowers the net 1-in-200 loss. |
| 7 | Pricing responds to risk | Mitigation lowers modelled loss and premium; a larger excess lowers premium. |
| 8 | Underwriting | Alex's decision changes with the plan (standard, loaded, declined). |
| 9 | Save and load | A saved game continues identically; a save from a newer version is refused with a clear message. |

## Browser play-through (Playwright, headless Chromium with software WebGL)

Software rendering runs at about one frame per second, so the scripts click buttons through the page rather than by mouse position. Screenshots are in `screenshots/`.

**Chapters 1 to 6** (`g01`–`g07`): intro dialogue, buy Harry's Hill, open the planner, ask Liam about three sites, Alex rates the plan "loaded", lodge, helicopter survey, bushfire overlay, build and sell a house by April 2028, Leila's feasibility, start a second project at Kalkite. 0 console errors.

**Chapters 9 to 13** (`h01`–`h07`): bushfire map, scripted Crackenback fire with animation and summary, Tim's claims report, found the Mutual, set pricing, run the catastrophe model, apply Kristine's recommended tower, bind it, reach chapter 13, save to slot 2 and reload. 0 console errors. After binding the tower the Mutual's solvency was 160% (515 policies). The scripted fire did $63m of damage across the region.

## Balance checks (scripted, not shipped)

- Mutual at 1.1× market price writes about 500 to 1,100 policies in its first year.
- Kristine's recommended tower (retain about 1-in-5, cover to about 1-in-250) on a 477-policy book: GWP $3.0m, expected annual loss $1.8m, reinsurance cost $2.5m, net 1-in-200 loss $4m. Solvency above 120% is reachable with the default $8m founding capital, but the Mutual then makes little or no underwriting profit in an average year. Holding more risk (1-in-10 retention) costs $2.1m and leaves a net 1-in-200 of $7m. This trade-off is deliberate, but the numbers may still be too harsh; see recommendations.

## Known limitations

- Performance was only measured in software rendering. A real GPU should run far faster, but it has not been checked on low-end laptops.
- No mobile or touch layout. The game expects a window at least about 1280 px wide.
- Chapters 7, 8, 10, 14 and 15 were reached by the chapter jump in the scripted runs rather than fully played through.
- Kalkite's default six-house design gives a 5% margin, under the 12% chapter target. Better designs exist (for example a rental scheme), so the chapter is winnable, but the default is not a hint.
- Fires that damage no buildings now show only a short message. Other zero-damage events already did.

## Recommendations

1. Play-test the Mutual's economics with a person: reinsurance may still eat too much of the premium for the chapter 13 goal to feel fair.
2. Run on real hardware with the browser's performance panel to tune the default quality setting.
3. Add a full scripted run of chapters 7 to 15, not only jumps.
4. Add real cadastre and zoning layers if a licence allows (see `DATA_SOURCES.md`).

## Update, 27 November 2026 (goal, score, explanations, portraits, graphics)

- Simulation tests: 9 of 9 pass after the changes.
- Chapters 1 to 6 and 9 to 13 replayed in the browser: 0 console errors. Mutual solvency after binding Kristine's tower: 161%.
- New help features checked in the browser (`k01`–`k07`): Rhys's goal explanation in chapter 1, the score button and goal screen, the report card, the screen tour, the Jargon buster, automatic jargon links in the site panel, and hover tooltips on the top-bar numbers. 0 console errors.
- Graphics checked at medium quality (`x1`–`x4`): satellite imagery, town close-up, ground cover. Software-rendered frame time is unchanged at about 0.8 s per frame (the test machine has no GPU), so the extra detail has not been measured on real hardware.
- File size rose from 7.5 MB to 8.7 MB because of the satellite image.

## Update, 4 December 2026 (2.9.0, the OzBot polish)

- Node tests: 35 of 35 pass (4 new in `tests/polish.test.mjs`: the goal banner's wording and meter, the snow line
  and seasons, the daily weather). The V1 baseline fingerprint is unchanged, and `ms-linked.js` and `ms-geo.js`
  build byte-identical to the hub's copies.
- Browser: `tests/e2e/v2_slice.cjs` on the one-file build, 0 errors. `tests/e2e/polish_framed.cjs` on the web
  build: standalone the radio is Alpine Country with all five tracks served beside the page; framed by a page
  that owns the OzBot radio, the widget is that radio and the game configures no stations and creates no audio
  elements. The goal banner, the season chip and the July snow line are checked there too.
- Renderer cost and loading, high quality, 1440 x 900, software WebGL (`tests/e2e/polish_perf.cjs`, web build
  served over http; use the numbers to compare, not as real speed):

  | | Before (2.8) | After (2.9) |
  |---|---|---|
  | Title view: draw calls / triangles | 288 / 25.94 M | 289 / 23.77 M |
  | Town view: draw calls / triangles | 249 / 11.15 M | 251 / 9.14 M |
  | Whole-lake view: draw calls / triangles | 512 / 3.70 M | 514 / 2.96 M |
  | Textures / shader programs (town) | 33 / 59 | 34 / 61 |
  | Seconds per frame: title / town / lake | 6.33 / 3.36 / 2.14 | 6.31 / 3.32 / 2.24 |
  | First frame drawn / second frame drawn | 6.2-6.6 s / 8.5-9.3 s | 6.2-6.5 s / 8.4-8.9 s |

  The extra draw calls are the creeks (one mesh); nothing is added per building. The building textures are one
  array of 7 x 512 px layers (about 9 MB on the GPU with mipmaps) shared by the three building materials. The
  ground still uses its one texture array. Fewer triangles come from the far trees.
- Tried and dropped: building the catastrophe library while the landscape is built. The game said "ready" 2.8 s
  sooner, but the first complete picture came 4.4 s later in software rendering.
- Not measured: a real GPU, and the live site's download time (the page now also fetches 0.6 MB of building
  textures after the first frames, and music only when the radio plays).

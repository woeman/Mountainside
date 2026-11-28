# Feature status

✓ complete and tested · ◐ working but simplified · ○ not implemented

## Core loop
| Feature | Status | Notes |
|---|---|---|
| Real Jindabyne terrain in 3D (Copernicus DEM, ESA land cover, OSM roads and 4,593 building footprints, lake) | ✓ | 584 × 729 grid at 30 m |
| Site inspection with real slope, aspect, views, drainage, distances | ✓ | |
| Buying land, development planner (type, number, standard, mitigation, tenure, equity) | ✓ | |
| Liam's engineering, Ollie's estimate, Leila's feasibility and sensitivities | ✓ | |
| Alex's underwriting (seven outcomes) and cover choice with excess | ✓ | |
| Construction over time with stages, delays, overruns, capitalised interest | ✓ | |
| Sales, pre-sales, price cuts, held rentals and holiday lets, loans and covenants | ✓ | |
| Catastrophes: bushfire spread on real terrain, flood and landslip, hail, wind | ✓ | Fire front animated in 3D |
| Tim's claims report applying excess, sum insured and exclusions | ✓ | Cover judged on the day of the event; no new cover during fire warnings |
| Regional insurance market of ~3,600 homes, three insurers, protection gap | ✓ | |
| High Country Mutual: pricing dials, subsidy, adverse selection preview | ✓ | |
| Reinsurance tower (retention, layers, reinstatements, cat bond), 1 July renewal | ✓ | |
| Monte Carlo (20,000 years, OEP/AEP, convergence) in a Web Worker | ✓ | Main-thread fallback with 6,000 years |
| Solvency, regulator warnings, insolvency and wind-up | ✓ | |
| Regional economy: tourism, ski seasons, workers, rents, prices, labour, costs | ◐ | Aggregate model |
| Regional fund: grants, subsidies, bushfire retrofit programme | ◐ | |
| Separate accounts with reconciliation | ✓ | Tested |

## Guidance and story
| Feature | Status | Notes |
|---|---|---|
| Fifteen-chapter campaign with checked objectives | ✓ | Chapters 9 and 13 have scripted events (a fire, an insurance crisis) |
| Twelve characters with ten expressions each | ✓ | Procedural painted portraits in a semi-realistic style (soft lighting, textured hair and skin); still illustrations, not photographs |
| Rhys: three guidance modes switchable any time | ✓ | |
| Rhys's eleven permanent buttons | ✓ | "Do this for me" automates single-action steps; otherwise it shows where |
| Layered explanations (Rhys, expert, technical with live numbers) | ✓ | 54 glossary entries; click any "?" or dotted-underlined term |
| The goal explained | ✓ | Rhys explains it in chapter 1; "What's the point?" button, pause menu and How to Play |
| Jindabyne Score (0–100, grade A–E) in the top bar | ✓ | Business 35%, protected homes 25%, somewhere to live 20%, ready for disaster 20%; weights are design choices |
| Report card any time, yearly score message, final 2050 report card | ✓ | |
| Hover tooltips on every top-bar number; automatic jargon links in panels, dialogue and Rhys; searchable Jargon buster | ✓ | Can be turned off in settings (jargon: 0) |
| Guided tour of the screen | ✓ | From the goal screen or the pause menu |
| Dialogue scenes | ✓ | |

## Interface and presentation
| Feature | Status | Notes |
|---|---|---|
| Main menu with all eight entries | ✓ | |
| Scenarios (7) and chapter select; Advanced Sandbox settings | ✓ | |
| Saves: three slots, autosave, export/import, versioned | ✓ | |
| Settings: graphics, text size, reduced motion, camera speed, sound, autosave | ✓ | Graphics quality applies on reload |
| Keyboard controls | ✓ | |
| 13 analytical map overlays with legends, hover values and hatching | ✓ | Risk overlays don't rely on colour alone |
| Helicopter tours (lake circuit, site orbit, burnt area) and cockpit view | ✓ | |
| Real Sentinel-2 satellite imagery on the terrain, with close-up surface detail and steep-slope rock | ✓ | 10 m imagery from March 2024; adds about 1.2 MB |
| Close-up ground cover (tussocks, shrubs, rocks) coloured from the imagery; boats on the lake; more traffic | ✓ | Only drawn near the camera |
| Seasons: snow line, greener grass in winter and spring, burnt ground | ✓ | Blended over the imagery |
| Surrounding real landscape to the horizon, matched haze and sky (V2.3) | ✓ | 90 × 90 km, display only; adds about 1.2 MB |
| Live title-screen flyover with a dawn-to-dusk light cycle (V2.3) | ✓ | Static painting when *Reduce motion* is on |
| Traffic, weather particles, day–night cycle | ✓ | |
| Procedural sound | ◐ | Wind ambience and interface tones only, no music |
| Choosing your own site anywhere on the map | ◐ | Sandbox and chapter 15; zoning and national park not modelled |
| Achievements and scorecard | ✓ | 12 achievements |

## Not implemented
* Real cadastre, zoning or national park boundaries.
* Reinstatement premiums on reinsurance layers (reinstatements are free in the game).
* Multiplayer, voiced dialogue, music.
* Mobile-optimised layout beyond basic responsiveness (desktop is the target).

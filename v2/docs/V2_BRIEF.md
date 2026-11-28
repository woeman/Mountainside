# MOUNTAINSIDE V2 — Art, atmosphere and campaign overhaul

## Mandate
Act as a senior game director, Three.js technical artist, gameplay designer, UI/UX specialist and simulation engineer. Upgrade my existing `Mountainside v1.html` (internally titled High Stakes: Jindabyne) into a polished, immersive Australian alpine property development and insurance strategy game. Use the supplied artwork as the visual bible. Apply your own judgement and challenge my suggestions when there is a stronger solution. This is an implementation task: inspect the existing project, make the changes, run the game and test it, rather than merely returning a design proposal.

The desired experience is a commercially ambitious property tycoon, a geographically grounded miniature-world simulator, and a character-driven corporate drama. The player should feel the beauty of the mountain, the satisfaction of constructing a neighbourhood, the tension of committing capital and the consequences of underestimating risk. A gorgeous spreadsheet is not enough; an attractive simulation without a reason to keep playing is not enough either.

Working title: **MOUNTAINSIDE — Jindabyne**. Optional tagline: **Fortune favours the well insured.** Aim for the atmosphere of an Australian prestige television drama combined with an architectural diorama strategy game. Draw broad inspiration from the world-building of Anno, the geographical coherence of Cities: Skylines, atmospheric colour and lighting in Firewatch, and painterly narrative strategy games. Do not copy their assets, logos or interfaces.

## 1. Inspect and safeguard V1
- Identify original editable project sources if they exist; the provided HTML is a bundled, minified build containing embedded data and Three.js. Prefer original sources over directly editing generated/minified code. If only HTML exists, use a careful, incremental, documented approach to recover or isolate editable systems; retain the working V1 unchanged.
- Audit terrain, camera, building meshes, tree instancing, property and catastrophe state, pricing, finance, mutual, reinsurance, campaign chapters, objective checks, saves and UI. Record key dependencies and risks.
- Preserve real terrain coordinates, existing data attribution and the fictional nature of all property sites, modelled risks and insurers. Do not present game estimates as real hazard or insurance advice.
- Preserve the mathematical core: land acquisition, construction, cash flows, debt, rental/sale options, risk mitigation, hazard modelling, expected loss, insurance premiums, exclusions, insurer capital, claims and reinsurance. Changes to underlying assumptions must be intentional and documented. Keep seeded simulation randomness isolated from cosmetic randomness.
- Keep the original campaign, sandbox and scenario capabilities available. Existing saves should remain compatible if feasible; otherwise provide migration or a clear warning, and use a new save namespace for incompatible versions.
- Target a desktop browser, including macOS Chrome, with an ordinary laptop GPU. Retain the self-contained HTML delivery if feasible: embed optimized assets at build time, rather than relying on remote image URLs or a server. An editable project with local assets plus a standalone playable export is ideal.

## 2. Supplied artwork and how to use it
Artwork paths relative to this brief:

| File | Role | Implementation |
|---|---|---|
| `artwork/01_alpine_dawn.webp` | Primary visual identity | Main menu, opening chapter and dawn environment reference. Use a dark gradient where needed for legible menu text. |
| `artwork/02_boardroom_twilight.webp` | Headquarters | Strategic planning, annual board meetings, campaign briefings and capital decisions. Layer real HTML controls over the illustrated environment. |
| `artwork/03_alpine_dusk.webp` | Ambition and prosperity | Late-game milestone art, evening lighting reference, successful project completion and epilogue where appropriate. |
| `artwork/04_bushfire_aftermath.webp` | Consequences and catastrophe | Catastrophe report, disaster chapter transitions, emergency management and recovery screens. Only show when relevant to a simulated event. |

The images are intentionally fictional, painterly-realistic interpretations inspired by the region. They are not exact geographical surveys, satellite images or playable 3D assets. Do not flatten the existing interactive map into a static illustration or pretend the images are functional 3D models. Use them as cinematic screen backgrounds and as lighting, material and atmosphere references for genuine procedural geometry, textures and shaders. Do not paste them randomly into every panel or repeatedly interrupt play with full-screen art. Use context, restraint and consistent visual identity.

Create responsive image cropping, gradient masks and readable foreground elements. Use the local WebP files rather than external image requests. Do not stretch or distort the art. If further original assets are needed, define an asset manifest with filenames, dimensions, visual requirements and integration points; use cohesive placeholders or procedural assets until the final assets exist.

## 3. Artistic direction and world rendering
Create a premium architectural diorama: recognisable Australian snow gums, rolling Monaro hills, granite, weathered stone, native tussock grass, charcoal metal roofing, timber cladding, reflective lake water and layered atmospheric mountain views. Avoid generic European Alpine villages, oversaturated greens, plastic-looking buildings, cartoon icons and excessive bloom.

Palette (suggested, adjust to preserve contrast): eucalyptus #50654E; deep alpine forest #182B27; lake slate #52768A; sandstone #C8B28D; dry grass #BA9259; charcoal #202725; parchment #F0E8DA; warm brass #BD9959; emergency rust #AE4D35. Use restrained serif display headings and readable sans-serif financial data with tabular numerals. Keep colour semantics consistent; never make colour the sole indicator of risk.

Prioritize these improvements to the Three.js scene:
1. **Terrain:** retain the elevation mesh and geographic data. Add scale-aware variation and blended surface textures for pasture, woodland, bare rock, built areas and shorelines. Add small irregular details, without obscuring lot selection or hazard overlays. Avoid visibly repeating tiles.
2. **Lake:** replace or improve flat water with subtle animated ripples, shoreline transitions, reflected light or a performant approximation. Respect the real lake outline. Do not use costly reflections by default if performance suffers.
3. **Vegetation:** build several recognisable eucalyptus/snow-gum silhouettes with branching trunks and uneven canopies; add shrubs, ground cover and granite clusters. Use instanced meshes and distance-based levels of detail. Preserve the simulation's fuel/vegetation data separately from artistic decoration.
4. **Architecture:** upgrade the eight existing building categories (detached houses, townhouses, luxury chalets, worker accommodation, apartment buildings, ski lodges, boutique hotels and mixed-use shops) with different silhouettes, rooflines, windows, materials, entrances and context-appropriate details. Build several deterministic visual variants. Add driveways, decks, fences, retaining walls and landscaped lots where appropriate. Use existing property coordinates, dimensions and state; align buildings to slopes plausibly without changing financial outcomes.
5. **Construction:** visibly progress from marked lot to earthworks, slab, frames, roof, finishing and occupied building, driven by existing construction progress. Add scaffolding, equipment and workers or vehicles where affordable. Make site mitigation such as APZ, raised floors, access roads and retaining walls visible where practical.
6. **Lighting:** coherent sun position, warm dawn/dusk, cool shadows, atmospheric distance fog and balanced tone mapping. Add subtle window emissive materials at night. Do not hide the map at night; allow a clear daylight planning view.
7. **Seasons and weather:** change vegetation colour, ground moisture, atmosphere, cloud/fog, precipitation and snow by existing game state. Summer is dry and golden; autumn muted amber; winter cool and misty, with snow conditional on elevation/weather; spring renewed green. Avoid portraying Jindabyne itself as continuously deep in snow. Weather visuals should reflect simulation conditions without changing risk models accidentally.
8. **Camera:** add satisfying overview, site inspection and close development views. Smooth transitions, zoom limits, readable labels, cancelable camera moves, reduced-motion options. Keep the player's ability to freely inspect the map. A flyover is optional, not a forced recurring interruption.

Use performance budgets and profiling, not blanket high-cost rendering effects. Reuse materials and geometry, batch static elements, use instancing, cap pixel ratio and shadow resolution, and provide low/medium/high quality settings. Benchmark typical and dense late-game scenes on the available machine; report measured performance rather than inventing results.

## 4. Interface redesign
The playable map should dominate. Replace generic dashboard styling with a restrained alpine corporate identity. Use a compact top bar for cash, net assets, time, seasonal conditions and critical alerts; a navigation rail or bottom dock; a contextual property/finance panel; and a persistent objective tracker. Distinguish financial health, hazard severity and construction state at a glance. Avoid covering too much of the terrain with overlapping cards.

Main menu: cinematic image 01, clean typography, Continue, New Campaign, Sandbox, Scenarios, Settings. Explain in one short sentence what the player is trying to achieve. Keep credits and data sources accessible.

Headquarters: make image 02 an optional strategic hub accessible from the world map. Functional tabs for portfolio, funding, insurance, risk and board agenda. Annual review summarises financial results, community effects, claims and next objectives. All data must be connected to live game state, not hardcoded design-mockup numbers. Always provide a fast return to the map and avoid adding clicks to routine actions.

Site selection: distinguish available, owned, building, operating and damaged sites. Show land purchase price, planning constraints, expected return, funding needs and risk in a clear hierarchy. Allow a meaningful preview before committing money. Show a short plain-English explanation beside advanced technical figures; keep detailed modelling available on demand. Create a property catalogue with coherent illustrated or 3D preview cards; do not use the four supplied scenic images as substitutes for individual building renders.

Risk overlays should retain analytical accuracy and be easy to toggle: clear legends, proper labels, non-colour indicators where needed, obvious distinction between modeled hazard and an ongoing catastrophe. Add a map reset and unobstructed navigation.

## 5. Campaign: give me a genuine reason to play
The current game contains 15 campaign chapters and an open-ended final Jindabyne 2050 chapter. Retain useful chapter content and tutorials, but reorganise the main experience around a strategic ambition, concrete milestones, rising stakes and a final evaluation. Start in 2027; aim toward 2050. Proposed acts (flexible pacing, not arbitrary forced events):

- **Act I — The First Million:** acquire a site, assess feasibility and cover, fund and finish the first profitable development, collect proceeds or rent and service debt. Teach the loop through actions, not walls of text. Start with one obvious recommended site and a choice between a lower-risk and a more ambitious plan.
- **Act II — The Alpine Boom:** diversify into residential, tourism and/or worker accommodation; learn portfolio cash flow and funding constraints. Develop multiple sites, build reputation and deal with labour scarcity.
- **Act III — The Mountain Burns:** encounter catastrophe exposure, claims and recovery. Provide a solvable path even for players who mitigated risk effectively. Do not require careless decisions or fake losses to advance.
- **Act IV — The Protection Gap:** introduce advanced underwriting, insurer withdrawal and the mutual/reinsurance mechanics. Make building the mutual one possible strategic approach, not an obligation for every victory route. Explain capital, excess, exclusions and treaty layers in context.
- **Act V — The Last Frontier:** undertake a landmark project or fulfill an alternative strategic ambition, survive a financial/risk stress test and demonstrate long-term resilience.
- **2050 — Your Legacy:** final board review, achievements, town development record, choices and results; allow the player to continue in sandbox afterwards.

Each act needs an entry briefing, clearly visible objective, measurable state-based completion condition, progress indicators, unlocked systems, rewards and an exit summary. Avoid arbitrary forced purchases, redundant clicks, excessive waiting or instructions that cannot be completed because a site is locked. Objective completion should not depend on one obscure button or a specific random event. Make the first 5–10 minutes purposeful: first decision, purchase, feasibility, financing, build commencement and a visible sense of progression. Calibrate actual construction waiting and simulation speed with tests.

Implement several strategic victory paths using existing state where possible:
- Property Magnate: developer net assets, profitable completed projects and sustainable leverage. A possible stretch goal is $100m, subject to balancing.
- Insurance Titan: adequate mutual capital, meaningful policy portfolio, sustainable underwriting and catastrophe protection. Do not reward market share achieved through reckless underpricing.
- Community Builder: worker accommodation, housing affordability/stress and reduced protection gap.
- Resilience Architect: effective mitigation, coverage and financial survival through stress events.
- Mountainside Dynasty: exceptional performance across all four pillars.

Choose a recommended path at campaign start and allow changes when sensible. Implement a transparent scorecard with formulas and targets, not arbitrary numbers. Normalize indicators against attainable targets; account for differing scenarios and starting capital. All thresholds above are proposals, not immutable requirements. Use simulation runs and judgement to set realistic targets. Avoid unwinnable objectives, mutually contradictory requirements or scoring loopholes. Explain when a player is ahead or behind and why.

Use clear failure or recovery conditions: cash insolvency, inability to fund obligations, excessive debt and insurer capital exhaustion. Include meaningful recovery options where the model supports them (asset sales, equity, restructuring, project pauses). Distinguish a temporary cash shortfall from terminal failure. A final victory/failure screen must state what actually happened and the relevant figures.

## 6. Characters and narrative
Keep Harry/Haz, Ollie, Rhys, Jon, Roxanne, Liam, Leila, Chris, Ralph, Tim, Alex and Kristine consistent with their existing roles and established identities. Harry is the ambitious developer, Ollie the practical builder, Rhys the friendly intermediary, Liam the engineer, Chris the helicopter pilot, and the existing insurance professionals retain their expertise. Inspect the existing character definitions before assigning responsibilities. No cartoon mascots or exaggerated stereotypes. Further portraits are not supplied yet; preserve or improve current portraits without inventing a claim that new artwork exists.

Let characters disagree based on professional incentives and actual project data. Harry sees commercial upside; Ollie sees constructability; Liam identifies engineering problems; finance warns about cash flow; underwriters assess risk. Rhys helps translate without dominating the game. Write concise Australian dialogue, understated dry humour and occasional memorable exchanges. Avoid making insurance professionals one-dimensional villains.

Introduce a small set of meaningful board decisions and optional trust/reputation effects only if they connect to gameplay and remain understandable. Do not spend the entire development budget adding a complex relationship engine. Prioritise the core play loop.

## 7. Catastrophe as the signature gameplay event
When a genuine modeled catastrophe occurs, change the atmosphere: pause or slow time according to settings, show a short non-blocking alert, highlight the affected map area, then present a clear decision or next step. Use smoke/fire visual effects tied to modeled spread; rain, haze and visible damage for relevant events. Use artwork 04 in relevant event reports or chapter briefings, not for unrelated hail or flood. Never suggest that the illustration is a literal image of the actual simulated loss footprint.

The report should distinguish gross damage, insured losses, deductible/excess, exclusions, insurer recoveries, reinsurer recoveries where applicable, remaining liabilities and reconstruction funding. Maintain persistent damage states until repaired; make the repaired neighbourhood visibly recover. Keep events dramatic but skippable. Provide accessible alternatives to flashing or heavy motion.

Add a lightweight **Alpine Chronicle** newspaper system using actual game events and figures: development milestones, catastrophe losses, insurance withdrawals, housing stress, annual results. Archive major stories. Never generate false news about real people or companies; this is fictional game content. Use short templates and deterministic conditions rather than an external AI dependency.

## 8. Audio, feedback and accessibility
Use subtle wind, birds, lake ambience, construction sounds and restrained musical motifs if suitable licensed or original procedural audio is available. Do not introduce unlicensed tracks or autoplay loud sound. Add independent volume controls and mute. Ensure text contrast, keyboard focus, sensible tab order, large text mode and reduced motion. Provide responsive controls and clear error messages. Ensure all illustrated screens remain usable if an image fails to load.

## 9. Implementation order and deliverables
Work incrementally; complete a playable vertical slice before building every optional feature. Suggested priority:
1. Backup/audit, establish editable build and baseline regression tests.
2. Main menu artwork, new interface visual system and persistent objectives; playable first chapter.
3. Terrain, lake, trees, light and two representative building types, then extend to the other categories.
4. Act structure, scorecard, financial recovery, final evaluation and scenario compatibility.
5. Headquarters, character interactions, catastrophe and newspaper presentation.
6. Further seasonal/weather detail, architecture variants, audio, optimization and polish.

If a feature is too expensive or fragile, choose a convincing lower-cost implementation and explain the trade-off. Do not replace a working mechanic with a decorative nonfunctional mockup. Do not leave critical controls as placeholders, fabricate metrics or silently omit requirements. A small, complete and tested experience is preferable to many broken features.

Deliver a working playable V2 HTML, editable project source if available/created, a concise README with launch instructions, asset manifest/credits, a changelog and test results. Keep the supplied artwork local and bundled correctly. Preserve V1 as a separate backup. Use an appropriate automated browser or other available testing method to validate the game; if tooling is unavailable, state exactly what has and has not been tested.

Acceptance tests:
- Fresh launch opens the redesigned main menu without errors; every main menu option works.
- New campaign shows explicit long-term goal and immediate actionable objective; first project can be bought, financed, constructed and completed, with objective tracking updating correctly.
- Existing risk calculations and financial results match the V1 baseline for identical seeds/actions wherever assumptions are unchanged; preserve ledger and claims/reinsurance invariants.
- All eight building types remain selectable where eligible; buildings, progress, terrain and hazard overlays align geographically.
- Save, reload, pause, speed changes, camera controls, sandbox, scenarios and end-game evaluation work.
- A deterministic catastrophe test displays correct damage and loss figures and permits a recovery path where financially feasible.
- Low/high graphics settings, reduced motion, muted audio and large text are functional. No art obscures essential controls.
- Inspect at least one early-game and one representative dense late-game scene, check console errors, check asset loading, and record measured performance if possible.

Make the final result feel like a real strategy game set in a place I want to explore. **The simulation is the engine; the artwork is the atmosphere; the campaign is the reason to keep playing.**

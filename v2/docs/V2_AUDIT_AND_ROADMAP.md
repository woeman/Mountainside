# Mountainside V2: audit and roadmap

## 1. What V1 already did well (kept unchanged)

* **Simulation depth.** V1 already modelled:
  * seven money accounts that always reconcile;
  * development feasibility, construction loans and investment loans;
  * three corporate insurers with appetite and withdrawal;
  * underwriting, excesses and exclusions;
  * a 690-event catastrophe library on the real terrain, with Monte Carlo pricing;
  * a player-run Mutual with a reinsurance tower, reinstatements and a catastrophe bond;
  * a regional fund, subsidies and retrofits;
  * housing stress and the protection gap.
* **Real geography.** The terrain uses:
  * Copernicus GLO-30 elevation;
  * ESA WorldCover land cover;
  * OpenStreetMap roads and buildings;
  * Sentinel-2 imagery.
* **Teaching.** V1 had:
  * a 15-chapter guided campaign;
  * Rhys's guide buttons;
  * a three-layer glossary;
  * a score and a report card.

**Decision.** None of the V1 simulation code was rewritten. V2 adds only two hooks to it:
* a loan-rate adjustment (`devRate`);
* a sales-demand multiplier (`presaleDemand`).

Both are neutral unless a V2 board decision or act reward turns them on. `tests/baseline.test.mjs` checks this. It
runs a fixed six-year game for three seeds and compares the full financial and risk output with V1's figures,
stored in `tests/baseline_v1.json`. The two must match exactly.

**Exception (V2.2, 28 November 2026):** the Mutual's balance was changed on purpose (cheaper reinsurance, a
capacity limit, a reachable chapter 13 goal). The baseline run switches the capacity limit off and never prices
reinsurance, so it still proves the rest of the simulation matches V1. See `CHANGELOG.md`.

## 2. What made V1 feel like a tech demo

| Problem | Cause | V2 answer |
|---|---|---|
| No long-term direction | Chapters taught mechanics but never asked what the company was for | Five ambitions with published targets, chosen at the start and changeable in HQ |
| Progress felt flat | One long list of 15 chapters | Five acts plus a Legacy period. Each act has a briefing, measurable milestones, a reward and a summary, and closes only when the milestones are met |
| Little sense of a company | No place where the business lives | Headquarters (portfolio, funding, insurance, risk, board, ambition), annual reviews and board resolutions with real effects |
| Characters only explained things | Advice always agreed | Directors and advisers take positions from the live numbers. They disagree about resolutions and about each plan |
| Catastrophes ended in a modal | A table, then back to the map | A warning banner, the fire animation, then a full loss report. The report covers gross loss, each insurer's payments, excesses, exclusions, under-insurance, uninsured losses, Mutual recoveries, our share and rebuild time. Damaged buildings stay scaffolded and tarped until repaired |
| The world didn't talk back | No record of what happened | *The Alpine Chronicle*, a monthly paper written from game events, with an archive |
| Basic look | Generic panels; boxy buildings | A palette and type system from the brief, built on the four artworks. Rebuilt buildings with variants, landscaping, seven construction stages and lit windows at night. Camera and light presets, winter mist |
| Silence | One wind loop and beeps | Procedural music by mood, wind, lake, birds, building-site sounds and fire, on four volume buses |

## 3. Roadmap

### Done in this round (the vertical slice, then the full structure)

1. Kept the backup, set up the asset manifest and the baseline test.
2. Main menu, visual system, objective tracker, Act I playable end to end.
3. Ambitions, acts I to V plus Legacy, the Act IV route choice (Mutual or *A Safer Mountain*), landmark goals
   by ambition, failure and the 2050 epilogue.
4. Headquarters, annual review, board resolutions, advisers' views on plans.
5. *The Alpine Chronicle*.
6. Catastrophe banner and loss reports.
7. Rebuilt buildings and construction stages, catalogue previews, camera and light presets, seasonal mist, night
   lighting.
8. Audio buses, music and ambience, settings.
9. V2 save namespace and V1 save import.
10. Tests and documentation.

### Recommended next

1. **Play-test the targets.** Targets come from runs of the balancing bot (`tools/bot.mjs`). The bot plays a
   sensible but simple strategy and doesn't run a Mutual, so the Insurance Titan targets are estimates. A person
   should play them.
2. **Painted mood expressions and building cards.** Neutral portraits are painted (art pack, 28 November); the
   other nine moods are still procedural, so a character's look changes between neutral and other lines. Building
   cards are still renders of the 3D models.
3. ~~Non-fire event art.~~ Done: flood, landslip and storm illustrations on their own reports.
4. **Real-GPU performance pass on a Mac.** Measurements so far are in software rendering only.
5. **Snow gums with branching trunks and LOD.** V1's instanced trees are kept. V2 added only terrain ground cover
   and garden planting.
6. **Live graphics-quality switching.** The setting still needs a reload.

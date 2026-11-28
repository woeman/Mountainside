# Test results

Run on 27 November 2026 against the build in `dist/index.html`.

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

# Project history

This file keeps the parts of the game's history that only existed in the chat where it was made:
Will's requests, the decisions taken, and what was delivered at each step. The briefs themselves are
in [`../briefs/`](../briefs/). Detailed technical notes are in [`../v2/docs/`](../v2/docs/).

## 27 Nov 2026: V1, "High Stakes: Jindabyne"

**Request.** Will supplied the original design brief
([`briefs/HIGH_STAKES_JINDABYNE_ORIGINAL_BRIEF.txt`](../briefs/HIGH_STAKES_JINDABYNE_ORIGINAL_BRIEF.txt))
and his earlier prototype *Harbourline Mutual*. Rule from Will: the Harbourline file must never be
modified. It is in [`v1/reference/`](../v1/reference/) byte-for-byte as uploaded
(SHA-256 `a18d23c7260e607c53772885a27e3fda35adfed4a6c6d2f3198e58edfc552f40`).

**Delivered.** A single-file 3D game on real Jindabyne terrain (Copernicus 30 m elevation, ESA
WorldCover, OpenStreetMap roads and buildings via Overture Maps; Overpass was blocked). It had a
15-chapter campaign, Guided and Advanced sandbox, 7 scenarios, development, insurance and claims,
the High Country Mutual, a reinsurance tower renewed each 1 July, and a Monte Carlo catastrophe
model. 9 of 9 simulation tests passed. Chapters 1–6 and 9–13 were played through in a headless
browser with no errors. Known gaps: real property boundaries and zoning, reinstatement premiums,
music, phone layout; chapters 7, 8, 10, 14 and 15 not played start to finish; reinsurance possibly
too expensive for the Mutual.

## 27 Nov 2026: Goal, score, explanations, portraits, graphics

**Will asked:** "As someone unfamiliar with a lot of the tech jargon, it might be a good idea to have
Rhys walk us through the point of the game. Are we trying to maximise net worth? Cash flow? Profit by
some metric?"

**Answer given.** There was no single goal. Chapters were won by finishing tasks, and chapter 15 had a
scorecard of ten unweighted measures. Suggested next steps, most important first: (1) Rhys explains
the goal; (2) one headline score and a 2050 report card; (3) plain-English explanations;
(4) fairer Mutual numbers; (5) fix confusing defaults such as the Kalkite starting design;
(6) play chapters 7, 8, 10, 14 and 15 start to finish; (7) later, tablet layout, music and real
property boundaries.

**Will chose:** items 1 and 2, plus less cartoony characters, a system that explains the interface,
every metric and all the jargon, and more detail in the graphics.

**Delivered.**
- Rhys explains the goal at the start of chapter 1 and from a "What's the point?" button. The aim:
  grow Harry's business (measured by net worth, not cash) and leave the town safer, insured and housed.
- **Jindabyne Score** out of 100, graded A to E, in the top bar: business 35%, protected homes 25%,
  somewhere to live 20%, ready for disaster 20%. Yearly updates and a final 2050 report card.
  The weights are a design choice and can be rebalanced.
- Hover and click explanations on every top-bar number and on jargon in panels and dialogue;
  a searchable Jargon buster with 54 terms; an 8-step screen tour.
- All 12 portraits redrawn in a painted, semi-realistic style.
- Real cloud-free Sentinel-2 satellite imagery (March 2024) draped on the terrain, with snow, winter
  grass and burn scars blended on top; grass, shrubs, rocks, boats, more cars, smoother shoreline.
- File grew from 7.5 MB to 8.7 MB. All 9 tests still passed.

## 27–28 Nov 2026: Mountainside V2

**Request.** Will's full V2 brief is in
[`briefs/000_MOUNTAINSIDE_V2_IMPLEMENTATION_BRIEF.md`](../briefs/000_MOUNTAINSIDE_V2_IMPLEMENTATION_BRIEF.md),
with four artworks (now in [`v2/assets/art/`](../v2/assets/art/)). In chat he added:

> I want Mountainside to become a genuinely beautiful, immersive Australian alpine strategy game that
> combines the environmental beauty and satisfying development progression of Anno 1800, the
> geographical realism and urban development of Cities: Skylines, the atmospheric lighting and
> artistic identity of Firewatch, the character-driven storytelling and corporate politics of
> Succession, and a sophisticated property development, insurance and catastrophe risk simulation.
> These are creative references, not instructions to replicate their assets or interfaces.

His non-negotiables:
- Preserve the economic, development, catastrophe, insurance and reinsurance modelling.
- Keep the real Jindabyne terrain.
- Don't replace the game with a prettier but shallower one.
- Keep the original version as a backup.
- Use the supplied artwork directly where it fits, and as the art reference for the 3D world.
- Run well on a Mac in Chrome.
- Stay playable as a single standalone HTML file.
- Use a flexible asset structure so more art can be added later.
- No placeholder features or dead buttons.

He also said to use independent creative judgement, treat the brief as a minimum, work towards a
polished vertical slice first, and put quality ahead of speed.

**Decisions.**
- The ZIP did not contain `Mountainside v1.html`, so the build delivered on 27 Nov was treated as V1
  and kept unchanged in [`v1/`](../v1/).
- Artwork roles: 01 dawn is the menu and identity, 02 boardroom is headquarters, 03 dusk is
  milestones and epilogue, and 04 bushfire aftermath is used only in fire reports, captioned as
  an illustration.
- Asked whether the game would suit a mobile app: a tablet version is realistic with a touch layout
  and lighter graphics; a phone would need a much simpler interface. Will said to keep going as planned.

**Delivered (28 Nov).**
- Five acts plus a 2050 Legacy, with a route choice in Act IV (the Mutual, or the new chapter
  "A Safer Mountain").
- Five ambitions with measurable targets and endings.
- Headquarters, annual reviews and board decisions where the advisers disagree.
- *The Alpine Chronicle* newspaper.
- Catastrophe alerts and loss reports.
- Rebuilt buildings with 7 visible construction stages, lit windows, camera and light presets,
  and winter mist.
- Generated ambience, music and interface sounds with separate volume controls.
- New saves (V1 saves can be imported), accessibility options, and failure and 2050 endings.
- All 12 simulation tests pass, including a baseline test proving the results match V1.
- Act I and Acts III–IV were played through in a browser with no errors. Acts V and Legacy
  have not yet been played start to finish.

Next steps are listed in [`v2/docs/V2_AUDIT_AND_ROADMAP.md`](../v2/docs/V2_AUDIT_AND_ROADMAP.md).

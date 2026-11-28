# What came from Harbourline Mutual

High Stakes: Jindabyne is built on the mechanics of the earlier prototype **Harbourline
Mutual** (a single-file 2D game, `Harbourline Mutual (2).html`). The original file was used
only as a reference and has not been modified; an unaltered copy is included in
`reference/` with its SHA-256 checksum
`a18d23c7260e607c53772885a27e3fda35adfed4a6c6d2f3198e58edfc552f40`.

## Retained (same idea, re-implemented)

| Harbourline | High Stakes: Jindabyne |
|---|---|
| `techOf(b, X, …)`: per-building technical cost from the hazard model | `techCost()` in `src/sim/insurance.js`: catastrophe EAL above the excess plus everyday claims, cached per risk view |
| `fillQuote` blending flat and risk-based pricing (`rate`, `rateR`) | `mutualQuote()`: `(1 − k) × community rate + k × own risk rate`, times the price dial, plus subsidy for high-risk homes |
| `pick(b, q, sticky)` with willingness to pay and stickiness against a rival | `chooseCover()`: households compare every insurer against their willingness to pay, with an 8% loyalty discount for the incumbent; adverse selection emerges from it |
| `renewPolicy` and staggered renewals | `renewProp()`: every home renews on its own day of the year |
| `priceBook()` repricing the whole book monthly | `priceMarket()` |
| `mutualMonth`: premiums, expenses, attritional claims, investment income | `mutualMonth()` with the same structure, plus subsidies from the regional fund |
| 1 July reinsurance tower purchase | `julyRenewal()` and the reinsurance tower panel (retention, two to three layers with reinstatements, a catastrophe bond) |
| Regulator warning below 100% solvency, takeover after a second failure, insolvency screen | `bindReinsurance()` strikes, `mutual-regulator` and `mutual-insolvent` decisions |
| `fireMC`, `hailMC`, flood paths, ENSO weighting | A stochastic event library (400 bushfires spread on real terrain, 80 heavy-rain events, 160 hail swaths, 50 wind events) with ENSO-weighted annual rates |
| `ideaScan()` advice list | Rhys's recommendation engine `scan()` in `src/guide/rhys.js` (pending decisions, warnings, uninsured property, loan breaches, cash runway, unsold stock, fire season, idle land, Mutual solvency, claims, housing stress) |
| Checkpoints and autosave | Versioned saves (`SAVE_VERSION` 3), three slots plus autosave, export and import |
| Goals and milestones | The fifteen-chapter campaign and twelve achievements |

## Adapted or extended

* **The player is a developer first.** The Mutual arrives in chapter 11; before that the
  player buys cover from three corporate insurers with different appetites (Southern Alpine
  General, Meridian Risk with limited capacity and a habit of leaving after losses, Summit
  Specialty for difficult risks).
* **Underwriting** (Alex): standard, loaded, subject to mitigation, higher excess, referral,
  restricted (exclusions) or declined, driven by the modelled losses of the actual plan.
* **Sums insured, excesses and exclusions** apply at claim time; Tim's report shows the
  arithmetic for every damaged property, including underinsurance.
* **Separate accounts** for the developer, the Mutual, the regional fund, each insurer and the
  outside economy. Every flow is a recorded transfer and the system total is tested to be
  constant.
* **Monte Carlo in a Web Worker** with a seeded generator: 20,000 simulated years, occurrence
  and aggregate exceedance curves, convergence check, tower recoveries and exhaustion odds.
* **Real terrain** replaces Harbourline's generated city: hazards use real slope, drainage and
  vegetation.

## Not carried over

Harbourline's zoning tool, 2D tile rendering, its rival insurer as a single competitor and its
boats and birds. The 3D world is new.

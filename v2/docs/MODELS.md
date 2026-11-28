# How the simulation works

All models are simplified, educational game models. They behave in plausible directions and
orders of magnitude; they are not calibrated for real decisions.

## Time
360-day calendar (twelve 30-day months) starting 1 January 2027. The simulation steps one day
at a time; monthly processes run on day 30 of each month.

## Hazards (`src/sim/hazard.js`)
* **Event library** built once from the real terrain with a fixed seed (identical every game,
  so saves stay small and results reproducible).
* **Bushfire**: 400 fires on a 90 m grid. Ignitions are weighted towards roadsides and fuel.
  Spread uses a Dijkstra fire-arrival-time model: rate of spread depends on fuel class (from
  ESA WorldCover and tree cover), slope (faster uphill), and wind from a sampled direction;
  roads and the lake slow or stop it. Each fire has a danger class (High, Very High, Severe,
  Extreme). Damage to a building depends on local fire intensity, the construction standard
  (BAL), defensible space, water and access, and distance to the brigade.
* **Heavy rain**: 80 events by severity. Flood depth at a building is an index from height
  above nearest drainage and contributing catchment; landslip probability from gradient and
  drainage (susceptibility is a sigmoid of slope). Mitigation (drainage, raised floors,
  engineered retaining) reduces damage.
* **Hail**: 160 swaths with a direction, width and stone size. **Wind**: 50 events with gust
  speeds and terrain exposure.
* **Rates**: annual frequencies per peril, weighted by ENSO phase (El Niño more fire, La Niña
  more rain and hail), seasonality by month, and a climate trend that grows hazard each year.
  Insurers price on a **model view** that lags the **true view** the world actually uses.

## Catastrophe model (`src/sim/cat.js`, run in `src/worker/cat.worker.js`)
* An event loss table is built for the Mutual's portfolio (policy terms applied per building).
* 20,000 years are simulated with Poisson event counts; each year records the largest event
  (occurrence) and the total (aggregate).
* Outputs: average annual loss, OEP and AEP at 2–500 years, TVaR at 99.5%, a convergence check
  (1-in-200 from each half of the sample), per-peril AAL, and for a reinsurance tower the
  expected recoveries, the chance each layer is exhausted and the net 1-in-200 loss.
* Layer prices: expected layer loss × market multiplier × load + a minimum rate on line. Since V2.2 the load is
  1.1 + 0.1 × layer and the minimum rates on line are 1.2% / 0.6% / 0.4% / 0.3% (V1: 1.2 + 0.15 × layer and
  2.0% / 1.1% / 0.7% / 0.5%), because V1's prices left a small mutual paying most of its premium to reinsurers.
* **Mutual capacity** (V2.2): the Mutual declines new homes once its expected solvency would fall below its limit
  (130% by default). Projected solvency = (capital − unfunded part of next July's reinsurance bill) ÷ capital
  requirement, both scaled with the premium book at the ratios measured at the last binding; an average year is
  assumed to break even.
* **Solvency ratio** = (cash − outstanding claims) ÷ max(net 1-in-200 annual loss, 12% of
  premium, $1.5m): an abstraction inspired by prudential capital standards, not a replica.

## Insurance market (`src/sim/insurance.js`)
* Technical cost = catastrophe EAL above the excess (limited by the sum insured) + everyday
  claims. Insurer quote = technical cost × load × market multiplier ÷ (1 − expense ratio) + fee,
  or a decline above the insurer's maximum risk rate.
* About 3,600 existing buildings from OSM footprints form the regional market, each with a
  simulated value and willingness to pay. Households choose the cheapest acceptable quote;
  those priced out go uninsured (the **protection gap**).
* After losses insurers raise prices; Meridian withdraws after a large shock.

## Development (`src/sim/develop.js`)
Land price from views, road access, distance to town and lake, and slope. Engineering from
slope and road distance (Liam). Construction from floor area × rate × standard × cost index ×
remoteness (Ollie). Fees 9%, contingency 6%, construction insurance, finance at the cash rate +
3.2% with capitalised interest, selling costs 2.6%, stamp duty 5.5%. Construction progresses
monthly with labour availability, winter slow-downs and random events (rock, trades leaving,
price rises). Sales probability depends on prices, tourism trend and insurance availability.
Held property earns rent or nightly income with seasonality.

## Economy (`src/sim/economy.js`)
Cash rate, inflation, construction cost index, tourism with ski-season quality, seasonal worker
demand versus beds, housing stress feeding labour availability, rents, house prices (which fall
when insurance becomes unavailable), residents, and disaster shocks.

## Accounts (`src/sim/game.js`)
Seven accounts: developer, Mutual, regional fund, three insurers and the outside economy.
Opening balances are posted explicitly as capital; everything afterwards is a transfer, so the
total is constant (tested). Claims are judged against the policy as it stood on the day of the
event; cover bought later never responds, and no insurer sells new cover during a fire warning.

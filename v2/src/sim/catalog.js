// Catalogue of fictional development products, construction options and opportunity sites.
// Costs are 2027 AUD, deliberately calibrated to plausible orders of magnitude for the
// Snowy Mountains region, but every individual figure is a game estimate, not a quote.

export const TYPES = {
  house: { name: 'Detached house', plural: 'detached houses', dwellings: 1, gfa: 190, lot: 650, cost: 3600, value: 1.30e6, rentWk: 800, adr: 420, beds: 4, months: 8, storeys: 1.5, ch: 1, tenure: ['sell', 'rent', 'str'], seg: 'R', desc: 'Three or four bedrooms, a deck and a woodheater. The local bread and butter.' },
  townhouse: { name: 'Townhouse', plural: 'townhouses', dwellings: 1, gfa: 140, lot: 300, cost: 3400, value: 0.92e6, rentWk: 660, adr: 330, beds: 3, months: 7, storeys: 2, ch: 2, tenure: ['sell', 'rent', 'str'], seg: 'R', desc: 'Two storeys on a narrow lot. Cheaper to build, faster to sell.' },
  chalet: { name: 'Luxury chalet', plural: 'luxury chalets', dwellings: 1, gfa: 300, lot: 1500, cost: 6000, value: 3.10e6, rentWk: 1500, adr: 1150, beds: 5, months: 12, storeys: 2, ch: 3, tenure: ['sell', 'str'], seg: 'L', desc: 'Stone, timber and an enormous window. Priced for people who ski in Japan.' },
  worker: { name: 'Worker accommodation', plural: 'worker accommodation blocks', dwellings: 24, gfa: 900, lot: 2400, cost: 3200, value: 5.2e6, rentWk: 235, adr: 0, beds: 24, perBed: true, months: 10, storeys: 2, ch: 6, tenure: ['rent'], seg: 'W', desc: '24 beds for the people who make the coffee and run the lifts. Rented by the bed.' },
  apartments: { name: 'Apartment building', plural: 'apartment buildings', dwellings: 12, gfa: 1150, lot: 2200, cost: 4300, value: 0.80e6, rentWk: 600, adr: 300, beds: 24, months: 16, storeys: 3, ch: 6, tenure: ['sell', 'rent', 'str'], seg: 'R', desc: 'Twelve two-bedroom units over three levels. Strata titled, strata insured.' },
  lodge: { name: 'Ski lodge', plural: 'ski lodges', dwellings: 1, gfa: 1200, lot: 3000, cost: 4600, value: 6.5e6, rentWk: 0, adr: 145, beds: 32, perBedNight: true, months: 14, storeys: 3, ch: 7, tenure: ['operate'], seg: 'T', desc: '32 beds, a drying room and a bar. Operated as a business, highly seasonal.' },
  hotel: { name: 'Boutique hotel', plural: 'boutique hotels', dwellings: 1, gfa: 3200, lot: 6000, cost: 5800, value: 24e6, rentWk: 0, adr: 330, rooms: 40, months: 22, storeys: 3, ch: 7, tenure: ['operate'], seg: 'T', desc: '40 rooms, a restaurant and a view. Needs year-round visitors to work.' },
  shops: { name: 'Mixed-use shops', plural: 'mixed-use buildings', dwellings: 1, gfa: 600, lot: 1200, cost: 3800, value: 3.0e6, rentWk: 0, leaseM2: 520, months: 11, storeys: 2, ch: 7, tenure: ['lease'], seg: 'C', desc: 'Café, bakery and a ski hire downstairs. Leased to local businesses.' },
};

export const STANDARDS = {
  std: { name: 'Standard (BAL-12.5)', costF: 1.0, fireV: 1.0, short: 'Standard' },
  bal29: { name: 'Bushfire-resistant (BAL-29)', costF: 1.065, fireV: 0.55, short: 'BAL-29' },
  bal40: { name: 'High bushfire resistance (BAL-40)', costF: 1.14, fireV: 0.32, short: 'BAL-40' },
};

// Site-level mitigation. effect fields multiply the modelled vulnerability or hazard.
export const MITIGATION = {
  apz: { name: 'Defensible space and vegetation management', who: 'Liam', fire: 0.65, cost: s => 18000 + s.areaHa * 9000, upkeep: s => 2500 + s.areaHa * 900, capF: 0.88, desc: 'Clears and manages fuel around the buildings. Costs land and annual maintenance.' },
  hailroof: { name: 'Impact-rated roofing', who: 'Ollie', hail: 0.4, perUnit: u => u.gfa * 95, desc: 'Steel roofing and impact-rated skylights. Hail bounces rather than punches through.' },
  drainage: { name: 'Enhanced stormwater drainage', who: 'Liam', flood: 0.55, slip: 0.65, cost: s => 40000 + s.units * 9000, desc: 'Bigger culverts and swales so heavy rain goes around the houses, not through them.' },
  retaining: { name: 'Engineered retaining and slope stabilisation', who: 'Liam', slip: 0.3, cost: s => s.units * (12000 + 2400 * Math.max(0, s.slope - 5) ** 1.3), desc: 'Proper walls, drained and certified. The cheap version is what fails.' },
  elevated: { name: 'Raised floor levels', who: 'Ollie', flood: 0.35, perUnit: u => 22000 + u.gfa * 40, desc: 'Floors set well above modelled flood depth.' },
  access: { name: 'Second emergency access road', who: 'Liam', fire: 0.85, access: 1, cost: s => 120000 + Math.min(4000, s.dRoad + 600) * 950, desc: 'A second way in for fire trucks and a second way out for everyone else.' },
  tanks: { name: 'Firefighting water tanks and hydrants', who: 'Liam', fire: 0.88, cost: s => 25000 + s.units * 6000, desc: 'Static water supply for the brigade.' },
};

export const TENURE = {
  sell: { name: 'Sell on completion', desc: 'Sell each dwelling once it is finished. Cash back fast, no ongoing risk.' },
  rent: { name: 'Long-term rental', desc: 'Lease to permanent residents or workers. Steady income, you keep the property and its insurance.' },
  str: { name: 'Short-term holiday rental', desc: 'Let by the night. Big winter income, quiet summers, management costs.' },
  operate: { name: 'Operate the business', desc: 'Run it yourselves: occupancy, staff and seasonality are your problem.' },
  lease: { name: 'Lease to businesses', desc: 'Commercial leases to local operators.' },
};

// Opportunity sites at genuine locations (grid coordinates from the 30 m DEM grid).
// Names are fictional development names; the land is not identified with any real owner.
export const SITES = [
  // Mountainside: at the real Mountainside estate (50 Barry Way, on the western side of town next to Snowy
  // Mountains Grammar School, about 750 m from the lake), a roughly 75-lot extension of Jindabyne. Stage 1 is the
  // campaign's first site and keeps the old Harry's Hill cap of 8 dwellings so Act I plays as before; the later
  // stages (67 lots) open with the bigger subdivisions. The game's development and its numbers are fictional.
  { id: 'harrys-hill', name: 'Mountainside, Stage 1', x: 222, y: 418, r: 3.2, cap: 8, ch: 1, who: 'Harry', estate: 'mountainside', pitch: "Harry's Mountainside: a hillside off Barry Way, beside the grammar school, facing south-west with the lake and the Main Range in view. Stage 1 of a 75-lot extension of the town.", types: ['house', 'townhouse'] },
  { id: 'cobbin-flats', name: 'Cobbin Creek Flats', x: 211.5, y: 567.5, r: 4, cap: 30, ch: 3, who: 'Liam', pitch: 'Flat, boring and cheap. No view, 3.7 km from the lake. Liam likes it.', types: ['house', 'townhouse', 'worker', 'apartments'] },
  { id: 'tyrolean-ridge', name: 'Tyrolean Ridge', x: 304.5, y: 363.5, r: 3, cap: 8, ch: 3, who: 'Harry', pitch: 'A spur above Tyrolean Village looking straight down the lake. Harry likes it.', types: ['house', 'chalet', 'townhouse'] },
  { id: 'kalkite-slopes', name: 'Kalkite Slopes', x: 299.5, y: 111.5, r: 5, cap: 28, ch: 5, who: 'Chris', pitch: 'Open slopes above Kalkite with long views south down the lake. Far from town.', types: ['house', 'townhouse', 'chalet'] },
  { id: 'creel-bay-bush', name: 'Creel Bay Bushland', x: 199.5, y: 167.5, r: 4, cap: 14, ch: 5, who: 'Chris', pitch: 'Steep eucalypt bush above Creel Bay. Cheap land, gorgeous, and it has burnt before somewhere like it.', types: ['house', 'chalet'] },
  { id: 'lakeside', name: 'Lakeside Foreshore', x: 276.5, y: 402.5, r: 2.6, cap: 4, ch: 7, who: 'Harry', pitch: 'One of the last pieces of foreshore land near the town centre. Hotel territory.', types: ['hotel', 'apartments', 'shops', 'lodge'] },
  { id: 'east-point', name: 'East Jindabyne Point', x: 332.5, y: 332.5, r: 3, cap: 6, ch: 6, who: 'Roxanne', pitch: 'Near the East Jindabyne shops and the boat ramp. Good for apartments.', types: ['apartments', 'townhouse', 'shops', 'lodge'] },
  { id: 'mountainside-2', name: 'Mountainside, Stages 2 to 4', x: 213, y: 420.5, r: 5, cap: 67, ch: 6, who: 'Harry', estate: 'mountainside', pitch: 'The rest of the Mountainside estate, up the slope and onto the flat top west of Stage 1: 67 more lots and the streets to serve them. Harry has been waiting for this since chapter one.', types: ['house', 'townhouse', 'worker'] },
  { id: 'mowenbah-paddocks', name: 'Mowenbah Paddocks', x: 302.5, y: 595.5, r: 5, cap: 40, ch: 6, who: 'Roxanne', pitch: 'Pasture south of town on the way to Dalgety. Room for a proper subdivision.', types: ['house', 'townhouse', 'worker'] },
  { id: 'barry-way-gully', name: 'Barry Way Gully', x: 196.5, y: 560.5, r: 3, cap: 16, ch: 8, who: 'Harry', pitch: 'Cheap flat land right on a creek line. Very cheap. Suspiciously cheap.', types: ['house', 'townhouse', 'worker'] },
  { id: 'gaden-ridge', name: 'Gaden Ridge', x: 133.5, y: 181.5, r: 3.5, cap: 10, ch: 8, who: 'Chris', pitch: 'High forested ridge toward the national park, 1,280 m up. Snow some winters.', types: ['chalet', 'lodge', 'house'] },
  { id: 'moonbah-valley', name: 'Moonbah Valley', x: 55.5, y: 687.5, r: 4, cap: 20, ch: 9, who: 'Roxanne', pitch: 'A quiet valley on the Barry Way. A tourism village, perhaps.', types: ['lodge', 'house', 'chalet', 'shops'] },
  { id: 'hilltop-panorama', name: 'Hill Top Panorama', x: 396.5, y: 118.5, r: 6, cap: 60, ch: 14, who: 'Harry', pitch: 'A plateau east of the lake big enough for a master-planned community. Harry has a render.', types: ['house', 'townhouse', 'apartments', 'worker', 'shops'] },
];

export const INSURERS = {
  sag: { name: 'Southern Alpine General', short: 'SAG', col: '#3d6fb4', load: 1.38, maxRate: 0.022, exp: 0.24, capital: 380e6, appetite: 1, persona: 'Ralph', desc: 'The big mainstream insurer. Prices to the risk, declines what it does not like.' },
  meridian: { name: 'Meridian Risk', short: 'Meridian', col: '#c2672f', load: 1.06, maxRate: 0.035, exp: 0.2, capital: 60e6, appetite: 1.3, desc: 'New, hungry for growth and remarkably cheap. For now.' },
  summit: { name: 'Summit Specialty', short: 'Summit', col: '#6d4c9a', load: 2.1, maxRate: 0.09, exp: 0.3, capital: 140e6, appetite: 1, desc: 'Takes the difficult risks nobody else will, at a price.' },
};

// The guided campaign: fifteen chapters, each introducing one or two ideas through action.
// Steps have checks against the simulation state (S) and interface state (ui), so the game
// always knows what the player has actually done.
import { money, monthOf } from '../core/util.js';
import { TYPES } from '../sim/catalog.js';
import { mutualSolvencyEst } from '../sim/insurance.js';

const own = (S, id) => S.sites[id]?.owned;
const projOn = (S, id) => S.projects.find(p => p.siteId === id);
const held = S => S.props.filter(p => p.owner === 'player' && p.tenure !== 'sell').reduce((s, p) => s + (TYPES[p.type]?.dwellings || 1), 0);

export const CHAPTERS = [
  { n: 1, title: "Harry's Big Idea", cast: ['harry', 'rhys', 'ollie'], unlock: ['inspect', 'buy'],
    intro: [['harry', 'enthusiastic', "There it is. Lake Jindabyne. Everyone's looking at the lake. Nobody's looking at what we could build above it."],
      ['ollie', 'neutral', "Depends on what we're building. Give me a budget and I'll tell you what's possible."],
      ['harry', 'confident', 'I found a hill. Gentle slope, lake views, a road right beside it, ten minutes from the bakery. I reckon we start there.'],
      ['rhys', 'neutral', "Right. Harry wants to build some houses. Before we spend any money, let me tell you what we're actually trying to do here."],
      ['rhys', 'thoughtful', "Two things at once. One: make Harry's business a success. That's measured by net worth, what the company owns minus what it owes. Not cash, not this month's profit."],
      ['rhys', 'concerned', "Two: leave the town better off. Jindabyne sits between bushfire country, a lake and the mountains. If homes can't get insurance, or workers can't find anywhere to live, one bad fire hurts everyone."],
      ['rhys', 'enthusiastic', "The Jindabyne Score in the top bar adds both up, out of 100, with a grade from A to E. Each chapter has a short checklist that teaches you one part. In 2050 you get a final report card. Click the score any time and I'll explain it."],
      ['rhys', 'neutral', "Anything with a dotted underline is jargon: hover it for a plain-English meaning, click it for more. Right, let's have a look at the land."]],
    steps: [
      { id: 'look', obj: 'Have a look around', t: "First, the controls. Drag with the left mouse button to slide the map, drag with the right button to turn it, and scroll to zoom. Or use W A S D and Q E. Have a fiddle, then press Next.", manual: 1, where: { fly: [262, 300, 9000, 0.75] } },
      { id: 'select', obj: "Click on Mountainside", t: "See the glowing ring with the yellow tag? That's Mountainside. Click the tag or the ring to inspect it.", check: (S, ui) => ui.selSite === 'harrys-hill', where: { site: 'harrys-hill' } },
      { id: 'read', obj: 'Read the site panel', t: "That panel on the right is everything we know about the land. That number there is how steep it is: {slope}°. The steeper it gets, the more work Ollie has to do before we can put anything on it. The land costs {land}. Press Next once you've had a read.", manual: 1, where: { el: '#siteFacts' } },
      { id: 'buy', obj: 'Buy the land', t: "Harry's convinced. We've got {cash} of investors' money. Press 'Buy the land' at the bottom of the panel. It's a big step, but it's the only way to find out if Harry's right.", check: S => own(S, 'harrys-hill'), where: { el: '#btnBuy' } }],
    outro: [['harry', 'enthusiastic', "We own a hill! Ollie, how difficult could it possibly be?"], ['ollie', 'neutral', "Mate. Give me a design first."]] },
  { n: 2, title: "Ollie's Estimate", cast: ['ollie', 'harry', 'rhys'], unlock: ['plan'],
    intro: [['ollie', 'thoughtful', "Right. Houses or townhouses, how many, and how flash. Every one of those changes the number."], ['harry', 'enthusiastic', 'Twenty-four houses, uninterrupted views.'], ['ollie', 'exasperated', "It's three hectares, Haz. And half of it's a road."]],
    steps: [
      { id: 'open', obj: 'Open the development planner', t: "Click 'Plan a development' in the site panel. That's where Ollie does his sums.", check: (S, ui) => ui.panel === 'plan', where: { el: '#btnPlan' } },
      { id: 'design', obj: 'Choose a design', t: "Pick detached houses or townhouses, and how many. Watch Ollie's estimate change on the right as you go. More houses spread the cost of the road; fewer houses sell for more each. Press Next when you've got something you like.", manual: 1, where: { el: '#planType' } },
      { id: 'margin', obj: 'Check the margin', t: "Down the bottom: what it costs, what it sells for, and the margin. Right now it says {margin}. Harry wants twenty per cent. Leila will tell us later why that's a sensible ask. Press Next.", manual: 1, where: { el: '#planMargin' } }],
    outro: [['ollie', 'neutral', "Yeah, we can build it. Whether we can build it for what you've told the bank is another question."], ['liam', 'thoughtful', "Before anyone lodges anything, can I have a look at that slope?"]] },
  { n: 3, title: 'Gravity Has Other Plans', cast: ['liam', 'ollie', 'rhys'], unlock: ['engineering', 'mitigation'],
    intro: [['liam', 'neutral', "I'm Liam. I do roads, drainage and the parts of the hill you don't see in the brochure."], ['liam', 'thoughtful', 'You can put a house almost anywhere. Gravity may have some reservations.'], ['rhys', 'neutral', "Let's get Liam to look at Mountainside, then compare two very different sites."]],
    steps: [
      { id: 'liam', obj: "Ask Liam about Mountainside", t: "Select Mountainside and press 'Ask Liam' in the site panel.", check: (S, ui) => ui.flags['liam_harrys-hill'], where: { site: 'harrys-hill', el: '#btnLiam' } },
      { id: 'compare1', obj: 'Inspect Tyrolean Ridge', t: "Now the posh one. Tyrolean Ridge is up above Tyrolean Village. Click it and ask Liam.", check: (S, ui) => ui.flags['liam_tyrolean-ridge'], where: { site: 'tyrolean-ridge', el: '#btnLiam' } },
      { id: 'compare2', obj: 'Inspect Cobbin Creek Flats', t: "And the boring one. Cobbin Creek Flats, south of town. Click it and ask Liam.", check: (S, ui) => ui.flags['liam_cobbin-flats'], where: { site: 'cobbin-flats', el: '#btnLiam' } },
      { id: 'think', obj: 'Compare the sites', t: "Same houses, three very different bills: steeper land costs more to prepare, far-away land needs longer roads, views sell for more. We'll stick with Mountainside for now. Press Next.", manual: 1 }],
    outro: [['ollie', 'amused', "The retaining wall on the ridge would cost another hundred grand."], ['harry', 'concerned', "What's it retaining?"], ['liam', 'neutral', 'Your development.']] },
  { n: 4, title: 'A Minor Insurance Problem', cast: ['alex', 'harry', 'rhys'], unlock: ['insurance', 'standards'],
    intro: [['rhys', 'thoughtful', "The bank won't lend us a cent until the building site's insured. So, insurance. I know nothing about insurance."], ['alex', 'neutral', "I'm Alex, underwriter at Southern Alpine General. I look at each property and decide whether we'll cover it, and on what terms."],
      ['harry', 'confident', 'A few lovely houses on a grassy hill. What could possibly go wrong?'], ['alex', 'thoughtful', 'Grass burns, Harry. Quickly.']],
    steps: [
      { id: 'ask', obj: 'Ask Alex to assess the plan', t: "Open the planner for Mountainside and press 'Ask Alex' in the insurance section.", check: (S, ui) => ui.flags.alexAsked || !!projOn(S, 'harrys-hill'), where: { site: 'harrys-hill', el: '#btnAlex' } },
      { id: 'respond', obj: "Meet Alex's conditions", t: "Alex says: {uw}. If there are conditions, change the plan to meet them, for example building to BAL-29 instead of the standard. Every option changes the modelled damage, not just the price. Then ask Alex again.", check: (S, ui) => (ui.uw && !['mitigation', 'declined', 'referral'].includes(ui.uw.outcome)) || !!projOn(S, 'harrys-hill'), where: { el: '#planStd' } },
      { id: 'cover', obj: 'Choose your cover and excess', t: "Now pick an insurer and an excess. A bigger excess means a cheaper premium, but we pay more of each claim ourselves. Basically, insurance is us paying someone a bit of money now so we don't have to pay an enormous amount later.", check: (S, ui) => !!ui.planCover || !!projOn(S, 'harrys-hill'), where: { el: '#planCover' } },
      { id: 'lodge', obj: 'Lodge the plans', t: "Everything's lined up: design, insurance and the bank's money. Press 'Lodge plans and start'.", check: S => !!projOn(S, 'harrys-hill'), where: { el: '#btnLodge' } }],
    outro: [['ollie', 'enthusiastic', "I reckon we could knock those out in about {months} months. Assuming everyone stops changing the plans."], ['chris', 'amused', "Hey. I hear you've got a hill. I was flying over there anyway."]] },
  { n: 5, title: 'A View From Above', cast: ['chris', 'rhys'], unlock: ['heli', 'overlays'],
    intro: [['chris', 'neutral', "Chris. I fly helicopters. Nobody's quite sure how I got involved in property development, including me."], ['chris', 'enthusiastic', 'Want to see the lake properly? Looks pretty good from the helicopter.']],
    steps: [
      { id: 'heli', obj: 'Take a helicopter survey with Chris', t: "Press the Helicopter button in the toolbar at the bottom and pick the lake circuit.", check: (S, ui) => ui.flags.heliFlown, where: { el: '#tHeli' } },
      { id: 'overlay', obj: 'Open the bushfire map', t: "Chris spotted something. Press 'Maps' in the toolbar and choose 'Bushfire exposure'. Darker red is where our model says fire hits hardest.", check: (S, ui) => ui.overlay === 'fire', where: { el: '#tMaps' } },
      { id: 'scout', obj: 'Inspect one of the new sites', t: "Chris has marked two new sites: Kalkite Slopes up north and Creel Bay Bushland on the western shore. Click one and see what it's like.", check: (S, ui) => ['kalkite-slopes', 'creel-bay-bush'].includes(ui.selSite), where: { site: 'kalkite-slopes' } }],
    outro: [['chris', 'thoughtful', "Harry, there's a road on your drawing that doesn't appear to correspond to anything on the mountain."], ['harry', 'confident', "That's the future road, Chris."]] },
  { n: 6, title: "The Numbers Don't Add Up", cast: ['leila', 'roxanne', 'harry'], unlock: ['finance', 'leila', 'roxanne', 'worker', 'apartments'],
    intro: [['leila', 'neutral', "I'm Leila. I've looked at Harry's spreadsheet. It's very optimistic. Some of the cells are also blank."], ['harry', 'confident', "We're expecting a margin of twenty per cent."], ['leila', 'thoughtful', 'Before or after the costs?'], ['harry', 'amused', 'Ideally before.'],
      ['roxanne', 'neutral', "Roxanne. Economics, demand, the bigger picture. I'll tell you who actually wants to buy what you're building."]],
    steps: [
      { id: 'finish', obj: "Finish Mountainside and sell a house", t: "Our first houses are going up. Speed up time with the arrows at the top and watch the construction. We need at least one sale before the bank looks at a second project.", check: S => (S.campaign.flags.sold || 0) >= 1, where: { el: '#speed3' } },
      { id: 'feas', obj: "Read Leila's feasibility on a new site", t: "Pick another site and open the planner. Leila's numbers are now in the 'Finance' tab: break-even prices, sensitivities, the lot.", check: (S, ui) => ui.flags.leilaViewed || S.projects.length >= 2, where: { site: 'kalkite-slopes' } },
      { id: 'second', obj: 'Start a second project with a margin of at least 12%', t: "Leila's rule: if the margin's below twelve per cent, one bad month wipes it out. Find a design that clears it and lodge it.", check: S => S.projects.length >= 2 && S.projects.slice(1).some(p => p.est.margin >= (S.campaign.flags.relaxMargin ? 0.05 : 0.12)) }],
    outro: [['leila', 'amused', "I've run the numbers again with construction costs fifteen per cent higher. Harry is going to have a slightly different afternoon."], ['roxanne', 'thoughtful', "Ask yourselves who's going to clean these houses. Winter's coming."]] },
  { n: 7, title: 'Winter Is Coming', cast: ['roxanne', 'harry', 'ollie'], unlock: ['tenure', 'lodge', 'hotel', 'shops', 'tourism'],
    intro: [['roxanne', 'neutral', "Jindabyne doubles in winter. Tourists, seasonal workers, ski instructors from places with worse coffee."], ['roxanne', 'concerned', "We've built accommodation for tourists and nowhere for the people who serve them breakfast."], ['harry', 'enthusiastic', 'Holiday rentals! Four hundred a night in August!']],
    steps: [
      { id: 'hold', obj: 'Hold at least four dwellings as rentals (or build worker accommodation)', t: "In the planner, change 'What we do with it' from selling to renting, holiday letting, or build worker accommodation at Cobbin Creek Flats. Rentals mean income, but we keep the property, its loan and its insurance.", check: S => held(S) >= 4 },
      { id: 'winter', obj: 'Get through a winter', t: "Now let time run into winter, June to August. Watch the tourism numbers in the top bar and what happens to rents.", check: (S, ui) => ui.flags.winterSeen } ],
    outro: [['roxanne', 'thoughtful', "Harry, rising property prices are excellent news for people who already own property. That isn't necessarily everyone."]] },
  { n: 8, title: "Ralph's Terms", cast: ['ralph', 'alex', 'rhys'], unlock: ['market', 'insuranceMaps'],
    intro: [['ralph', 'confident', "Ralph, Southern Alpine General. Harry, we're happy to insure the development. We're simply not happy to insure it at the price you've budgeted."], ['ralph', 'neutral', "We don't have an issue with the property itself. We have an issue with the fifty other properties you've built immediately beside it."], ['rhys', 'thoughtful', "So the more we build in one spot, the more one bushfire could cost them. Let's look at our insurance."]],
    steps: [
      { id: 'open', obj: 'Open the Insurance panel', t: "Press 'Insurance' in the toolbar. It lists every property we hold and who covers it.", check: (S, ui) => ui.panel === 'insurance', where: { el: '#tIns' } },
      { id: 'insureAll', obj: 'Make sure every finished property we hold is insured', t: "Anything uninsured is a breach of our loan, and if it burns, it's gone. Use 'Get quotes' to compare Southern Alpine, Meridian and Summit.", check: S => (S.stats.myInsured || 0) >= (S.stats.myHeld || 0) }],
    outro: [['ralph', 'neutral', 'The premium reflects the risk. Your development margin is not one of our underwriting variables.'], ['jon', 'thoughtful', 'Gentlemen, a magnificent view is not a recognised form of collateral against a bushfire.']] },
  { n: 9, title: "Where There's Smoke", cast: ['liam', 'chris', 'alex', 'rhys'], unlock: ['fires'], scripted: 'fire',
    intro: [['rhys', 'concerned', "It's been a dry summer. Really dry. The Rural Fire Service has put out a warning."], ['liam', 'concerned', 'Hot north-westerlies, low humidity, the grass is cured. If anything starts, it will run uphill and with the wind.'], ['alex', 'neutral', "No new insurance can be bought while there's a fire warning. That's standard. Whatever you've got is what you've got."]],
    steps: [
      { id: 'prep', obj: 'Check the bushfire map before the fire arrives', t: "Open 'Maps' and look at the bushfire exposure over our properties. Then let time run. The game will pause when the fire starts.", check: (S, ui) => ui.overlay === 'fire' || ui.flags.fireSeen, where: { el: '#tMaps' } },
      { id: 'fire', obj: 'Get through the fire', t: "Let time run. When the fire hits, Chris can fly over the damage.", check: (S, ui) => ui.flags.fireSeen }],
    outro: [['chris', 'concerned', "I flew over it. Most of the houses on the ridge are fine. Not all of them."], ['rhys', 'thoughtful', "Nobody was hurt. That's the main thing. Now we find out what our insurance actually covers."]] },
  { n: 10, title: "Tim's Report", cast: ['tim', 'ollie', 'leila'], unlock: ['claims'],
    intro: [['tim', 'neutral', "Tim. Loss adjuster. I go and look at what actually happened, and compare it with what everyone assumed would happen."], ['tim', 'thoughtful', "The house is insured. The retaining wall is a different conversation."]],
    steps: [
      { id: 'report', obj: "Open Tim's claims report", t: "Press 'Claims' in the toolbar. Tim's report shows each damaged property: the damage, the excess we chose, what's covered and what isn't.", check: (S, ui) => ui.flags.timViewed, where: { el: '#tClaims' } },
      { id: 'recover', obj: 'Let the repairs run', t: "Ollie's crew does the repairs; claim payments come in over the next few months. Let time run until our claims are settled.", check: S => S.claims.filter(c => c.owner === 'player').every(c => c.status !== 'open') }],
    outro: [['tim', 'amused', "Ollie's repair estimate is reasonable. The bigger problem is that every other builder in the region got the same phone call."], ['leila', 'neutral', 'Uninsured losses come straight off our equity. I have a chart. You will not enjoy it.']] },
  { n: 11, title: 'The Mutual', cast: ['harry', 'jon', 'ralph', 'leila'], unlock: ['mutual'],
    intro: [['harry', 'enthusiastic', "What if we started our own insurer? A mutual. Owned by the people it insures. High Country Mutual!"], ['ralph', 'amused', 'Best of luck, Harry. Genuinely.'], ['jon', 'thoughtful', "I admire your confidence, Harry. I would prefer to admire your balance sheet."], ['leila', 'neutral', 'It needs capital. Real money, that sits there doing nothing until the worst day of the decade.']],
    steps: [
      { id: 'found', obj: 'Found High Country Mutual', t: "Open 'Mutual' in the toolbar and press 'Found the Mutual'. The capital moves from Harry's company into the Mutual's own account. It's not ours to spend after that.", check: S => !!S.mutual, where: { el: '#tMutual' } },
      { id: 'price', obj: 'Set your prices', t: "Two big dials: how high the prices are overall, and how much each home's price follows its own risk. Charge everyone the same and the safe homes leave for someone cheaper: that's adverse selection. Press 'Apply prices' when you're happy.", check: (S, ui) => ui.flags.mutualPriced, where: { el: '#mutPrice' } },
      { id: 'grow', obj: 'Insure 150 homes', t: "Households switch at renewal time, which is staggered across the year. Let time run. If the Mutual's Overview says new customers are being turned away, it's full: capital is capacity, so inject more from Harry's company.", check: S => (S.stats.market?.n?.mutual || 0) >= 150 }],
    outro: [['jon', 'neutral', 'We appear to have mistaken revenue for profit. An ancient and surprisingly persistent tradition.'], ['kristine', 'neutral', "Kristine. Reinsurance and capital. Your first July renewal is coming. We should talk."]] },
  { n: 12, title: 'The First of July', cast: ['kristine', 'rhys'], unlock: ['reinsurance'],
    intro: [['kristine', 'neutral', "The expected annual loss is manageable. The one-in-two-hundred-year loss is not."], ['kristine', 'thoughtful', "We've transferred a substantial portion of the catastrophe risk to the international reinsurance market."], ['rhys', 'amused', 'So if the mountain catches fire, someone in Switzerland has a bad afternoon?'], ['kristine', 'amused', 'Among others.']],
    steps: [
      { id: 'tower', obj: 'Open the reinsurance tower', t: "Open 'Mutual', then the 'Reinsurance' tab. The coloured blocks are layers of protection stacked on top of what we keep ourselves.", check: (S, ui) => ui.flags.towerViewed, where: { el: '#tMutual' } },
      { id: 'bind', obj: 'Buy a reinsurance programme', t: "Ask Kristine for a recommendation, adjust if you like, and press 'Bind programme'. Check the solvency figure: it needs to stay above 100%.", check: S => S.mutual && S.mutual.bound > 0 }],
    outro: [['kristine', 'neutral', "You've protected the individual buildings reasonably well. Now you've protected the insurer's balance sheet, too."]] },
  { n: 13, title: 'The Uninsurable Mountain', cast: ['ralph', 'alex', 'kristine', 'roxanne', 'jon'], unlock: ['subsidy', 'retrofit'], scripted: 'crisis',
    intro: [['ralph', 'concerned', "We're repricing the whole Snowy Mountains book. Our reinsurers have looked at the fire models and they want more."], ['roxanne', 'concerned', "If premiums jump, the people on the bush edge simply won't insure. Then one fire takes their savings and the town's recovery with it."], ['jon', 'neutral', "We've successfully converted a profitable insurance enterprise into a charitable organisation."], ['roxanne', 'amused', 'Without the tax advantages.']],
    steps: [
      { id: 'gap', obj: 'Get the protection gap below 20% while keeping solvency above 120%', t: "Tools: the Mutual's prices and risk-based dial, more capital, a targeted subsidy from the regional fund, and the bushfire retrofit programme in the 'Region' tab. Each one costs someone. The Mutual can only take on as many homes as its capital supports, so retrofits that make homes cheaper to insure go further than discounts. Let renewals run for about nine months so every household has decided, bind reinsurance on the first of July, and keep the solvency forecast on the Mutual's Overview above 120%.", check: S => gapMet(S) }],
    outro: [['kristine', 'relieved', 'The book is smaller in the places it should be and cheaper in the places that did the work.'], ['roxanne', 'enthusiastic', "And more people on the bush edge are insured. That's a better town."]] },
  { n: 14, title: 'The Great Alpine Expansion', cast: ['harry', 'ollie'], unlock: ['hilltop'],
    intro: [['harry', 'enthusiastic', "Hill Top Panorama. Sixty dwellings, a village centre, worker housing. I've had a render done."], ['ollie', 'concerned', "It's a long way from the water main, Haz."], ['harry', 'confident', "That's why I've got you, mate."]],
    steps: [{ id: 'big', obj: 'Complete at least 30 dwellings at Hill Top Panorama', t: "Everything you've learned applies: engineering, finance, insurance, mitigation. Several strategies can work. Plan it in stages if we can't fund it all at once. It's a long way from town services, so a small stage can lose money: the bank won't lend on that, but we can pay for it ourselves with a 100% equity share.", check: S => S.props.filter(p => p.owner === 'player' || p.projId).filter(p => S.projects.find(pr => pr.id === p.projId && pr.siteId === 'hilltop-panorama') && (p.status === 'complete' || p.status === 'sold')).reduce((s, p) => s + (TYPES[p.type]?.dwellings || 1), 0) >= 30, where: { site: 'hilltop-panorama' } }],
    outro: [['ollie', 'relieved', 'Ollie was right, for the record. About the water main.'], ['harry', 'enthusiastic', 'And Harry was right about the view.']] },
  { n: 15, title: 'Jindabyne 2050', cast: ['rhys'], unlock: ['all'], steps: [{ id: 'free', obj: 'Shape the region to 2050', t: "Everything's open. The scorecard in Reports keeps track of how we're doing, commercially and for the town. I'm still here if you need me.", check: () => false }], intro: [['rhys', 'enthusiastic', "That's the lot. From here it's up to you. Big or small, careful or bold: it's your mountain now."]] },
  // Act IV alternative route (chosen by the board instead of founding the Mutual). Runs after chapter 10, then goes to 14.
  { n: 16, title: 'A Safer Mountain', cast: ['roxanne', 'liam', 'ralph', 'jon'], unlock: [], scripted: 'crisis', route: 'retrofit', next: 14,
    intro: [['ralph', 'concerned', "We're repricing the whole Snowy Mountains book. Our reinsurers have looked at the fire models and they want more."], ['roxanne', 'thoughtful', "Then we make the homes cheaper to insure. Ember screens, gutter guards, cleared ground around the bush edge. The council will match whatever you put in."], ['liam', 'neutral', "Retrofits lower the modelled bushfire loss, so premiums fall and people stay insured. It's slow, but it compounds."], ['jon', 'neutral', "A rare proposal that makes the town safer and our own portfolio cheaper to insure. I'm suspicious, but I'll allow it."]],
    steps: [
      { id: 'fund', obj: 'Put money into the regional resilience fund', t: "Open Headquarters (the HQ button in the toolbar), go to the Funding tab and give to the regional resilience fund. If the board's resolution for this year hasn't been passed yet, the Board tab can approve a $1m gift instead. It's a gift to the town, so it leaves our accounts for good.", check: S => (S.policy?.contrib || 0) > 0, where: { el: '#tHQ' } },
      { id: 'retro', obj: 'Retrofit 300 homes on the bush edge', t: "Open 'Region' and fund the bushfire retrofit programme. The fund pays its share of each home; households pay the rest. The most exposed homes go first, and their bushfire premiums fall at renewal. To close Act IV, one home in ten across the region also has to be made safer, so you may need a few more than 300.", check: S => (S.retrofits || 0) >= 300, where: { el: '#tRegion' } },
      { id: 'cover', obj: 'Keep every property we hold insured through the crisis', t: "Insurers are repricing. Check Headquarters, Insurance, and renew or replace any cover that lapses. Retrofits make homes cheaper to insure, but they will not bring back an insurer that has left the region on their own; that is what a Mutual is for, and you can still found one.", check: S => { const h = S.props.filter(p => p.owner === 'player' && p.status !== 'construction' && p.status !== 'sold' && p.status !== 'destroyed'); return h.every(p => p.pol); }, where: { el: '#tHQ' } }],
    outro: [['roxanne', 'enthusiastic', "More people on the bush edge are insured, and the houses themselves are tougher. That's a better town."], ['ralph', 'neutral', "Our board noticed. The Snowy Mountains book is back on the approved list. For now."]] },
];
export const FEATURE_CH = {}; CHAPTERS.forEach(c => (c.unlock || []).forEach(u => FEATURE_CH[u] = c.n));
// Chapter 13's protection-gap target (V2 balance change): 20%, or a little above the gap just before the crisis if
// the region already had more uninsured homes than that. V1's 12% was below the pre-crisis gap in most games.
export const gapTarget = S => S.campaign.gapT ?? 0.2;
// met when the gap is below target, at least nine months of renewals have run since the crisis, reinsurance has been
// bound since it began, and the projected solvency at the next renewal is at least 120%
export const gapMet = S => { const m = S.mutual, d0 = S.campaign.flags.crisisDay ?? 0; return !!m && !m.dead && (S.stats.protectionGap ?? 1) < gapTarget(S) && S.day - d0 >= 270 && (m.bound || 0) > d0 && mutualSolvencyEst(S) >= 1.2; };
export function setGapTarget(S, gapBefore) { S.campaign.gapT = Math.max(0.2, Math.ceil(((gapBefore || 0) + 0.03) * 100) / 100); }
export function gapStep(S, ch) { const st = ch?.steps?.find(x => x.id === 'gap'); if (st) st.obj = `Get the protection gap below ${Math.round(gapTarget(S) * 100)}% while keeping solvency above 120%`; }
export const has = (S, f) => S.unlocked.ch >= (FEATURE_CH[f] ?? 1) || S.mode !== 'campaign';
export const chapter = S => CHAPTERS.find(c => c.n === S.campaign.ch) || CHAPTERS[CHAPTERS.length - 1];
export function fill(t, S, ui) {
  return t.replace(/\{(\w+)\}/g, (_, k) => { const v = ui.tpl?.[k]; if (v != null) return v; if (k === 'cash') return money(S.acc.dev.cash); return '…'; });
}

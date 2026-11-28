// The Alpine Chronicle: a fictional monthly local paper written from what actually happened in
// the simulation that month. Stories come from deterministic templates, so the same game
// always prints the same paper. Nothing here is real news.
import { money, pct, fmt, yearOf, monthOf, MONTHS } from '../core/util.js';
import { PERIL_NAME } from '../sim/hazard.js';

const pick = (arr, k) => arr[Math.abs(k) % arr.length];
const PERIL_KICK = { fire: 'Bushfire', rain: 'Flood', hail: 'Storm', wind: 'Wind' };
function catStory(e, k) {
  const big = e.gross > 2e7, unins = e.gross > 0 ? e.unins / e.gross : 0, kick = PERIL_KICK[e.p] || 'Weather';
  const h = e.p === 'fire' ? pick(big ? ['Fire front tears through the high country', 'Day of fire: ridge homes lost as blaze runs east', 'The mountain burns'] : ['Grassfire contained after anxious afternoon', 'Firefighters hold the line on the western ridges'], k)
    : e.p === 'rain' ? pick(big ? ['Creeks burst their banks across the district', 'Flood waters swamp low-lying streets'] : ['Heavy rain floods roads and paddocks', 'Downpour tests the drains'], k)
    : e.p === 'hail' ? pick(['Hail the size of golf balls shreds roofs', 'Ice storm leaves a trail of broken windows', 'Hailstorm batters the town'], k)
    : pick(['Gale brings down trees and powerlines', 'Destructive winds strip roofs across the district'], k);
  const p = [`${e.t}. ${fmt(e.n)} buildings were damaged${e.dest ? ` and ${fmt(e.dest)} destroyed` : ''}, with total damage estimated at ${money(e.gross)}.`,
    unins > 0.4 ? `Of that, ${money(e.unins)} (${pct(unins, 0)}) was not covered by insurance. Loss adjusters say many households had let policies lapse as premiums rose.` : `Insurers are expected to pay most of the bill. Uninsured losses, excesses and exclusions come to ${money(e.unins)}.`];
  if (e.player) p.push(`${e.player} of the damaged properties belong to local developer Harry's company, which says its claims are already lodged.`);
  return { kick, h, p, w: 100 + e.gross / 1e6 };
}
// Build the edition for the month ending on day d. S.log and S.notes are newest first.
export function edition(S, d = S.day) {
  const from = d - 30, k = Math.floor(d / 30) * 7 + (S.seed % 97), E = S.econ, stories = [];
  for (const e of S.log) { if (e.d < from) break; if (e.d < d && (e.n > 0 || e.p === 'fire')) stories.push(catStory(e, k + e.id)); }
  const notes = S.notes.filter(n => n.d >= from && n.d < d);
  for (const n of notes) { const t = n.t;
    if (/is finished/.test(t)) stories.push({ kick: 'Development', h: pick(['Keys handed over at new estate', 'New homes finished above the lake', "Harry's builders down tools: project complete"], k + n.id), p: [t, pick(['Neighbours say the build was quieter than expected.', 'Real-estate agents report strong interest.', 'The builder thanked the crew and the weather, in that order.'], k)], w: 40 });
    else if (/stopped writing new home insurance/.test(t)) stories.push({ kick: 'Insurance', h: 'Insurer quits the Snowy Mountains', p: [t, 'Households are being told to find new cover at their next renewal. Brokers warn prices elsewhere will be higher.'], w: 90 });
    else if (/plans lodged/.test(t)) stories.push({ kick: 'Planning', h: pick(['New development application lodged', 'Council receives fresh housing plans'], k + n.id), p: [t], w: 20 });
    else if (/Bought the land/.test(t)) stories.push({ kick: 'Property', h: pick(['Land changes hands above the lake', 'Developer snaps up another parcel'], k + n.id), p: [t, 'The price was not disclosed to the Chronicle but was, we are told, "a lot".'], w: 18 });
    else if (/Mutual has been wound up/.test(t)) stories.push({ kick: 'Insurance', h: 'Local insurer collapses', p: [t], w: 95 });
    else if (/forced the sale/.test(t)) stories.push({ kick: 'Business', h: 'Bank forces sale of developer property', p: [t, 'The company declined to comment.'], w: 50 });
    else if (/Key Worker Housing grant/.test(t)) stories.push({ kick: 'Housing', h: 'Grant backs new beds for seasonal workers', p: [t], w: 35 });
    else if (/retrofit/i.test(t)) stories.push({ kick: 'Community', h: 'Ember screens and gutter guards for the bush edge', p: [t], w: 30 });
  }
  const m = monthOf(d);
  if (S.mutual && S.mutual.founded >= from && S.mutual.founded < d) stories.push({ kick: 'Insurance', h: 'High Country Mutual opens its doors', p: ['A new locally owned insurer has started writing home policies across the district. Its founders promise to price each home on its own risk.', 'Rival insurers wished it luck, in a tone the Chronicle could not quite place.'], w: 80 });
  if (m === 0) stories.push({ kick: 'Weather', h: `Bureau outlook for ${yearOf(d)}`, p: [S.notes.find(n => n.d >= from - 1 && /Bureau's outlook/.test(n.t))?.t || 'The Bureau expects an ordinary year.'], w: 25 });
  if (m === 6 && S.reins?.news) stories.push({ kick: 'Markets', h: 'Global reinsurers set prices for the year', p: [S.reins.news, 'Local insurers buy their catastrophe protection overseas each July.'], w: 22 });
  const stress = E.housingStress;
  stories.push({ kick: 'Housing', h: stress > 1 ? pick(['Rental crisis: workers sleeping in cars', 'No room at the inn, or anywhere else'], k) : stress > 0.5 ? pick(['Rents climb again as winter approaches', 'Locals squeezed as holiday lets multiply'], k) : pick(['Rents steady across the district', 'A rare thing: a rental vacancy'], k),
    p: [`The median weekly rent is ${money(E.rentWk)}. ${stress > 0.5 ? 'Employers say they cannot fill jobs because staff have nowhere to live.' : 'Agents report a balanced market.'}`], w: 10 + stress * 30 });
  // everyday stories from the economy, so a quiet month still has a paper
  if (m >= 5 && m <= 8) { const q = E.snow ?? 1; stories.push({ kick: 'Snow', h: q > 1.15 ? pick(['Bumper snow brings record crowds', 'Best season in years, say lift operators'], k) : q < 0.8 ? pick(['Thin cover leaves the slopes bare', 'Snowmakers work overtime as the season disappoints'], k) : pick(['A solid start to the ski season', 'Snow arrives on cue'], k), p: [`Resorts report a ${q > 1.15 ? 'strong' : q < 0.8 ? 'weak' : 'normal'} season so far. Visitor numbers for the year are running at ${fmt(E.tourists)}.`], w: 15 }); }
  stories.push({ kick: 'Business', h: E.cash > 0.05 ? pick(['Rates bite as borrowing costs climb', 'Developers feel the squeeze from higher rates'], k + 3) : E.cash < 0.025 ? pick(['Cheap money fuels a building rush', 'Low rates bring buyers back'], k + 3) : pick(['Banks hold rates steady', 'Builders report steady demand'], k + 3),
    p: [`The cash rate is ${(E.cash * 100).toFixed(2)}%. Building costs are ${E.cci > 1.05 ? 'up sharply on last year as tradies stay scarce' : 'roughly where they were'}.`], w: 8 });
  const gap = S.stats.protectionGap || 0, lastGap = S.news?.[0]?.fig?.gap;
  if (gap > 0.12 && (lastGap == null || Math.abs(gap - lastGap) > 0.02 || m % 4 === 0)) { const rising = lastGap != null && gap > lastGap + 0.01, falling = lastGap != null && gap < lastGap - 0.01;
    const h = gap >= 0.45 ? 'Half the district\'s homes now uninsured' : rising ? pick(['The protection gap widens', 'More households drop their cover'], k + 5) : falling ? pick(['More households insured again', 'The protection gap narrows'], k + 5) : `One in ${Math.max(2, Math.round(1 / gap))} homes uninsured, brokers warn`;
    stories.push({ kick: 'Insurance', h, p: [`About ${pct(gap, 0)} of homes in the district have no building insurance${lastGap != null ? `, ${rising ? 'up' : falling ? 'down' : 'about the same as'} ${rising || falling ? 'from ' + pct(lastGap, 0) : 'last month'}` : ''}. Most uninsured households say the premium was simply too high.`], w: 9 + gap * 30 + (rising || falling ? 8 : 0) }); }
  stories.sort((a, b) => b.w - a.w);
  const lead = stories[0], side = stories.slice(1, 4);
  return { d, no: Math.floor(d / 30) + 1, lead, side, fig: { rent: E.rentWk, tourists: E.tourists, gap: S.stats.protectionGap || 0, price: E.priceIdx } };
}
export function publish(S) { const ed = edition(S); S.news = S.news || []; S.news.unshift(ed); if (S.news.length > 60) S.news.length = 60; return ed; }
export const issueDate = d => `${MONTHS[monthOf(d)]} ${yearOf(d)}`;

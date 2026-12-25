// Strategic ambitions (victory paths), act milestones and the board's stress test.
// Everything here only READS the simulation state, so it cannot change financial results.
// Targets are design choices, calibrated with headless runs (see docs/V2_TESTS.md) and
// documented in the game, so the player can see exactly what is being measured.
import { TYPES } from './catalog.js';
import { clamp } from '../core/util.js';
import { capOf } from './game.js';

const units = (S, pr) => pr.units.map(id => S.props.find(p => p.id === id)).filter(Boolean);
export function projectProfit(S, pr) {
  if (pr.stage === 'approval' || pr.stage === 'construction') return { done: false, profit: (pr.est.profit || 0) - (pr.overrun || 0), cost: pr.est.tdc + (pr.overrun || 0) };
  let rev = 0; for (const u of units(S, pr)) rev += u.salePrice ? u.salePrice : (u.owner === 'player' ? (u.mv || 0) * (1 - (u.dmg || 0)) : 0);
  const cost = pr.est.tdc + (pr.overrun || 0); return { done: true, profit: rev + (pr.grant || 0) - cost, cost };
}
export function metrics(S) {
  const st = S.stats || {}, nw = st.netWorth || 0, nw0 = S.nw0 || Math.max(1, nw), debtV = S.loans.reduce((s, l) => s + l.bal, 0);
  let dwellings = 0, workerBeds = 0, localHomes = 0, tourism = 0, held = 0, heldIns = 0;
  for (const p of S.props) { if (!p.projId || p.status === 'construction') continue; const ty = TYPES[p.type] || {}; dwellings += ty.dwellings || 1;
    if (p.type === 'worker' && p.owner === 'player') workerBeds += ty.beds || 24;
    if (['house', 'townhouse', 'apartments'].includes(p.type) && (p.tenure === 'sell' || p.tenure === 'rent')) localHomes += ty.dwellings || 1;
    if (ty.seg === 'T' || p.type === 'chalet') tourism++;
    if (p.owner === 'player' && p.status !== 'sold' && !p.soldDay) { held++; if (p.pol) heldIns++; } }
  const done = S.projects.filter(pr => pr.stage === 'done' || pr.stage === 'complete'), prof = done.map(pr => projectProfit(S, pr));
  const avgMargin = prof.length ? prof.reduce((s, x) => s + x.profit, 0) / Math.max(1, prof.reduce((s, x) => s + x.cost, 0)) : 0;
  const pipeline = S.projects.reduce((s, pr) => s + projectProfit(S, pr).profit, 0);
  let homes = 0, safer = 0; for (const p of S.props) { if (p.kind !== 'home' || p.status === 'construction') continue; homes++; if (p.mit && Object.values(p.mit).some(Boolean)) safer++; }
  const gross = S.log.reduce((s, e) => s + (e.gross || 0), 0), unins = S.log.reduce((s, e) => s + (e.unins || 0), 0);
  const m = S.mutual && !S.mutual.dead ? S.mutual : null, fy = m ? (m.fy || m.ytd) : null;
  const lossRatio = fy && fy.prem > 0 ? ((fy.att || 0) + (fy.cat || 0)) / fy.prem : null;
  const policies = m ? S.props.filter(p => p.pol && p.pol.ins === 'mutual').length : 0;
  return { nw, nw0, debt: debtV, gearing: debtV / Math.max(1, nw + debtV), dwellings, workerBeds, localHomes, tourism, held, heldIns, insuredShare: held ? heldIns / held : done.length ? 1 : null,
    avgMargin, completed: done.length, pipeline, started: S.projects.length, safer: homes ? safer / homes : 0, retrofits: S.retrofits || 0, gap: st.protectionGap || 0, stress: S.econ.housingStress,
    unInsShare: gross > 0 ? unins / gross : null, gross, mutual: !!m, mcap: m ? capOf(S) : 0, policies, solv: m ? (m.solv ?? null) : null, price: m ? m.price : 0, lossRatio, cash: S.acc.dev.cash };
}
// --- criteria helpers
// v == null means 'not measurable yet' (nothing built, no catastrophe yet): it scores nothing and shows a dash
const dash = f => v => v == null ? '—' : f(v);
const ge = (label, v, t, fmt, why) => v == null ? { label, v, t, fmt: dash(fmt), op: '≥', ok: false, p: 0, why } : ({ label, v, t, fmt: dash(fmt), op: '≥', ok: v >= t, p: clamp(t > 0 ? v / t : 1, 0, 1), why });
const le = (label, v, t, fmt, why) => v == null ? { label, v, t, fmt: dash(fmt), op: '≤', ok: false, p: 0, why } : ({ label, v, t, fmt: dash(fmt), op: '≤', ok: v <= t, p: v <= t ? 1 : clamp(t / Math.max(1e-9, v), 0, 1), why });
const M$ = v => '$' + (Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1) + 'm' : Math.round(v / 1e3) + 'k'), P = v => Math.round(v * 100) + '%', N = v => Math.round(v).toLocaleString('en-AU');
export const PATHS = [
  { k: 'magnate', name: 'Property Magnate', who: 'harry', blurb: "Build the biggest, most profitable development company in the Snowy Mountains, without drowning in debt.",
    crit: (x, S) => [ge('Net assets', x.nw, Math.max(90e6, x.nw0 * 20), M$, 'What the company owns minus what it owes.'), ge('Dwellings completed', x.dwellings, 180, N, 'Homes, units and beds you have finished.'),
      le('Debt as a share of assets', x.gearing, 0.55, P, 'Banks and the board get nervous above about half.'), ge('Average margin on finished projects', x.avgMargin, 0.15, P, 'Profit divided by total cost, across completed projects.')] },
  { k: 'titan', name: 'Insurance Titan', who: 'kristine', blurb: "Turn High Country Mutual into a strong regional insurer that prices honestly and survives the worst year.",
    crit: (x) => [ge('Mutual capital', x.mcap, 20e6, M$, 'Money set aside to pay claims.'), ge('Policies in force', x.policies, 1100, N, 'Homes the Mutual insures.'),
      ge('Solvency', x.solv, 1.5, P, 'Capital ÷ the regulator’s requirement.'), ge('Price vs technical rate', x.price, 1.0, P, 'Below 100% means selling cover for less than the risk costs. No prizes for that.'),
      le('Loss ratio, last year', x.lossRatio, 0.75, P, 'Claims ÷ premiums. Needs at least one full year.')] },
  { k: 'community', name: 'Community Builder', who: 'roxanne', blurb: "Make Jindabyne a place where the people who keep it running can afford to live, and can get insured.",
    crit: (x) => [ge('Worker beds you provide', x.workerBeds, 144, N, 'Beds in worker accommodation you own.'), ge('Homes for locals built', x.localHomes, 80, N, 'Houses, townhouses and apartments sold or let long-term.'),
      le('Housing stress', x.stress, 0.9, v => v.toFixed(2), '0 is comfortable, 1.5 is a crisis. Without new homes it climbs past 1.3 by the 2040s.'), le('Homes with no insurance', x.gap, 0.15, P, 'The protection gap across the region.')] },
  { k: 'resilience', name: 'Resilience Architect', who: 'liam', blurb: "Prepare the region so that when the mountain burns, homes survive, cover holds and nobody is ruined.",
    crit: (x, S) => [ge('Homes made safer', x.safer, 0.25, P, 'Share of all homes with fire breaks, retrofits or other mitigation.'), ge('Your properties insured', x.insuredShare, 1, P, 'Every finished property you hold.'),
      le('Share of disaster damage uninsured', x.unInsShare, 0.3, P, 'Across every catastrophe so far. Zero if none yet.'), ge('Board stress test', x.completed ? (stressTest(S).pass ? 1 : 0) : null, 1, v => v ? 'Passed' : 'Not yet', 'See Headquarters, Risk.')] },
];
export const DYNASTY = { k: 'dynasty', name: 'Mountainside Dynasty', who: 'jon', blurb: "Excel at everything: at least 75% progress on all four ambitions at once. Very hard." };
export function pathStatus(S) {
  const x = metrics(S), out = {};
  for (const p of PATHS) { const c = p.crit(x, S); if (!x.completed) for (const q of c) if (q.op === '≤') { q.p = 0; q.ok = false; q.wait = 1; } out[p.k] = { ...p, c, p: c.reduce((s, q) => s + q.p, 0) / c.length, ok: c.every(q => q.ok) }; }
  const mins = PATHS.map(p => out[p.k].p); out.dynasty = { ...DYNASTY, c: PATHS.map(p => ({ label: p.name, v: out[p.k].p, t: 0.75, fmt: P, op: '≥', ok: out[p.k].p >= 0.75, p: clamp(out[p.k].p / 0.75, 0, 1) })), p: Math.min(...mins) / 0.75 > 1 ? 1 : Math.min(...mins) / 0.75, ok: mins.every(v => v >= 0.75) };
  return { x, paths: out };
}
// --- the board's stress test: would the company (and the Mutual) survive a very bad year?
export function stressTest(S) {
  const x = metrics(S), tests = [
    { label: 'Every finished property insured', ok: x.insuredShare === 1 },
    { label: 'Cash buffer of at least 10% of debt plus $250k', ok: x.cash >= x.debt * 0.1 + 250e3, v: x.cash, t: x.debt * 0.1 + 250e3 },
    { label: 'Debt no more than 60% of assets', ok: x.gearing <= 0.6 },
  ];
  if (x.mutual) tests.push({ label: 'Mutual solvency at least 120%', ok: (x.solv ?? 0) >= 1.2 });
  return { tests, pass: tests.every(t => t.ok) };
}
// --- acts: each has measurable milestones; the act ends when its chapters and milestones are done
// projects lodged or being built whose type passes f (metrics() only counts finished buildings)
const underWay = (S, f) => S.projects.filter(pr => (pr.stage === 'approval' || pr.stage === 'construction') && f(pr.plan.type)).length;
export const ACTS = [
  { n: 1, title: 'The First Million', ch: [1, 2, 3, 4, 5, 6], art: 'dawn', kicker: 'Act I',
    brief: [['harry', 'enthusiastic', "Here's the plan. One good project on Mountainside, sold well, and the banks start taking our calls. A million in profit and we're a real company."], ['leila', 'neutral', "A million in profit, made or locked in. Not a million in revenue. I'll be checking."], ['rhys', 'neutral', "Your next step is always in the panel top left. Long-term goal underneath."]],
    ms: (x, S) => [ge('Finish and sell or let your first project', x.completed, 1, N), ge('Profit made, plus profit expected on projects under way', x.pipeline, 1e6, M$), ge('Loans in good standing and cash above zero', (x.cash >= 0 && !S.loans.some(l => l.status === 'breach')) ? 1 : 0, 1, v => v ? 'Yes' : 'No')],
    reward: { text: 'The bank offers better terms: construction loans 0.25% cheaper.', apply: S => { S.policy.rateAdj = (S.policy.rateAdj || 0) - 0.0025; } } },
  { n: 2, title: 'The Alpine Boom', ch: [7, 8], art: 'dusk', kicker: 'Act II',
    brief: [['roxanne', 'thoughtful', "The ski fields are booming and the town can't house its own workers. There's money in that, and a problem."], ['harry', 'confident', 'Chalets. Lodges. A hotel with a view of everything.'], ['ralph', 'neutral', "And insurance on all of it, Harry. My board reads the fire maps too."]],
    ms: (x, S) => [ge('Projects started', x.started, 3, N), ge('A tourism or worker property built or under way', x.tourism + (x.workerBeds > 0 ? 1 : 0) + underWay(S, t => TYPES[t]?.seg === 'T' || t === 'chalet' || t === 'worker'), 1, N), ge('Every finished property you hold insured', x.insuredShare ?? 1, 1, P), ge('Net assets', x.nw, x.nw0 + 2e6, M$)],
    reward: { text: 'Your reputation brings buyers: sales demand +10% for a year.', apply: S => { S.policy.boost = 0.1; S.policy.boostUntil = S.day + 360; } } },
  { n: 3, title: 'The Mountain Burns', ch: [9, 10], art: 'aftermath', kicker: 'Act III',
    brief: [['liam', 'concerned', "Dry winter, early heat, the grass has cured. If something starts on the western ridges, it will run."], ['alex', 'neutral', "Whatever cover you have when the warning goes up is what you'll have. Check it now."]],
    ms: (x, S) => [ge('Come through the fire season', S.log.some(e => e.p === 'fire') || S.campaign.flags?.fireSeason ? 1 : 0, 1, v => v ? 'Yes' : 'Not yet'), ge('All your claims settled', S.claims.filter(c => c.owner === 'player' && c.status === 'open').length === 0 ? 1 : 0, 1, v => v ? 'Yes' : 'No'), ge('Cash above zero', x.cash >= 0 ? 1 : 0, 1, v => v ? 'Yes' : 'No')],
    reward: { text: 'The council thanks you with a $500k community resilience fund for retrofits.', apply: S => { S.policy.resFund = (S.policy.resFund || 0) + 1; } } },
  { n: 4, title: 'The Protection Gap', ch: [11, 12, 13, 16], art: 'boardroom', kicker: 'Act IV',
    brief: [['kristine', 'thoughtful', "The big insurers are pulling back. Either somebody local carries this risk, properly capitalised, or a lot of people go without."], ['jon', 'neutral', "There are two ways at this. Start your own Mutual, or make the town safe enough that the market comes back. The board will decide."], ['roxanne', 'thoughtful', "The resilience route asks a different question: what can we reduce before the next loss?"], ['harry', 'thoughtful', "Then let's be honest about what we're choosing, and what we can afford to stand behind."]],
    ms: (x, S) => S.campaign.route === 'retrofit' ? [ge('Homes retrofitted', x.retrofits, 300, N), ge('Homes in the region made safer', x.safer, 0.1, P), ge('Every finished property you hold insured', x.insuredShare ?? 1, 1, P)]
      : [le('Homes with no insurance', x.gap, S.campaign.gapT ?? Math.max(0.2, Math.ceil(((x.gap || 0) + 0.03) * 100) / 100) /* the same rule chapter 13 sets its target by, so the two agree */, P), ge('Mutual solvency', x.solv ?? 0, 1.2, P)],
    reward: { text: 'Regulators and reinsurers trust you: reinsurance 10% cheaper at renewal, and the Insurance Titan ambition is in reach.', apply: S => { S.reins.mult *= 0.9; } } },
  { n: 5, title: 'The Last Frontier', ch: [14], art: 'dusk', kicker: 'Act V',
    brief: [['harry', 'enthusiastic', "Hill Top Panorama. The last big site above the lake. This is the one they'll remember."], ['jon', 'thoughtful', "Or remember us for something else. Pick a landmark that fits what we've become, then prove we'd survive a terrible year."]],
    ms: (x, S) => [landmark(x, S), ge('Pass the board stress test', stressTest(S).pass ? 1 : 0, 1, v => v ? 'Passed' : 'Not yet')],
    reward: { text: 'The board gives you a free hand to 2050.', apply: () => {} } },
  { n: 6, title: 'Your Legacy', ch: [15], art: 'dusk', kicker: '2027–2050',
    brief: [['jon', 'neutral', "Twenty-odd years to 2050. The board will judge the whole record: the company, the Mutual, the town. Choose what you want to be remembered for."]],
    ms: (x, S) => [ge('Reach 2050', S.day, 23 * 360, v => String(2027 + Math.floor(v / 360)))], reward: null },
];
export const LANDMARKS = { magnate: 'Complete 30 dwellings at Hill Top Panorama', titan: 'Grow the Mutual to 800 policies at 150% solvency', community: 'Provide 120 worker beds', resilience: 'Retrofit 300 homes' };
function landmark(x, S) {
  const k = S.campaign.landmark || 'magnate';
  if (k === 'titan') return ge(LANDMARKS.titan, Math.min(x.policies / 800, (x.solv ?? 0) / 1.5), 1, P);
  if (k === 'community') return ge(LANDMARKS.community, x.workerBeds, 120, N);
  if (k === 'resilience') return ge(LANDMARKS.resilience, x.retrofits, 300, N);
  const hill = S.projects.filter(pr => pr.siteId === 'hilltop-panorama').reduce((s, pr) => s + units(S, pr).filter(u => u.status !== 'construction').reduce((a, u) => a + (TYPES[u.type]?.dwellings || 1), 0), 0);
  return ge(LANDMARKS.magnate, hill, 30, N);
}
export const actOf = S => ACTS.find(a => a.ch.includes(S.campaign.ch)) || ACTS[ACTS.length - 1];
export function actStatus(S) { const a = actOf(S), x = metrics(S), ms = a.ms(x, S); return { act: a, ms, ok: ms.every(m => m.ok), p: ms.reduce((s, m) => s + m.p, 0) / ms.length }; }
// Chapter 14's single step follows the landmark chosen for Act V.
export function landmarkStep(S, ch) { const st = ch?.steps?.[0]; if (!st) return; const k = S.campaign.landmark || 'magnate'; st.obj = LANDMARKS[k]; st.check = S2 => landmark(metrics(S2), S2).ok; if (k !== 'magnate') st.where = null; }

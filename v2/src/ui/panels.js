// Side-panel screens: site inspection, development planner, finance, insurance, claims,
// the Mutual (pricing, reinsurance tower, catastrophe model), region and reports.
import { score } from '../sim/score.js';
import { money, moneyFull, pct, fmt, dateStr, monthStr, yearOf, monthOf, MONTHS, esc, clamp } from '../core/util.js';
import * as T from '../geo/terrain.js';
import { TYPES, STANDARDS, MITIGATION, TENURE, SITES, INSURERS } from '../sim/catalog.js';
import * as D from '../sim/develop.js';
import { modelRates, techCost, insurerQuote, mutualQuote, mutualCapacity, mutualSolvencyEst, MUTUAL_CAP_LIMIT, underwrite, OUTCOME_TEXT, chooseCover, wtpOf, EXPENSE_RATIO, declineReason } from '../sim/insurance.js';
import { siteHaz, objEAL, PERIL_NAME } from '../sim/hazard.js';
import { siteById, buyLand, startProject, bindPlayerCover, foundMutual, capOf, bindReinsurance, retrofit, RETROFIT_COST, devNetWorth, transfer, post, note, quotesFor, ENTITIES, reconcile, lodgeCheck, overdraftLimit, spendable, ownCommitted, workoutOffer, workout } from '../sim/game.js';
import { riskObjs } from '../sim/context.js';
import { RPS } from '../sim/cat.js';
import { has } from '../story/campaign.js';
import { $, $$, face, say, kv, badge, bar, lineChart, shareBar, damageIcon, nameOf } from './kit.js';
import { planViews } from '../sim/board.js';

const INS_NAME = k => k === 'mutual' ? 'High Country Mutual' : INSURERS[k]?.name || '—';
const INS_COL = k => k === 'mutual' ? '#2f9a7a' : INSURERS[k]?.col || '#888';
export const typeOk = (S, t) => S.mode !== 'campaign' || TYPES[t].ch <= S.unlocked.ch;
export const fireEmbargo = S => S.events.some(e => e.p === 'fire' && (e.state === 'warned' || e.state === 'striking'));
const siteState = (S, s) => S.projects.some(p => p.siteId === s.id && p.stage !== 'done') ? 'building' : S.sites[s.id]?.owned ? 'owned' : '';
export function siteAnalysis(A, s) { const c = A.cache || (A.cache = {}); return c['a' + s.id] || (c['a' + s.id] = T.analyseSite(s)); }
const unitLabel = (S, u) => { const pr = S.projects.find(p => p.id === u.projId); const k = pr ? pr.units.indexOf(u.id) + 1 : 0; return `${pr ? pr.name : 'Property'} · ${TYPES[u.type]?.name || 'Building'} ${k ? '#' + k : ''}`; };

// a standard house used to talk about a site's hazards
function siteHazardSummary(A, s, a) {
  const { G, lib } = A.ctx, R = modelRates(A.S); const p = { id: -1, gx: s.x, gy: s.y, V: 8e5, std: 'std', mit: {}, dTown: a.dTown, kind: 'home' };
  const t = techCost(G, lib, R, p, 2000, 8e5); const h = siteHaz(G, s.x, s.y); return { t, h };
}

// ------------------------------------------------------------ site panel ----
export function sitePanel(A, id) {
  const S = A.S, s = siteById(S, id); if (!s) return null; const a = siteAnalysis(A, s), st = S.sites[s.id] || {}, own = st.owned;
  const land = D.landPrice(S, a); A.ui.tpl.slope = a.slope.toFixed(1); A.ui.tpl.land = money(land);
  const locked = S.mode === 'campaign' && s.ch > S.unlocked.ch;
  const proj = S.projects.filter(p => p.siteId === s.id);
  // what is left of the land: a site that is full cannot be built on again, and one that is full and sold is no longer ours
  const fits = s.types.some(t => D.siteCap(S, s, a, t, {}) >= 1), soldOut = own && !fits && proj.every(p => p.stage === 'done'), room = D.siteRoom(S, s, a);
  let body = `<p class="sub">${esc(s.pitch)} <i>(${s.who}'s pick)</i></p>`;
  body += `<h3>The land <span class="who">from the 30 m elevation model and land-cover data</span></h3><div id="siteFacts">${kv([
    ['Area', `${(a.area / 1e4).toFixed(1)} ha (${a.cells.length} grid cells)`], ['Elevation', `${Math.round(a.elev)} m above sea level`], ['Average slope', `${a.slope.toFixed(1)}° (steepest ${a.slopeMax.toFixed(0)}°)`, 'slope'],
    ['Faces', `${T.compass(a.aspect)} (${Math.round(a.aspect)}°)`], ['Lake views', `${Math.round(a.view * 100)}% of bearings`], ['Land cover', a.lcName], ['Tree cover', pct(a.tree, 0)],
    ['Height above nearest drainage line', `${a.hand.toFixed(1)} m`], ['To the nearest road', `${Math.round(a.dRoad)} m`], ['To Jindabyne town centre', `${(a.dTown / 1000).toFixed(1)} km`], ['To the lake shore', `${Math.round(a.dLake)} m`],
    a.existing ? ['Existing buildings on the land', a.existing] : null])}</div>`;
  body += `<p class="sub" style="font-size:11.5px">Terrain: Copernicus GLO-30 DEM. Imagery: Copernicus Sentinel-2 (March 2024). Land cover: ESA WorldCover 2021. Roads and buildings: OpenStreetMap via Overture Maps. The site and its name are fictional development opportunities; nothing here describes a real owner or a real valuation.</p>`;
  if (has(S, 'insuranceMaps') || has(S, 'insurance')) { const { t, h } = siteHazardSummary(A, s, a); body += `<h3>Hazards <span class="who">our catastrophe model, for a standard $800k house</span></h3>${kv([['Expected annual loss', `${money(t.cat)} a year (${pct(t.catRate, 2)} of rebuild cost)`, 'eal'],
    ['Bushfire', money(t.byPeril.fire)], ['Flood and landslip', money(t.byPeril.rain)], ['Hail', money(t.byPeril.hail)], ['Wind', money(t.byPeril.wind)], ['Landslip susceptibility', `${Math.round(h.susc * 100)} / 100`]])}<p class="sub" style="font-size:11.5px">Modelled game estimates. Not a real hazard assessment.</p>`; }
  if (own) body += `<h3>The land</h3>${kv([['Owner', soldOut ? 'Sold with the buildings on it' : 'Us'], ['Room left', !fits ? 'None: it is fully built on' : room > 0.98 ? 'All of it' : `About ${Math.round(room * 100)}% of the site`], ['Cash available', money(S.acc.dev.cash)]])}`;
  else body += `<h3>Price</h3>${kv([['Asking price (simulated)', money(land)], [`Stamp duty (${pct(D.stampDuty(S, land) / Math.max(1, land), 1)} on the NSW scale)`, money(D.stampDuty(S, land)), 'stamp'], ['Cash available', money(S.acc.dev.cash)]])}`;
  if (A.ui.liam?.[s.id]) body += A.ui.liam[s.id];
  for (const pr of proj) body += `<div class="note blue"><b>${esc(pr.name)}:</b> ${pr.units.length} × ${TYPES[pr.plan.type].name.toLowerCase()} · ${pr.stage === 'approval' ? 'awaiting approval' : pr.stage === 'construction' ? Math.round(pr.progress * 100) + '% built' : pr.stage === 'complete' ? 'complete' : 'sold out'}</div>`;
  let foot = '<div class="row">';
  if (locked) foot += `<span class="badge">Unlocks in chapter ${s.ch}</span>`;
  else if (!own) foot += `<button class="btn go" id="btnBuy" data-act="buy" ${has(S, 'buy') ? '' : 'disabled'}>Buy the land · ${money(land + D.stampDuty(S, land))}</button>`;
  if (own && has(S, 'plan') && fits) foot += `<button class="btn" id="btnPlan" data-act="plan">${proj.length ? 'Plan the next stage' : 'Plan a development'}</button>`;
  if (own && !fits) foot += `<span class="badge">${soldOut ? 'Built out and sold' : 'Fully built on'}</span>`;
  if (!own && !locked && has(S, 'plan')) foot += `<button class="btn sec" id="btnPlan" data-act="plan" title="Work out what we could build here, and what it would make, before buying the land">Feasibility before we buy</button>`;
  if (has(S, 'engineering') && !locked) foot += `<button class="btn sec" id="btnLiam" data-act="liam">${face('liam', 'thoughtful', 22)} Ask Liam</button>`;
  if (has(S, 'heli') && !locked) foot += `<button class="btn sec" data-act="survey">Fly over it</button>`;
  foot += '</div>';
  return { title: s.name, sub: soldOut ? 'Built out and sold' : own ? 'We own this land' : locked ? 'Not available yet' : 'For sale (simulated)', body, foot,
    acts: {
      buy: () => { const r = buyLand(S, s, a); if (!r.ok) A.toast(r.why, 'alarm', 'leila'); else { A.toast(`Bought ${s.name}.`, 'good', 'harry'); A.refreshPins(); A.sound('buy'); } A.render(); },
      plan: () => A.openSite(s.id, 'plan'),
      liam: () => { const mine = A.ui.plan?.siteId === s.id ? A.ui.plan : null, lt = mine ? mine.type : s.types.includes('house') ? 'house' : s.types[0], ln = mine ? mine.units : 4; const e = D.engineering(S, a, lt, ln, {}); A.ui.flags['liam_' + s.id] = 1; A.ui.liam = A.ui.liam || {};
        const v = { gentle: "It's gentle. Standard slab-on-ground, minimal cut and fill. This is a nice easy site.", moderate: "Moderate slope. Some cut and fill and a few small retaining walls. Nothing scary.", steep: "It's steep. We'll need engineered retaining walls, stepped footings and careful drainage. That costs real money.", 'very-steep': "Very steep. Every house needs piers or a suspended slab, big retaining walls and drainage designed by someone who's done it before. And it needs to be certified." }[e.verdict];
        A.ui.liam[s.id] = `<div id="liamSays">` + say('liam', e.verdict === 'gentle' ? 'neutral' : 'thoughtful', `${v} For ${ln === 4 ? 'four' : ln} ${ln > 1 ? TYPES[lt].plural : TYPES[lt].name.toLowerCase()}, site works come to about <b>${money(e.siteworks)}</b> (${money(e.perUnit)} a lot), roads <b>${money(e.road)}</b>${a.dRoad > 150 ? ` because the nearest road is ${Math.round(a.dRoad)} m away` : ''}, and services and council contributions <b>${money(e.services)}</b>.${e.retainingAdvised ? ' I would budget for engineered retaining.' : ''}${e.drainageAdvised ? ' Water collects through here: I would put in better stormwater drainage.' : ''}`) + '</div>'; A.render(); $('#liamSays')?.scrollIntoView({ block: 'nearest' }); },
      survey: () => A.flyHeli('site', s),
    } };
}

// ------------------------------------------------------------ the planner ----
function planDefaults(S, s, a) { const types = s.types.filter(t => typeOk(S, t)); const type = types.find(t => D.siteCap(S, s, a, t, {}) >= 1) || types[0] || 'house'; const n = Math.max(1, Math.min(D.siteCap(S, s, a, type, {}), type === 'house' ? 4 : 2));
  return { siteId: s.id, type, units: n, std: 'std', mit: {}, tenure: 'sell', X: 2000, equityShare: 0.4 }; }
function tempUnits(A, s, a, plan, est) {
  const L = D.layoutUnits(T, s, a, plan.type, plan.units, A.S.props.filter(p => Math.hypot(p.gx - s.x, p.gy - s.y) < s.r + 2));
  return L.map((u, i) => ({ id: -(i + 1) - s.x * 1000, gx: u.gx, gy: u.gy, devSlope: u.slope, V: Math.round(est.unitBuild), std: plan.std, mit: plan.mit, dTown: a.dTown, kind: 'home', type: plan.type }));
}
export function coverQuotes(A, s, a, plan, est, uw) {
  const S = A.S, { G, lib } = A.ctx, R = modelRates(S), units = tempUnits(A, s, a, plan, est), out = {};
  Object.defineProperty(out, '_why', { value: {}, enumerable: false }); // why an insurer said no (not a quote, so not listed with them)
  const X0 = uw && uw.outcome === 'excess' ? Math.max(10000, plan.X) : plan.X;
  for (const k of [...Object.keys(INSURERS), ...(S.mutual && !S.mutual.dead ? ['mutual'] : [])]) {
    let tot = 0, ok = true, why = ''; const excl = k === 'sag' && uw ? { slip: uw.exclSlip, rain: uw.exclFlood } : {};
    if (k === 'sag' && uw && ['declined', 'referral', 'mitigation'].includes(uw.outcome)) ok = false;
    if (k === 'sag' && !uw) ok = false;
    for (const u of units) { if (!ok) break; const X = k === 'sag' ? X0 : plan.X; const t = techCost(G, lib, R, u, X, u.V, excl); const q = k === 'mutual' ? mutualQuote(S, t, u)?.prem : insurerQuote(S, k, t, u, X); if (q == null) { ok = false; why = k === 'mutual' ? 'the Mutual is full: its capital will not support more homes' : declineReason(S, k, t, u); } else tot += q; }
    if (!ok && why) out._why[k] = why;
    const cwF = { sag: 1, meridian: 0.85, summit: 1.7, mutual: 1.05 }[k];
    out[k] = ok ? { annual: Math.round(tot), cw: Math.round(est.cwIns * cwF), X: k === 'sag' ? X0 : plan.X, excl } : null;
  }
  return out;
}
export function planPanel(A, id) {
  const S = A.S, s = siteById(S, id), a = siteAnalysis(A, s), ui = A.ui;
  if (!ui.plan || ui.plan.siteId !== id) { ui.plan = planDefaults(S, s, a); ui.uw = null; ui.planCover = null; }
  const plan = ui.plan, ty = TYPES[plan.type], cap = Math.max(1, D.siteCap(S, s, a, plan.type, plan.mit)), own = !!S.sites[s.id]?.owned, staged = S.projects.some(p => p.siteId === s.id);
  plan.units = clamp(plan.units, 1, cap); if (!ty.tenure.includes(plan.tenure)) plan.tenure = ty.tenure[0];
  const hz = has(S, 'insurance') ? siteHazardSummary(A, s, a).t.catRate : 0;
  const est = D.estimate(S, s, a, plan, { hazRate: hz }); ui.est = est;
  ui.tpl.margin = pct(est.margin, 1); ui.tpl.months = est.months;
  const tab = ui.planTab || 'design';
  const tabs = [['design', 'Design (Ollie)'], has(S, 'engineering') && ['risk', 'Engineering (Liam)'], has(S, 'insurance') && ['insure', 'Insurance (Alex)'], has(S, 'finance') && ['finance', 'Finance (Leila)']].filter(Boolean);
  let body = '';
  if (tab === 'design') {
    body += `<h3>What to build</h3><div class="catalog" id="planType">${s.types.map(t => { const T2 = TYPES[t], img = A.previews?.[t]; return `<button class="pcard chip ${plan.type === t ? 'on' : ''}" data-act="type" data-v="${t}" ${typeOk(S, t) ? '' : 'disabled title="Unlocks later in the campaign"'} aria-pressed="${plan.type === t}">${img ? `<img src="${img}" alt="">` : '<span class="ph0"></span>'}<span class="pc"><b>${T2.name}</b><small>${T2.perBed || t === 'worker' ? T2.beds + ' beds' : T2.dwellings > 1 ? T2.dwellings + ' homes' : T2.rooms ? T2.rooms + ' rooms' : T2.beds ? T2.beds + ' bedrooms' : ''} · ${T2.months} months · ${money(D.constructionCost(S, a, t, 'std'))} to build</small></span></button>`; }).join('')}</div><p class="sub">${esc(ty.desc)} <i>Pictures are the game's own 3D models.</i></p>`;
    body += `<h3>How many <span class="who">${staged ? `the rest of this site fits up to ${cap} more` : `this site fits up to ${cap}`}</span></h3><input type="range" min="1" max="${cap}" value="${plan.units}" data-in="units" aria-label="Number of buildings"><div class="row"><b>${plan.units} × ${ty.name.toLowerCase()}</b>${ty.dwellings > 1 ? `<span class="sub">(${plan.units * ty.dwellings} ${plan.type === 'worker' ? 'beds' : 'dwellings'})</span>` : ''}</div>`;
    body += `<h3>Construction standard</h3><div class="chips" id="planStd">${Object.entries(STANDARDS).map(([k, v]) => `<button class="chip ${plan.std === k ? 'on' : ''}" data-act="std" data-v="${k}" ${k === 'std' || has(S, 'standards') ? '' : 'disabled'}>${v.name}</button>`).join('')}</div><p class="sub" data-g="bal">BAL ratings are Australia's bushfire construction levels. Higher levels cost more but burn far less. <a class="gq" data-g="bal">?</a></p>`;
    if (has(S, 'tenure') || ty.tenure.length === 1) body += `<h3>What we do with it</h3><div class="chips" id="planTenure">${ty.tenure.map(k => `<button class="chip ${plan.tenure === k ? 'on' : ''}" data-act="tenure" data-v="${k}">${TENURE[k].name}</button>`).join('')}</div><p class="sub">${TENURE[plan.tenure].desc}</p>`;
    body += say('ollie', est.margin > 0.15 ? 'confident' : est.margin > 0 ? 'thoughtful' : 'concerned', `${plan.units} ${plan.units > 1 ? ty.plural : ty.name.toLowerCase()} at ${money(est.unitBuild)} each to build, about ${est.months} months once council approves (${est.approvals} months). ${a.slope > 12 ? "The slope's going to cost us in the footings." : ''} ${S.econ.labour < 0.8 ? 'Tradies are hard to find right now, so allow for delays.' : ''}`);
    body += `<h3>The team's view</h3><div class="tviews">${planViews(S, s, a, plan, est, hz).map(([w, stn, t]) => `<div class="tv">${face(w, stn === 'for' ? 'confident' : stn === 'against' ? 'concerned' : 'thoughtful', 30)}<span class="stance ${stn}">${stn === 'for' ? 'For' : stn === 'against' ? 'Against' : 'Unsure'}</span><span><b>${nameOf(w)}:</b> ${t}</span></div>`).join('')}</div>`;
    body += `<h3>Ollie's estimate</h3>${kv(est.lines.filter(l => l[1]).map(([k, v]) => [k, money(v)]).concat([['<b>Total development cost</b>', `<b>${money(est.tdc)}</b>`, null, 'tot'], [plan.tenure === 'sell' ? 'Expected sales' : 'Value as an investment', money(est.revenue)]]))}`;
  }
  if (tab === 'risk') {
    const e = est.eng; body += say('liam', 'thoughtful', `Site works ${money(e.siteworks)}, roads ${money(e.road)}, services ${money(e.services)}. ${e.retainingAdvised ? 'At this slope I want engineered retaining. ' : ''}${e.drainageAdvised ? 'Water runs through here, so think about drainage. ' : ''}Every option below changes the modelled damage, not just the price.`);
    body += `<h3>Risk mitigation</h3>${Object.entries(MITIGATION).map(([k, m]) => { const one = D.mitigationCost(S, a, plan.type, plan.units, { [k]: 1 }).up; return `<label class="tg"><input type="checkbox" data-mit="${k}" ${plan.mit[k] ? 'checked' : ''} ${has(S, 'mitigation') ? '' : 'disabled'}><span><b>${m.name}</b> · ${money(one)}<small>${m.desc} ${m.fire ? `Bushfire damage × ${m.fire}.` : ''}${m.flood ? ` Flood damage × ${m.flood}.` : ''}${m.slip ? ` Landslip × ${m.slip}.` : ''}${m.hail ? ` Hail × ${m.hail}.` : ''} (${m.who})</small></span></label>`; }).join('')}`;
    if (has(S, 'insurance')) { const units = tempUnits(A, s, a, plan, est), R = modelRates(S); let cat = 0, by = { fire: 0, rain: 0, hail: 0, wind: 0 }; for (const u of units) { const t = techCost(A.ctx.G, A.ctx.lib, R, u, 0, u.V); cat += t.cat; for (const k in by) by[k] += t.byPeril[k]; }
      body += `<h3>Modelled expected annual loss <span class="who">for this plan: ${plan.units} × ${TYPES[plan.type].name.toLowerCase()} as designed. The site page shows one standard house.</span> <a class="gq" data-g="eal">?</a></h3>${kv([['All perils', `${money(cat)} a year`], ['Bushfire', money(by.fire)], ['Flood and landslip', money(by.rain)], ['Hail', money(by.hail)], ['Wind', money(by.wind)]])}`; }
  }
  if (tab === 'insure') {
    const uw = ui.uw;
    body += `<h3>Underwriting <span class="who">Alex, Southern Alpine General</span></h3><button class="btn sec" id="btnAlex" data-act="alex">${face('alex', 'neutral', 22)} Ask Alex to assess the plan</button>`;
    if (uw) { const k = uw.outcome; body += say('alex', k === 'standard' ? 'neutral' : k === 'declined' ? 'disappointed' : 'thoughtful', `<b>${OUTCOME_TEXT[k]}.</b> Modelled catastrophe cost ${money(uw.cat)} a year on ${money(uw.V)} of buildings (${pct(uw.rate, 2)}). The biggest driver is ${PERIL_NAME[uw.top].toLowerCase()}. ${uw.cond.map(c => c.t).join('; ')}${uw.cond.length ? '. ' : ''}${uw.notes.join(' ')}`);
      if (uw.plan !== JSON.stringify([plan.type, plan.units, plan.std, plan.mit])) body += `<div class="note">You've changed the plan since Alex looked. Ask again for an updated assessment.</div>`; }
    body += `<h3>Excess <a class="gq" data-g="excess">?</a></h3><div class="chips">${[1000, 2000, 5000, 10000, 25000].map(x => `<button class="chip ${plan.X === x ? 'on' : ''}" data-act="X" data-v="${x}">${money(x)}</button>`).join('')}</div>`;
    const qs = coverQuotes(A, s, a, plan, est, uw); A.ui.qs = qs;
    body += `<h3>Choose cover <span class="who">building works now, buildings when finished</span></h3><div id="planCover">${Object.entries(qs).map(([k, q]) => `<label class="tg"><input type="radio" name="cov" data-cov="${k}" ${ui.planCover?.ins === k ? 'checked' : ''} ${q ? '' : 'disabled'}><span><b>${INS_NAME(k)}</b> ${q ? `· works ${money(q.cw)} · then ${money(q.annual)} a year · excess ${money(q.X)}${q.excl?.slip ? ' · landslip excluded' : ''}${q.excl?.rain ? ' · flood excluded' : ''}` : k === 'sag' && !uw ? '· ask Alex first' : `· declined${qs._why?.[k] ? ': ' + qs._why[k] : ''}`}<small>${k === 'mutual' ? 'Our own insurer.' : INSURERS[k].desc}</small></span></label>`).join('')}</div>`;
    if (fireEmbargo(S)) body += `<div class="note bad">There's a fire weather warning. No insurer will sell new cover until it passes.</div>`;
  }
  if (tab === 'finance') {
    ui.flags.leilaViewed = 1; const sens = D.sensitivities(S, s, a, plan, { premium: (A.ui.qs?.[ui.planCover?.ins]?.annual) || 0, hazRate: hz });
    const lc = lodgeCheck(S, est), mine = Math.max(0, est.equity - est.land - est.stamp);
    body += say('leila', est.margin >= 0.15 && lc.ok ? 'neutral' : 'concerned', `Margin on cost is <b>${pct(est.margin)}</b>. ${est.margin < 0 ? "That loses money." : est.margin < 0.12 ? "That's thin. One bad month and it's gone." : 'That leaves room for things to go wrong.'} We'd borrow ${money(est.debt)} at ${pct(est.rate, 2)}, a rate that moves with the Reserve Bank. Our share is ${money(est.equity)}: ${own ? `the land we've already paid for and ${money(mine)} more over the build` : `${money(est.land + est.stamp)} for the land and duty, then ${money(mine)} over the build`}. Our money goes in first; the bank's follows.${lc.ok ? '' : ` <b>${lc.why}</b>`}`);
    body += `<h3>Feasibility <a class="gq" data-g="margin">?</a></h3>${kv([['Total development cost', money(est.tdc)], ['Revenue / value', money(est.revenue)], ['Profit', money(est.profit), null, est.profit < 0 ? 'bad' : ''], ['Margin on cost', pct(est.margin)], ['Return on our equity', pct(est.roe)], ['Break-even price per building', money(est.breakEvenUnit)],
      plan.tenure !== 'sell' ? ['Net income a year', money(est.noi)] : null, plan.tenure !== 'sell' ? ['Yield on cost', pct(est.yieldOnCost)] : null, ['Bank loan', money(est.debt)], ['Our equity', money(est.equity)], ['Interest rate', pct(est.rate, 2)]])}`;
    body += `<h3>Equity share <span class="who">the bank lends up to 70% of costs after land</span></h3><input type="range" min="30" max="100" value="${Math.round(plan.equityShare * 100)}" data-in="eq" aria-label="Equity share"><div class="sub">${Math.round(plan.equityShare * 100)}% of costs from our own cash</div>`;
    body += `<h3>What if…</h3><table class="t"><tr><th>Scenario</th><th class="n">Profit</th><th class="n">Margin</th></tr>${sens.map(x => `<tr><td>${x.k}</td><td class="n">${money(x.profit)}</td><td class="n">${pct(x.margin)}</td></tr>`).join('')}</table>`;
  }
  const canLodge = has(S, 'insurance') && own ? !!ui.planCover : false;
  const foot = `<div id="planMargin" class="row" style="justify-content:space-between"><span>Cost <b>${money(est.tdc)}</b></span><span>${plan.tenure === 'sell' ? 'Sales' : 'Value'} <b>${money(est.revenue)}</b></span><span>Margin <b class="${est.margin < 0.12 ? 'bad' : ''}" style="color:${est.margin < 0 ? 'var(--red)' : est.margin < 0.12 ? 'var(--amber)' : 'var(--green)'}">${pct(est.margin)}</b></span></div>
    <div class="row"><button class="btn sec" data-act="back">Back to site</button>${!own ? `<span class="sub">A look before we buy: nothing is lodged until we own the land (${money(est.land + est.stamp)} with duty).</span>` : has(S, 'insurance') ? `<button class="btn go" id="btnLodge" data-act="lodge" ${canLodge ? '' : 'disabled title="Choose insurance cover first"'}>Lodge plans and start</button>` : `<span class="sub">Lodging plans unlocks once the bank's insurance conditions are explained (chapter 4).</span>`}</div>`;
  return { title: (own ? 'Plan: ' : 'Feasibility: ') + s.name, sub: `${(a.area / 1e4).toFixed(1)} ha · slope ${a.slope.toFixed(1)}° · ${Math.round(a.view * 100)}% lake views`, tabs, tab, body, foot,
    setTab: t => { ui.planTab = t; A.render(); },
    acts: {
      type: v => { plan.type = v; plan.units = Math.min(plan.units, D.siteCap(S, s, a, v, plan.mit)) || 1; plan.tenure = TYPES[v].tenure[0]; ui.planCover = null; A.render(); },
      std: v => { plan.std = v; ui.planCover = null; A.render(); }, tenure: v => { plan.tenure = v; A.render(); }, X: v => { plan.X = +v; ui.planCover = null; A.render(); }, back: () => A.openSite(s.id),
      alex: () => { const units = tempUnits(A, s, a, plan, est); ui.uw = underwrite(S, A.ctx.G, A.ctx.lib, plan, units); ui.uw.plan = JSON.stringify([plan.type, plan.units, plan.std, plan.mit]); ui.flags.alexAsked = 1; ui.tpl.uw = OUTCOME_TEXT[ui.uw.outcome].toLowerCase(); ui.planCover = null; A.render(); },
      lodge: () => {
        if (fireEmbargo(S)) return A.toast("Nobody will sell cover during a fire warning. Wait until it passes.", 'alarm', 'alex');
        if (D.siteCap(S, s, a, plan.type, plan.mit) < plan.units) return A.toast(`There isn't room left on this land for ${plan.units} more.`, 'alarm', 'ollie');
        const c = ui.planCover, q = A.ui.qs?.[c.ins]; if (!q) return A.toast('That insurer is no longer offering cover. Choose again.', 'warn', 'alex');
        // the bank's test, the same in every mode: no loan on a loss-maker, and our share of the money must be there
        const lc = lodgeCheck(S, est, est.fees * 0.2 + est.debt * D.EST_FEE + q.cw); if (!lc.ok) return A.toast(lc.why, 'alarm', 'leila');
        const r = startProject(S, T, s, a, plan, est, { cw: { ins: c.ins, prem: q.cw, X: q.X, excl: q.excl } });
        if (!r.ok) return A.toast(r.why, 'alarm', 'leila');
        r.pr.cover = { ins: c.ins, X: q.X, excl: q.excl, annual: q.annual }; if (c.ins === 'mutual') S.mutual.ytd.prem += q.cw;
        ui.plan = null; ui.uw = null; ui.planCover = null; A.toast(`${s.name}: plans lodged.`, 'good', 'ollie'); A.sound('build'); A.refreshPins(); A.world.syncProps(S); A.openSite(s.id);
      },
    },
    inputs: { units: v => { plan.units = +v; ui.planCover = null; A.render(); }, eq: v => { plan.equityShare = v / 100; A.render(); } },
    mount: root => { $$('[data-mit]', root).forEach(c => c.onchange = () => { plan.mit[c.dataset.mit] = c.checked ? 1 : 0; if (!c.checked) delete plan.mit[c.dataset.mit]; ui.planCover = null; A.render(); });
      $$('[data-cov]', root).forEach(c => c.onchange = () => { ui.planCover = { ins: c.dataset.cov }; A.render(); }); },
  };
}

// --------------------------------------------------------------- finance ----
export function financePanel(A) {
  const S = A.S, d = S.acc.dev, nw = devNetWorth(S), tab = A.ui.finTab || 'summary';
  let body = '';
  if (tab === 'summary') {
    const odL = overdraftLimit(S), odR = D.overdraftRate(S), busy = ownCommitted(S);
    if (d.cash < 0) body += say('leila', 'alarmed', `We're ${money(-d.cash)} overdrawn. The bank charges ${pct(odR, 2)} a year on that, about ${money(-d.cash * odR / 12)} this month, and stops paying our bills at ${money(odL)}. ${-d.cash >= odL - 1 ? "<b>We're at the limit, so building work has stopped.</b> " : ''}Money comes back in from sales, a price cut on unsold stock, selling a property we hold, or new equity from investors.`);
    body += kv([['Cash', money(d.cash), null, d.cash < 0 ? 'bad' : ''], ['Overdraft', d.cash < 0 ? `${money(-d.cash)} used of ${money(odL)}, at ${pct(odR, 2)}` : `not used (limit ${money(odL)}, at ${pct(odR, 2)})`, 'overdraft', d.cash < 0 ? 'bad' : ''], busy > 1e4 ? ['Our money still needed by projects under way', money(busy)] : null, ['Debt', money(S.loans.reduce((s, l) => s + l.bal, 0))], ['Net worth', money(nw)], ['Properties held', S.stats.myHeld || 0], ['Projects under way', S.projects.filter(p => p.stage === 'approval' || p.stage === 'construction').length]]);
    const h = S.history.slice(-120); body += `<h3>Cash and net worth</h3>` + lineChart([{ label: 'Net worth', col: '#3f7d57', pts: h.map(x => [x.d, x.nw]) }, { label: 'Cash', col: '#d98a2b', pts: h.map(x => [x.d, x.cash]) }, { label: 'Debt', col: '#b6452c', pts: h.map(x => [x.d, x.debt]), dash: 1 }], { fx: v => yearOf(v) + '' });
    body += `<h3>Projects</h3><table class="t"><tr><th>Project</th><th>Stage</th><th class="n">Spent</th><th class="n">Budget</th></tr>${S.projects.map(p => `<tr><td>${esc(p.name)}<br><small>${p.units.length} × ${TYPES[p.plan.type].name.toLowerCase()}</small></td><td>${p.stage === 'construction' ? Math.round(p.progress * 100) + '%' : p.stage === 'done' ? 'sold out' : p.stage}${p.stalled && p.stage === 'construction' ? ' <span class="badge bad">work stopped: unpaid</span>' : ''}${p.delays ? ` <span class="badge warn">${p.delays} ${p.delays > 1 ? 'delays' : 'delay'}</span>` : ''}</td><td class="n">${money(p.spent)}</td><td class="n">${money(p.est.tdc)}</td></tr>`).join('') || '<tr><td colspan=4>None yet.</td></tr>'}</table>`;
    body += `<h3>Loans <a class="gq" data-g="lvr">?</a></h3><table class="t"><tr><th>Loan</th><th class="n">Balance</th><th class="n">Rate</th><th>Status</th></tr>${S.loans.filter(l => l.bal > 0 || l.status !== 'repaid').map(l => `<tr><td>${l.kind} · ${esc(S.projects.find(p => p.id === l.projId)?.name || '')}</td><td class="n">${money(l.bal)} / ${money(l.limit)}</td><td class="n">${pct(l.rate, 2)}</td><td>${l.status === 'breach' ? badge('Breach', 'bad') : l.status === 'repaid' ? badge('Repaid', 'good') : badge('OK', 'good')}</td></tr>`).join('') || '<tr><td colspan=4>No loans.</td></tr>'}</table>`;
    for (const p of S.projects) { const o = workoutOffer(S, p); if (!o) continue;
      body += `<h3>Work stopped at ${esc(p.name)}</h3><p class="sub">${o.ok ? `The bank would rather see it finished than hold a half-built site. It will lend up to ${money(o.extra)} more to cover the rest of the building cost and the interest, for a ${money(o.fee)} fee added to the loan, and the whole loan moves to ${pct(o.rate, 2)}. It eats into the profit, but the crew goes back to work.` : esc(o.why) + ' The other ways out are below: cut prices on unsold stock, sell a property we hold, or raise equity.'}</p>${o.ok ? `<button class="btn sm" data-act="workout" data-v="${p.id}">Ask the bank to fund the finish</button>` : ''}`; }
    const unsold = S.projects.filter(p => p.stage === 'complete' && p.plan.tenure === 'sell');
    if (unsold.length) body += `<h3>Unsold stock</h3>${unsold.map(p => `<div class="row">${esc(p.name)}: ${p.units.filter(id => S.props.find(u => u.id === id)?.owner === 'player').length} left <button class="btn sm sec" data-act="cut" data-v="${p.id}" ${p.priceCut ? 'disabled' : ''}>Cut prices 7%</button></div>`).join('')}`;
    const held = S.props.filter(p => p.owner === 'player' && p.status === 'complete' && p.tenure !== 'sell');
    if (held.length) body += `<h3>Sell a held property</h3><select data-in="sellsel">${held.map(u => `<option value="${u.id}">${esc(unitLabel(S, u))} · ${money(u.mv)}</option>`).join('')}</select> <button class="btn sm sec" data-act="sellheld">Sell at market value</button>`;
    body += `<h3>Raise money</h3><p class="sub">Harry's investors will put in more equity, but they want a bigger share of the profits. Allowed once every two years.</p><button class="btn sm sec" data-act="raise" ${S.day - (S.lastRaise ?? -1e9) < 720 ? 'disabled' : ''}>Raise $2m from investors</button>`;
  }
  if (tab === 'ledger') { body += `<p class="sub">Every dollar the developer spends or receives. Money only moves between separate accounts through recorded transactions.</p><table class="t"><tr><th>Date</th><th>What</th><th class="n">Amount</th></tr>${S.ledger.filter(l => l.e === 'dev' && l.a).slice(-80).reverse().map(l => `<tr><td>${dateStr(l.d)}</td><td>${esc(l.n || l.c)}</td><td class="n" style="color:${l.a < 0 ? 'var(--red)' : 'var(--green)'}">${money(l.a)}</td></tr>`).join('')}</table>`; }
  if (tab === 'accounts') { const rc = reconcile(S); body += `<p class="sub">Each organisation has its own account. The totals below always reconcile: money moves only by recorded transfers, and opening capital is shown explicitly.</p><table class="t"><tr><th>Account</th><th class="n">Cash</th><th>Reconciles</th></tr>${ENTITIES.map(e => `<tr><td>${{ dev: "Harry's development company", mutual: 'High Country Mutual', council: 'Regional fund (council)', sag: INSURERS.sag.name, meridian: INSURERS.meridian.name, summit: INSURERS.summit.name, external: 'Everyone else (builders, banks, households, reinsurers)' }[e]}</td><td class="n">${money(S.acc[e].cash)}</td><td>${rc[e] ? '✓' : '✗'}</td></tr>`).join('')}</table>`;
    body += `<h3>Developer cash flow by category</h3><table class="t">${Object.entries(S.acc.dev.tot).filter(([, v]) => Math.abs(v) > 1).sort((a, b) => a[1] - b[1]).map(([k, v]) => `<tr><td>${k}</td><td class="n">${money(v)}</td></tr>`).join('')}</table>`; }
  return { title: 'Finance', sub: 'Leila keeps the numbers honest', tabs: [['summary', 'Summary'], ['ledger', 'Ledger'], ['accounts', 'Accounts']], tab, body, setTab: t => { A.ui.finTab = t; A.render(); },
    acts: { workout: v => { const p = S.projects.find(p => p.id === +v), r = p && workout(S, p); if (r) A.toast(r.ok ? `The bank will fund the rest of ${p.name}.` : r.why, r.ok ? 'good' : 'warn', 'leila'); A.render(); }, cut: v => { const p = S.projects.find(p => p.id === +v); if (p) { p.priceCut = 1; A.toast('Prices cut at ' + p.name, 'good', 'roxanne'); } A.render(); },
      raise: () => { S.lastRaise = S.day; post(S, 'dev', 2e6, 'capital', 'New equity from investors'); post(S, 'external', -2e6, 'capital', ''); S.dilution = (S.dilution || 0) + 1; S.decisions = S.decisions.filter(d => d.k !== 'insolvency'); A.toast('Investors put in $2m.', 'good', 'harry'); A.render(); },
      sellheld: () => { const id = +$('[data-in="sellsel"]').value, u = S.props.find(p => p.id === id); if (!u) return; const pr = S.projects.find(p => p.id === u.projId); import('../sim/game.js').then(G => { G.sellUnit(S, pr, u, u.mv * (1 - (u.dmg || 0))); A.toast('Sold.', 'good', 'harry'); A.render(); }); } } };
}

// ------------------------------------------------------------- insurance ----
function unitQuotes(A, u, X, SIf) {
  const S = A.S, { G, lib } = A.ctx, R = modelRates(S), out = {};
  for (const k of [...Object.keys(INSURERS), ...(S.mutual && !S.mutual.dead ? ['mutual'] : [])]) { const t = techCost(G, lib, R, u, X, u.V * SIf, u.pol?.excl); u._t = u._t || t; const q = k === 'mutual' ? mutualQuote(S, t, u)?.prem : insurerQuote(S, k, t, u, X); out[k] = q; }
  return out;
}
// Insure a list of our buildings: the insurer arranged at lodgement if it still quotes, otherwise the cheapest.
// Returns how many were insured. A.lastInsure says who took them, who declined, and what stopped the rest.
export function autoInsure(A, list) {
  const S = A.S; let n = 0, cost = 0, noQuote = 0, noCash = 0, short = 0; const by = {}, declined = new Set(); A.lastInsure = { n: 0, cost: 0, by, declined: [], noQuote: 0, noCash: 0 };
  if (fireEmbargo(S)) { A.toast("Nobody's selling cover during a fire warning.", 'alarm', 'alex'); return 0; }
  for (const u of list) { const pr = S.projects.find(p => p.id === u.projId); const X = pr?.cover?.X ?? 2000; const qs = unitQuotes(A, u, X, 1); const pref = pr?.cover?.ins;
    if (pref && qs[pref] == null) { declined.add(pref); if (pref !== 'mutual' && u._t) A.lastInsure.why = declineReason(S, pref, u._t, u); else if (pref === 'mutual') A.lastInsure.why = 'it is full'; }
    const best = pref && qs[pref] != null ? [pref, qs[pref]] : Object.entries(qs).filter(([, q]) => q != null).sort((a, b) => a[1] - b[1])[0];
    if (!best) { noQuote++; continue; }
    if (spendable(S) < best[1]) { noCash++; short += best[1]; continue; } // premiums can go on the overdraft, up to its limit
    bindPlayerCover(S, u, best[0], X, u.V, best[1], best[0] === pref ? pr.cover.excl : {}); n++; cost += best[1]; by[best[0]] = (by[best[0]] || 0) + 1; }
  Object.assign(A.lastInsure, { n, cost, declined: [...declined], noQuote, noCash });
  const who = Object.keys(by).map(INS_NAME).join(' and ');
  if (n) A.toast(`Insured ${n} ${n > 1 ? 'properties' : 'property'} with ${who} for ${money(cost)} a year.${declined.size ? ` ${[...declined].map(INS_NAME).join(' and ')} declined, so ${n > 1 ? 'they' : 'it'} went to the cheapest insurer still quoting.` : ''}`, 'good', 'alex');
  if (noCash) A.toast(`We can't pay the premium${noCash > 1 ? 's' : ''} on ${noCash} ${noCash > 1 ? 'properties' : 'property'} (${money(short)}): the account is at the bank's overdraft limit. Insurers are quoting; it's cash we're short of. Open Finance for ways to raise it.`, 'alarm', 'leila');
  if (noQuote) A.toast(`No insurer will quote on ${noQuote} of ${noQuote > 1 ? 'those properties' : 'our properties'}. Mitigation works, a higher excess${S.mutual && !S.mutual.dead ? '' : ' or a Mutual of our own'} are the ways back to cover.`, 'alarm', 'alex');
  return n;
}
export function insurancePanel(A) {
  const S = A.S, ui = A.ui, tab = ui.insTab || 'mine'; let body = '';
  if (tab === 'mine') {
    const mine = S.props.filter(p => p.owner === 'player' && p.status !== 'sold' && p.status !== 'construction');
    const cons = S.projects.filter(p => p.stage === 'construction' || p.stage === 'approval');
    body += `<p class="sub">Every property we hold and who covers it. The bank requires all of it insured. Premiums are paid yearly at renewal.</p>`;
    if (fireEmbargo(S)) body += `<div class="note bad">Fire weather warning: insurers have stopped selling new cover until it passes. Existing policies still respond.</div>`;
    const unins = mine.filter(p => !p.pol); if (unins.length) body += `<div class="note bad">${unins.length} uninsured. <button class="btn sm" data-act="all">Insure them all (cheapest)</button></div>`;
    body += `<table class="t"><tr><th>Property</th><th>Insurer</th><th class="n">Premium</th><th class="n">Excess</th><th></th></tr>${mine.map(u => `<tr><td>${esc(unitLabel(S, u))}${u.dmg > 0.05 ? ` <span class="badge bad">${Math.round(u.dmg * 100)}% damaged</span>` : ''}<br><small>rebuild ${money(u.V)} · value ${money(u.mv)}</small></td><td>${u.pol ? `<span style="color:${INS_COL(u.pol.ins)}">■</span> ${INS_NAME(u.pol.ins)}${u.pol.SI < u.V * 0.99 ? ' <span class="badge warn">underinsured</span>' : ''}${u.pol.excl?.slip || u.pol.excl?.rain ? ' <span class="badge warn">exclusions</span>' : ''}` : badge('Uninsured', 'bad')}</td><td class="n">${u.pol ? money(u.pol.prem) : '—'}</td><td class="n">${u.pol ? money(u.pol.X) : '—'}</td><td><button class="btn sm sec" data-act="q" data-v="${u.id}">Quotes</button></td></tr>${ui.qOpen === u.id ? `<tr><td colspan=5>${quoteBox(A, u)}</td></tr>` : ''}`).join('') || '<tr><td colspan=5>Nothing finished yet.</td></tr>'}</table>`;
    if (cons.length) body += `<h3>Under construction</h3><table class="t">${cons.map(p => `<tr><td>${esc(p.name)}</td><td>${p.cw ? 'Works cover: ' + INS_NAME(p.cw.ins) : badge('No works cover', 'bad')}</td><td>${p.cover ? 'Then: ' + INS_NAME(p.cover.ins) : ''}</td></tr>`).join('')}</table>`;
  }
  if (tab === 'market') {
    const M = S.stats.market || { n: {}, prem: {} }; const n = M.n || {};
    body += `<p class="sub">${fmt(M.homes || 0)} homes in the region (from mapped building footprints). Who insures them:</p>` + shareBar([{ label: 'Southern Alpine', v: n.sag || 0, col: INS_COL('sag') }, { label: 'Meridian', v: n.meridian || 0, col: INS_COL('meridian') }, { label: 'Summit', v: n.summit || 0, col: INS_COL('summit') }, { label: 'Mutual', v: n.mutual || 0, col: INS_COL('mutual') }, { label: 'Uninsured', v: n.none || 0, col: '#e5232b' }]);
    body += kv([['Protection gap (homes with no insurance)', pct(S.stats.protectionGap || 0), 'gap'], ['Average modelled risk rate', pct(S.stats.avgRate || 0, 2)]]);
    body += `<table class="t"><tr><th>Insurer</th><th class="n">Homes</th><th class="n">Premium a year</th><th>Status</th></tr>${Object.keys(INSURERS).map(k => `<tr><td><span style="color:${INS_COL(k)}">■</span> ${INSURERS[k].name}<br><small>${INSURERS[k].desc}</small></td><td class="n">${fmt(n[k] || 0)}</td><td class="n">${money(M.prem?.[k] || 0)}</td><td>${S.ins[k].withdrawn ? badge('Withdrawn', 'bad') : S.ins[k].mult > 1.15 ? badge(`Prices ×${S.ins[k].mult.toFixed(2)}`, 'warn') : badge('Writing', 'good')}</td></tr>`).join('')}</table>`;
    body += say('ralph', 'neutral', "We price each home on its own risk. If it's on the bush edge, on a creek or up a cutting, it costs more. If the model says it's too much, we decline. Nothing personal.");
  }
  return { title: 'Insurance', sub: 'Alex and Ralph', tabs: [['mine', 'Our properties'], has(S, 'market') && ['market', 'The regional market']].filter(Boolean), tab, body, setTab: t => { ui.insTab = t; A.render(); },
    acts: { all: () => { autoInsure(A, S.props.filter(p => p.owner === 'player' && p.status !== 'sold' && p.status !== 'construction' && !p.pol)); A.render(); },
      q: v => { ui.qOpen = ui.qOpen === +v ? null : +v; ui.qX = ui.qX || 2000; ui.qSI = ui.qSI || 1; A.render(); },
      qx: v => { ui.qX = +v; A.render(); }, qsi: v => { ui.qSI = +v; A.render(); },
      bind: v => { const [id, k] = v.split(':'); const u = S.props.find(p => p.id === +id); const qs = unitQuotes(A, u, ui.qX, ui.qSI); if (fireEmbargo(S)) return A.toast("Nobody's selling cover during a fire warning.", 'alarm', 'alex'); if (qs[k] == null) return; if (spendable(S) < qs[k]) return A.toast(`We can't pay that premium: the account is at the bank's overdraft limit of ${money(overdraftLimit(S))}. Open Finance for ways to raise cash.`, 'alarm', 'leila');
        if (u.pol) { /* refund unexpired premium pro rata when switching */ const left = Math.max(0, 1 - ((S.day - u.pol.since) % 360) / 360); const ref = Math.round(u.pol.prem * left * 0.85); if (ref > 0 && u.pol.ins !== 'mutual') transfer(S, u.pol.ins, 'dev', ref, 'insurance', 'Refund of unexpired premium'); }
        bindPlayerCover(S, u, k, ui.qX, u.V * ui.qSI, qs[k], {}); ui.qOpen = null; A.toast(`Bound with ${INS_NAME(k)}.`, 'good', 'alex'); A.render(); } } };
}
function quoteBox(A, u) {
  const ui = A.ui, qs = unitQuotes(A, u, ui.qX, ui.qSI);
  return `<div class="card"><div class="row"><b>Excess</b>${[1000, 2000, 5000, 10000].map(x => `<button class="chip ${ui.qX === x ? 'on' : ''}" data-act="qx" data-v="${x}">${money(x)}</button>`).join('')}</div>
  <div class="row"><b>Sum insured</b><button class="chip ${ui.qSI === 1 ? 'on' : ''}" data-act="qsi" data-v="1">Full rebuild ${money(u.V)}</button><button class="chip ${ui.qSI === 0.8 ? 'on' : ''}" data-act="qsi" data-v="0.8">80% (cheaper, underinsured)</button> <a class="gq" data-g="sumInsured">?</a></div>
  ${Object.entries(qs).map(([k, q]) => `<div class="row"><span style="color:${INS_COL(k)}">■</span> <b style="min-width:170px">${INS_NAME(k)}</b> ${q == null ? badge('Declines', 'bad') : `<b>${money(q)}</b>/yr <button class="btn sm" data-act="bind" data-v="${u.id}:${k}">Bind</button>`}</div>`).join('')}</div>`;
}

// ---------------------------------------------------------------- claims ----
export function claimsPanel(A) {
  const S = A.S, ui = A.ui; ui.flags.timViewed = 1; const evs = S.log.slice(0, 30); const sel = ui.claimEv ?? evs.find(e => e.player)?.id ?? evs[0]?.id; const ev = S.log.find(e => e.id === sel);
  let body = '';
  if (!evs.length) body += say('tim', 'neutral', "Nothing to report. That's the best kind of report.");
  else {
    body += `<select data-in="ev" aria-label="Choose event">${evs.map(e => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${dateStr(e.d)} · ${esc(e.t)}${e.player ? ` (${e.player} ours)` : ''}</option>`).join('')}</select>`;
    if (ev) { const cl = S.claims.filter(c => c.ev === ev.id && c.owner === 'player'); cl.forEach(c => c.seen = 1);
      const insd = Object.values(ev.ins || {}).reduce((a, b) => a + b, 0);
      body += `<h3>Across the region</h3>${kv([['Buildings damaged', fmt(ev.n)], ['Destroyed', fmt(ev.dest)], ['Total damage', money(ev.gross)], ['Paid by insurers', money(insd)], ['Uninsured or not covered', money(ev.gross - insd), null, 'bad']])}`;
      body += `<div class="legendrow">${Object.entries(ev.ins || {}).map(([k, v]) => `<span><i style="background:${INS_COL(k)}"></i>${INS_NAME(k)} ${money(v)}</span>`).join('')}</div>`;
      body += say('tim', 'thoughtful', ev.gross > 0 ? `I've been out to the damaged properties. ${pct((ev.gross - insd) / Math.max(1, ev.gross), 0)} of the damage isn't covered by anyone: uninsured homes, excesses, exclusions and people who insured for less than it costs to rebuild. That money comes out of households, and the town's recovery is slower for it.` : 'Very little damage this time.');
      body += `<h3>Our properties</h3>`;
      if (!cl.length) body += `<p class="sub">None of our properties were damaged.</p>`;
      for (const c of cl) { const u = S.props.find(p => p.id === c.prop); const why = !c.ins ? `<b>Uninsured.</b> We pay the whole ${money(c.loss)}.` : c.excl ? `<b>Not covered:</b> the policy excludes ${c.cause === 'slip' ? 'landslip' : 'flood'} (a condition at underwriting). We pay ${money(c.loss)}.` : `Covered. Loss ${money(c.loss)} − excess ${money(c.X)}${c.loss > c.SI ? ` (capped at the sum insured ${money(c.SI)}: underinsured by ${money(c.loss - c.SI)})` : ''} = <b>${money(c.paid)}</b> from ${INS_NAME(c.ins)}.`;
        body += `<div class="row" style="align-items:flex-start;flex-wrap:nowrap">${damageIcon(c.dr)}<div><b>${esc(u ? unitLabel(S, u) : 'Property')}</b> · ${c.destroyed ? 'destroyed' : Math.round(c.dr * 100) + '% damaged'} by ${c.cause === 'slip' ? 'landslip' : c.cause === 'rain' ? 'flood' : PERIL_NAME[c.cause]?.toLowerCase() || c.cause}<br>${why}<br><small>${c.status === 'open' ? `Being paid in instalments: ${money(c.settled || 0)} so far.` : c.status === 'settled' ? 'Settled in full.' : 'Closed.'} Cover is judged on the policy as it stood on the day of the event.</small></div></div>`; }
      const unc = cl.reduce((s, c) => s + c.uninsured, 0); if (cl.length) body += `<div class="note ${unc > 0 ? 'bad' : 'good'}">Our share of the damage: <b>${money(unc)}</b> (excesses, exclusions and anything uninsured). Ollie's crew repairs the buildings over the coming months.</div>`;
      if (ev.p === 'fire' && has(S, 'heli')) body += `<button class="btn sec" data-act="fly">Fly over the burnt area with Chris</button>`;
    }
  }
  return { title: "Tim's claims report", sub: 'What happened, and what the policies actually say', body, acts: { fly: () => A.flyHeli('fire', ev) }, inputs: { ev: v => { ui.claimEv = +v; A.render(); } } };
}

// ---------------------------------------------------------------- mutual ----
// overview row: is the Mutual still taking new customers?
function capRow(S) { const c = mutualCapacity(S); if (!c.lim) return ['New customers', 'no limit'];
  return c.room >= 2500 ? ['New customers', `accepting: room for about ${money(c.room)} more premium a year`] : ['New customers', `full: turning new homes away to keep solvency above ${Math.round(c.lim * 100)}%`, null, 'bad']; }
export function kristineTower(A) {
  const r = A.ui.mcRes; const S = A.S, m = S.mutual; if (!r) return null;
  const R = Math.max(5e5, Math.round(r.rp[5] / 5e5) * 5e5), top = r.rp[250] * 1.05, l1 = Math.max(1e6, Math.round((r.rp[50] - R) / 5e5) * 5e5), l2 = Math.max(0, Math.round((top - R - l1) / 5e5) * 5e5);
  return { R, layers: [{ lim: l1, reinst: 1 }, { lim: l2, reinst: 1 }, { lim: 0, reinst: 1 }], bond: { lim: 0, minCls: 3 } };
}
function towerSVG(tw, r) {
  const total = tw.R + tw.layers.reduce((s, l) => s + l.lim, 0); const ymax = Math.max(total, r ? r.rp[250] : 0, 1) * 1.12, H = 260, W = 380, y = v => H - 20 - v / ymax * (H - 40);
  const cols = ['#3d6fb4', '#6d4c9a', '#2f7f86'];
  let g = `<rect x="70" y="${y(tw.R)}" width="170" height="${y(0) - y(tw.R)}" fill="#d98a2b" opacity=".85"/><text x="155" y="${(y(0) + y(tw.R)) / 2 + 4}" text-anchor="middle" font-size="11" fill="#fff" font-weight="700">We keep: ${money(tw.R)}</text>`;
  let att = tw.R; tw.layers.forEach((l, i) => { if (!l.lim) return; g += `<rect x="70" y="${y(att + l.lim)}" width="170" height="${y(att) - y(att + l.lim)}" fill="${cols[i]}" opacity=".85" stroke="#fff"/><text x="155" y="${(y(att) + y(att + l.lim)) / 2 + 4}" text-anchor="middle" font-size="11" fill="#fff" font-weight="700">Layer ${i + 1}: ${money(l.lim)} above ${money(att)}</text>`; att += l.lim; });
  g += `<rect x="70" y="${12}" width="170" height="${Math.max(0, y(att) - 12)}" fill="url(#hatch)" opacity=".7"/><text x="155" y="${Math.max(24, y(att) - 6)}" text-anchor="middle" font-size="11" fill="#8a2c17">Above the tower: back on us</text>`;
  if (tw.bond?.lim) g += `<rect x="250" y="${y(tw.bond.lim)}" width="34" height="${y(0) - y(tw.bond.lim)}" fill="#3f7d57" opacity=".8"/><text x="267" y="${y(tw.bond.lim) - 4}" text-anchor="middle" font-size="10">Cat bond</text>`;
  if (r) for (const [T, c] of [[10, '#555'], [100, '#b6452c'], [200, '#7a1f10']]) { const v = r.rp[T]; g += `<line x1="62" x2="300" y1="${y(v)}" y2="${y(v)}" stroke="${c}" stroke-dasharray="4 3"/><text x="304" y="${y(v) + 4}" font-size="10" fill="${c}">1-in-${T}: ${money(v)}</text>`; }
  for (let k = 0; k <= 4; k++) { const v = ymax * k / 4.4; g += `<text x="62" y="${y(v) + 4}" text-anchor="end" font-size="10" fill="#6b7177">${money(v, 0)}</text>`; }
  return `<div class="tower"><svg viewBox="0 0 ${W + 30} ${H}" role="img" aria-label="Reinsurance tower"><defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#b6452c" stroke-width="2"/></pattern></defs>${g}</svg></div><p class="sub" style="font-size:11.5px">Each block pays its slice of any single catastrophe loss that reaches it. Dashed lines: modelled loss for one event at that return period (occurrence basis). Hatched area: losses beyond the tower that the Mutual pays itself.</p>`;
}
export function mutualPanel(A) {
  const S = A.S, ui = A.ui, m = S.mutual; let tab = ui.mutTab || 'overview'; let body = '';
  if (!m) {
    body += say('jon', 'thoughtful', "An insurer is a promise to pay at the worst possible moment. You'll need capital that sits there doing nothing until the day it's needed, and then all of it at once.");
    body += say('leila', 'neutral', `The Mutual will be a separate company with its own account. Money we move into it is no longer Harry's to spend. Cash available: ${money(S.acc.dev.cash)}.`);
    const mx = Math.max(2e6, Math.min(25e6, Math.floor(S.acc.dev.cash / 5e5) * 5e5)); ui.mutCap = clamp(ui.mutCap || Math.min(mx, 8e6), 2e6, mx);
    body += `<h3>Founding capital</h3><input type="range" min="2000000" max="${mx}" step="500000" value="${ui.mutCap}" data-in="cap" aria-label="Founding capital"><div class="row"><b>${money(ui.mutCap)}</b></div>`;
    body += `<button class="btn go" data-act="found" ${has(S, 'mutual') && S.acc.dev.cash >= ui.mutCap ? '' : 'disabled'}>Found the Mutual</button>${has(S, 'mutual') ? '' : ' <span class="badge">Unlocks in chapter 11</span>'}`;
    return { title: 'High Country Mutual', sub: 'Not founded yet', body, acts: { found: () => { foundMutual(S, ui.mutCap); A.toast('High Country Mutual is open.', 'good', 'jon'); A.sound('good'); A.render(); } }, inputs: { cap: v => { ui.mutCap = +v; A.render(); } } };
  }
  const tabs = [['overview', 'Overview'], ['price', 'Pricing'], has(S, 'reinsurance') && ['reins', 'Reinsurance'], ['model', 'Risk model'], ['accounts', 'Accounts']].filter(Boolean);
  if (!tabs.find(t => t[0] === tab)) tab = 'overview';
  const n = S.stats.market?.n?.mutual || 0, gwp = S.props.reduce((s, p) => s + (p.pol?.ins === 'mutual' ? p.pol.prem : 0), 0), cap = capOf(S);
  if (tab === 'overview') {
    body += kv([['Policies', fmt(n)], ['Premium a year (annualised)', money(gwp)], ['Capital (cash less outstanding claims)', money(cap), null, cap < 0 ? 'bad' : ''], ['Solvency ratio', m.solv != null ? pct(m.solv, 0) : 'run the model', 'solvency', m.solv != null && m.solv < 1 ? 'bad' : ''], ['Outstanding claims', money(m.outstanding)],
      ['Reinsurance', m.bound ? `bound ${dateStr(m.bound)}` : 'none bought', 'reinsurance'], ['Regulator warnings', m.strikes || 0], ['Solvency forecast for next 1 July', pct(mutualSolvencyEst(S), 0), 'solvency', mutualSolvencyEst(S) < 1.2 ? 'bad' : ''], capRow(S)]);
    body += lineChart([{ label: 'Capital', col: '#2f9a7a', pts: m.capHist.map(([d, c]) => [d, c]) }], { fx: v => yearOf(v) + '' });
    body += `<h3>This financial year</h3>${kv([['Premiums', money(m.ytd.prem)], ['Expenses', money(-m.ytd.exp)], ['Everyday claims', money(-m.ytd.att)], ['Catastrophe claims', money(-m.ytd.cat)], ['Reinsurance recoveries', money(m.ytd.rec)], ['Reinsurance cost', money(-m.ytd.reins)], ['Investment income', money(m.ytd.inv)],
      ['<b>Result</b>', `<b>${money(m.ytd.prem - m.ytd.exp - m.ytd.att - m.ytd.cat + m.ytd.rec - m.ytd.reins + m.ytd.inv)}</b>`, null, 'tot']])}`;
    if (m.fy) body += `<p class="sub">${m.fy.label}: premiums ${money(m.fy.prem)}, catastrophe claims ${money(m.fy.cat)}, recoveries ${money(m.fy.rec)}.</p>`;
    { const cash = S.acc.dev.cash, can = cash >= 1e6;
      body += `<h3>Capital</h3><p class="sub">More capital lets the Mutual insure more homes${m.full ? ". <b>Right now it is full</b> and turning new customers away, so the protection gap can't fall until there is room" : ''}. Harry's company has ${money(cash)} in the bank${can ? '' : `, which is not enough to move $1m across${cash < 0 ? ' (the bank will not lend an overdraft to prop up an insurer)' : ''}. Until the property business has cash to spare, the other ways to make room are in this panel and in Region: cheaper reinsurance, a higher excess, a lower capacity limit under Pricing, or the retrofit programme, which makes homes cheaper to insure`}.</p><button class="btn sm sec" data-act="inject" ${can ? '' : 'disabled'}>Inject $1m from Harry's company</button>`; }
  }
  if (tab === 'price') {
    const p = ui.mp || (ui.mp = { price: m.price, k: m.k, X: m.X, sub: m.sub || 0, lim: m.capLimit || MUTUAL_CAP_LIMIT });
    body += `<div id="mutPrice"><h3>Price level <span class="who">×${p.price.toFixed(2)} of expected cost</span></h3><input type="range" min="0.8" max="2" step="0.01" value="${p.price}" data-in="mp_price" aria-label="Price level">
    <h3>Risk-based pricing <span class="who">${Math.round(p.k * 100)}% follows each home's own risk</span></h3><input type="range" min="0" max="1" step="0.05" value="${p.k}" data-in="mp_k" aria-label="Risk-based share">
    <div class="sub">0% = everyone pays the same price whatever their risk (called community rating). 100% = each home pays for its own risk.</div>
    <h3>Standard excess</h3><div class="chips">${[500, 1000, 2000, 5000].map(x => `<button class="chip ${p.X === x ? 'on' : ''}" data-act="mpX" data-v="${x}">${money(x)}</button>`).join('')}</div>
    <h3>Capacity limit <span class="who">stop taking new homes if solvency would fall below ${Math.round(p.lim * 100)}%</span></h3><input type="range" min="1.1" max="2" step="0.05" value="${p.lim}" data-in="mp_lim" aria-label="Capacity limit">
    <div class="sub">Capital is capacity. Existing customers always renew; new ones are turned away once the Mutual is full.</div>
    ${has(S, 'subsidy') ? `<h3>Subsidy for high-risk homes <span class="who">${Math.round(p.sub * 100)}% paid by the regional fund (${money(S.acc.council.cash)} left)</span></h3><input type="range" min="0" max="0.6" step="0.05" value="${p.sub}" data-in="mp_sub" aria-label="Subsidy">` : ''}</div>`;
    const pv = pricePreview(A, p); ui.pv = pv;
    if (p.price < 1.25) body += say('jon', 'thoughtful', "Remember the reinsurance bill: it takes well over half of every premium dollar. Below about ×1.25 of expected cost, an average year loses money.");
    body += `<h3>If we set these prices</h3>${kv([['Homes that would choose us', `${fmt(pv.n)} (now ${fmt(n)})${pv.turned ? `, after turning away ${fmt(pv.turned)} we have no room for` : ''}`], ['Premium a year', money(pv.prem)], ['Expected claims a year', money(pv.exp)], ['Expected loss ratio', pct(pv.exp / Math.max(1, pv.prem), 0), null, pv.exp / Math.max(1, pv.prem) > 0.75 ? 'bad' : ''], ['Average risk of our customers vs. the region', `${(pv.risk / Math.max(1e-9, pv.regRisk)).toFixed(2)}×`, 'adverse'], ['Uninsured homes in the region', `${fmt(pv.none)} (${pct(pv.none / Math.max(1, pv.homes), 0)})`, 'gap'], pv.subCost ? ['Subsidy cost to the fund', money(pv.subCost) + ' a year'] : null])}`;
    if (pv.risk / Math.max(1e-9, pv.regRisk) > 1.4) body += say('jon', 'concerned', "We're cheaper than everyone for the riskiest homes and dearer for the safest. Guess which ones are signing up. That's adverse selection.");
    body += `<button class="btn go" data-act="apply">Apply prices</button> <span class="sub">Households respond as their policies come up for renewal.</span>`;
  }
  if (tab === 'reins') {
    ui.flags.towerViewed = 1; const tw = m.tower; const r = ui.mcRes;
    body += say('kristine', 'neutral', `The first of July is renewal day for the Mutual's reinsurance (a convention in this game). ${S.reins.news} ${m.rnPending ? '<b>Our cover has expired: we need to bind a new programme.</b>' : ''}`);
    body += towerSVG(tw, r);
    body += `<h3>Retention <span class="who">${money(tw.R)}: we pay the first part of each event</span></h3><input type="range" min="500000" max="15000000" step="500000" value="${tw.R}" data-in="tw_R" aria-label="Retention">`;
    tw.layers.forEach((l, i) => { body += `<h3>Layer ${i + 1} limit <span class="who">${money(l.lim)}</span></h3><input type="range" min="0" max="60000000" step="1000000" value="${l.lim}" data-in="tw_L${i}" aria-label="Layer ${i + 1} limit"><div class="row"><span class="sub">Reinstatements</span>${[0, 1, 2].map(k => `<button class="chip ${l.reinst === k ? 'on' : ''}" data-act="reinst" data-v="${i}:${k}">${k}</button>`).join('')}</div>`; });
    body += `<h3>Catastrophe bond <span class="who">${money(tw.bond.lim)}, pays out on any Extreme-danger fire</span></h3><input type="range" min="0" max="20000000" step="1000000" value="${tw.bond.lim}" data-in="tw_B" aria-label="Cat bond">`;
    body += `<div class="row"><button class="btn sec" data-act="run">${ui.mcBusy ? 'Running 20,000 years…' : 'Run the catastrophe model'}</button><button class="btn sec" data-act="rec" ${r ? '' : 'disabled title="Run the catastrophe model first"'}>Kristine's recommendation</button></div>${r ? '' : `<p class="sub">Kristine needs the model's results before she can recommend a programme. Run the catastrophe model first.</p>`}`;
    if (r && r.towers?.[0]) { const t = r.towers[0], price = t.price.total, scr = Math.max(t.net995, 0.12 * gwp, 1.5e6), sol = (cap - (m.rnPending || !m.bound ? price : 0)) / scr; ui.towerQuote = { price, scr, net995: t.net995, sol, key: JSON.stringify(tw) };
      body += `<h3>Programme price and effect</h3>${kv([['Reinsurance premium', money(price)], ['Expected recoveries a year', money(t.expRec + t.expBond)], ['Net 1-in-200-year annual loss after the tower', money(t.net995), 'returnPeriod'], ['Capital requirement', money(scr)], ['Solvency after paying for it', pct(sol, 0), 'solvency', sol < 1 ? 'bad' : sol < 1.2 ? '' : 'good'], ...t.exhaustP.map((p, i) => tw.layers[i].lim ? [`Chance layer ${i + 1} is used up in a year`, pct(p, 1)] : null)])}`;
      if (ui.towerQuote.key !== JSON.stringify(tw)) body += `<div class="note">You've changed the tower since the last model run.</div>`; }
    body += `<button class="btn go" data-act="bind" ${r && ui.towerQuote ? '' : 'disabled'}>Bind programme</button> ${m.bound && !m.rnPending ? `<span class="sub">Current programme bound ${dateStr(m.bound)}. Binding again replaces it at full price.</span>` : ''}`;
  }
  if (tab === 'model') {
    const r = ui.mcRes;
    body += say('kristine', 'thoughtful', "The model plays out twenty thousand possible years using our event library: bushfires spread across the real terrain, heavy rain, hail and wind. Most years nothing much happens. The few bad ones are why we exist.");
    body += `<button class="btn sec" data-act="run">${ui.mcBusy ? 'Running…' : 'Run the catastrophe model'}</button>`;
    if (r) { body += `<h3>Exceedance curve <a class="gq" data-g="returnPeriod">?</a></h3>` + lineChart([{ label: 'Largest single event (OEP)', col: '#b6452c', pts: r.ep.map(e => [e[0], e[1]]) }, { label: 'Whole year (AEP)', col: '#3d6fb4', pts: r.ep.map(e => [e[0], e[2]]), dash: 1 }], { logx: true, fx: v => '1-in-' + v, y0: 0, marks: [{ x: 200, t: '1-in-200' }] });
      body += `<table class="t"><tr><th>Return period</th><th class="n">Annual chance</th><th class="n">Single event</th><th class="n">Whole year</th></tr>${RPS.map(T => `<tr><td>1-in-${T}</td><td class="n">${pct(1 / T, T >= 200 ? 2 : 1)}</td><td class="n">${money(r.rp[T])}</td><td class="n">${money(r.rpA[T])}</td></tr>`).join('')}</table>`;
      body += kv([['Average annual loss', money(r.aal), 'eal'], ['Bushfire', money(r.byP.fire)], ['Flood and landslip', money(r.byP.rain)], ['Hail', money(r.byP.hail)], ['Wind', money(r.byP.wind)], ['Homes in the model', fmt(r.n)], ['Total sum insured', money(r.tiv)], ['Convergence: 1-in-200 from each half of the years', `${money(r.conv[0])} / ${money(r.conv[1])}`], ['Computed in', `${r.ms} ms (${fmt(r.Y)} years)`]]);
      body += `<div class="note blue">A 1-in-200-year loss has about a 0.5% chance of being exceeded in any one year. Over 30 years that's roughly a 14% chance of seeing at least one. The model uses climate assumptions from ${yearOf(S.modelYear * 360)}; the game world keeps warming, so the real risk can drift above the model.</div>`; }
  }
  if (tab === 'accounts') body += `<table class="t">${Object.entries(S.acc.mutual.tot).filter(([, v]) => Math.abs(v) > 1).map(([k, v]) => `<tr><td>${k}</td><td class="n">${money(v)}</td></tr>`).join('')}<tr><td><b>Cash</b></td><td class="n"><b>${money(S.acc.mutual.cash)}</b></td></tr></table><h3>Recent</h3><table class="t">${S.ledger.filter(l => l.e === 'mutual' && l.a).slice(-40).reverse().map(l => `<tr><td>${dateStr(l.d)}</td><td>${esc(l.n || l.c)}</td><td class="n">${money(l.a)}</td></tr>`).join('')}</table>`;
  const runMC = () => { if (ui.mcBusy) return; const objs = riskObjs(S, A.ctx.G, 'mutual'); if (!objs.length) return A.toast('The Mutual has no policies yet, so there is nothing to model.', 'warn', 'kristine');
    ui.mcBusy = 1; A.render(); A.mc({ objs, R: modelRates(S), Y: 20000, seed: 1000 + Math.floor(S.day / 30), towers: [m.tower], market: { mult: S.reins.mult, loads: m.loads } }).then(res => { ui.mcBusy = 0; ui.mcRes = res; m.lastSim = { aal: res.aal, rp200: res.rp[200], d: S.day }; A.render(); }).catch(e => { ui.mcBusy = 0; A.toast('Model failed: ' + e, 'alarm'); A.render(); }); };
  return { title: 'High Country Mutual', sub: `${fmt(n)} policies · capital ${money(cap)}`, tabs, tab, body, setTab: t => { ui.mutTab = t; A.render(); },
    acts: { inject: () => { if (S.acc.dev.cash < 1e6) return A.toast("Harry's company doesn't have $1m spare.", 'alarm', 'leila'); transfer(S, 'dev', 'mutual', 1e6, 'capital', 'Capital injection into the Mutual'); A.toast('$1m moved into the Mutual.', 'good', 'kristine'); A.render(); },
      mpX: v => { ui.mp.X = +v; A.render(); }, apply: () => { Object.assign(m, { price: ui.mp.price, k: ui.mp.k, X: ui.mp.X, sub: ui.mp.sub, capLimit: ui.mp.lim }); ui.flags.mutualPriced = 1; A.toast('New prices apply at each renewal.', 'good', 'jon'); A.render(); },
      run: runMC, rec: () => { const t = kristineTower(A); if (t) { m.tower = t; A.toast("Kristine's suggestion: keep events up to about 1-in-5, buy cover up to about 1-in-250. Run the model again to price it.", 'info', 'kristine'); runMC(); } },
      reinst: v => { const [i, k] = v.split(':').map(Number); m.tower.layers[i].reinst = k; A.render(); },
      bind: () => { const q = ui.towerQuote; if (!q) return; if (q.key !== JSON.stringify(m.tower)) return A.toast('Run the model again: the tower has changed since it was priced.', 'warn', 'kristine'); if (S.acc.mutual.cash < q.price) return A.toast("The Mutual can't afford that programme.", 'alarm', 'kristine');
        bindReinsurance(S, q.price, { scr: q.scr, net995: q.net995 }); S.decisions = S.decisions.filter(d => d.k !== 'reinsurance'); A.toast(`Reinsurance bound for ${money(q.price)}. Solvency ${pct(m.solv, 0)}.`, m.solv >= 1 ? 'good' : 'alarm', 'kristine'); A.render(); } },
    inputs: { mp_price: v => { ui.mp.price = +v; A.render(); }, mp_lim: v => { ui.mp.lim = +v; A.render(); }, mp_k: v => { ui.mp.k = +v; A.render(); }, mp_sub: v => { ui.mp.sub = +v; A.render(); },
      tw_R: v => { m.tower.R = +v; A.render(); }, tw_L0: v => { m.tower.layers[0].lim = +v; A.render(); }, tw_L1: v => { m.tower.layers[1].lim = +v; A.render(); }, tw_L2: v => { m.tower.layers[2].lim = +v; A.render(); }, tw_B: v => { m.tower.bond.lim = +v; A.render(); } } };
}
// what would happen to the Mutual's book under a set of prices (households choose at renewal)
function pricePreview(A, p) {
  const S = A.S, m = S.mutual, saved = { price: m.price, k: m.k, X: m.X, sub: m.sub, capLimit: m.capLimit }; Object.assign(m, { price: p.price, k: p.k, X: p.X, sub: p.sub, capLimit: p.lim });
  let room = mutualCapacity(S).room; m.capLimit = 0; // households choose freely; new ones then fill the room in turn
  let n = 0, prem = 0, exp = 0, risk = 0, none = 0, homes = 0, regRisk = 0, rv = 0, subCost = 0, turned = 0;
  for (const h of S.props) { if (h.owner !== 'region' || h.kind !== 'home' || h.status === 'destroyed' || !h._t) continue; homes++; regRisk += h._t.rate; rv += h.V;
    const q = quotesFor(S, h); let best = chooseCover(S, h, q, !!h.pol); if (!best) { none++; continue; }
    if (best.k === 'mutual' && h.pol?.ins !== 'mutual') { if (best.q.prem <= room) room -= best.q.prem; else { turned++; best = chooseCover(S, h, { ...q, mutual: null }, !!h.pol); if (!best) { none++; continue; } } }
    if (best.k !== 'mutual') continue; n++; prem += best.q.prem; subCost += best.q.sub; exp += h._t.rate * h.V; risk += h._t.rate; }
  Object.assign(m, saved);
  return { n, prem, exp, risk: n ? risk / n : 0, regRisk: homes ? regRisk / homes : 0, none, homes, subCost, turned };
}

// ---------------------------------------------------------------- region ----
export function regionPanel(A) {
  const S = A.S, E = S.econ, ui = A.ui; let body = '';
  body += `<h3>The town <span class="who">Roxanne</span></h3>${kv([['Permanent residents', fmt(E.residents)], ['Tourists this month', fmt(E.tourists)], ['Seasonal workers needed', fmt(E.workersNeed || 0)], ['Median house price (simulated)', money(E.medianPrice)], ['Typical weekly rent', money(E.rentWk)], ['Housing stress', `${Math.round(E.housingStress * 100)} / 100`], ['Labour availability', pct(E.labour, 0)], ['Construction cost index', E.cci.toFixed(3)], ['Cash rate', pct(E.cash, 2)], ['This ski season', E.snowQ?.t || '—'], ['Climate outlook', { nino: 'El Niño: dry and hot', neutral: 'Neutral', nina: 'La Niña: wet' }[S.enso]]])}`;
  const h = S.history.slice(-120); body += lineChart([{ label: 'House prices (index)', col: '#3f7d57', pts: h.map(x => [x.d, x.price]) }, { label: 'Rents (index)', col: '#d98a2b', pts: h.map(x => [x.d, x.rent / 640]) }], { fx: v => yearOf(v) + '', fy: v => v.toFixed(2) });
  body += say('roxanne', E.housingStress > 0.7 ? 'concerned' : 'thoughtful', E.housingStress > 0.7 ? "Workers can't find anywhere to live, so businesses can't staff up, so the season suffers. Worker accommodation is the most useful thing anyone could build right now." : "Every house built changes who can live here. Holiday lets earn more; long-term rentals keep the town staffed.");
  body += `<h3>Regional fund <span class="who">${money(S.acc.council.cash)}</span></h3><p class="sub">A simulated council-administered fund. It receives state contributions and pays for grants, subsidies and retrofits.</p>`;
  if (has(S, 'worker')) body += `<label class="tg"><input type="checkbox" data-in="grant" ${S.campaign.flags.workerGrant ? 'checked' : ''}><span><b>Key Worker Housing grant</b><small>The fund pays 30% of construction for new worker accommodation.</small></span></label>`;
  if (has(S, 'retrofit')) { ui.rf = ui.rf || { n: 100, share: 0.6 };
    body += `<h3>Bushfire retrofit programme</h3><p class="sub">Ember screens, gutter guards, defensible space around existing homes on the bush edge. ${money(RETROFIT_COST * S.econ.cci)} per home. Retrofitted so far: ${fmt(S.retrofits || 0)}.</p>
    <input type="range" min="25" max="500" step="25" value="${ui.rf.n}" data-in="rf_n" aria-label="Homes"><div class="sub">${ui.rf.n} homes, most exposed first</div><input type="range" min="0.25" max="1" step="0.05" value="${ui.rf.share}" data-in="rf_s" aria-label="Fund share"><div class="sub">The fund pays ${Math.round(ui.rf.share * 100)}%: ${money(ui.rf.n * RETROFIT_COST * S.econ.cci * ui.rf.share)} in total</div>
    <button class="btn go" data-act="retro">Fund the retrofit</button>`; }
  return { title: 'The region', sub: 'Jindabyne and the Snowy Mountains (simulated economy)', body,
    acts: { retro: () => { const r = retrofit(S, A.ctx.G, A.ctx.lib, ui.rf.n, ui.rf.share); A.toast(r.n ? `${r.n} homes retrofitted for ${money(r.cost)}. Their modelled bushfire losses fall, and so will their premiums.` : 'No homes qualified or the fund is empty.', r.n ? 'good' : 'warn', 'roxanne'); A.render(); } },
    inputs: { rf_n: v => { ui.rf.n = +v; A.render(); }, rf_s: v => { ui.rf.share = +v; A.render(); }, grant: (v, e) => { S.campaign.flags.workerGrant = e.target.checked ? 1 : 0; A.render(); } } };
}

// --------------------------------------------------------------- reports ----
export const ACHIEVEMENTS = [
  ['first', 'First Dirt', 'Start your first project', S => S.projects.length > 0], ['sold', 'Sold!', 'Sell a dwelling', S => (S.campaign.flags.sold || 0) > 0],
  ['ontime', 'On Time, On Budget', 'Finish a project within 3% of budget and with no delays', S => !!S.ach.ontime], ['worker', 'Someone Has To Make The Coffee', 'Build worker accommodation', S => S.props.some(p => p.owner === 'player' && p.type === 'worker' && p.status === 'complete')],
  ['bal', 'Ember Proof', 'Complete a building to BAL-40', S => S.props.some(p => p.owner === 'player' && p.std === 'bal40' && p.status === 'complete')], ['mutual', 'Mutual Respect', 'Found High Country Mutual', S => !!S.mutual],
  ['m500', 'Five Hundred Promises', 'Insure 500 homes through the Mutual', S => (S.stats.market?.n?.mutual || 0) >= 500], ['tower', 'Someone in Switzerland', 'Bind a reinsurance programme', S => !!S.mutual?.bound],
  ['survive', 'Still Standing', 'Keep the Mutual solvent through a catastrophe', S => S.mutual && S.mutual.ytd.cat + (S.mutual.fy?.cat || 0) > 2e6 && capOf(S) > 0], ['gap', 'Nobody Left Out', 'Get the protection gap below 5%', S => (S.stats.protectionGap ?? 1) < 0.05],
  ['ten', 'Ten Million Reasons', 'Reach $10m net worth', S => (S.stats.netWorth || 0) >= 1e7], ['retro', 'Gutter Guards For All', 'Retrofit 250 homes', S => (S.retrofits || 0) >= 250],
];
export function reportsPanel(A) {
  const S = A.S, tab = A.ui.repTab || 'score'; let body = '';
  const built = S.props.filter(p => p.projId && p.status !== 'construction').reduce((s, p) => s + (TYPES[p.type]?.dwellings || 1), 0);
  if (tab === 'score') {
    const sc = score(S); body += `<div class="scorebig"><div class="sgrade" style="background:${{ A: '#2f7d4f', B: '#5b8f3a', C: '#b88a1e', D: '#c0622b', E: '#a3302a' }[sc.grade[1]]}">${sc.grade[1]}</div><div><div class="sv"><b>${sc.total}</b> / 100 · ${sc.grade[2]}</div><div class="sub">Jindabyne Score: your business and the town, together</div></div></div>
<div class="row"><button class="btn" onclick="HSJ.reportCard()">Report card so far</button><button class="btn sec" onclick="HSJ.goal()">What's the point?</button></div>`;
    body += `<h3>Scorecard</h3>${kv([['Developer net worth', money(S.stats.netWorth || 0)], ['Dwellings and beds built', fmt(built)], ['Worker beds provided', fmt(S.props.filter(p => p.projId && p.type === 'worker' && p.status !== 'construction').length * 24)], ['Homes in the region with no insurance', pct(S.stats.protectionGap || 0)], ['Mutual capital', S.mutual ? money(capOf(S)) : '—'], ['Mutual solvency', S.mutual?.solv != null ? pct(S.mutual.solv, 0) : '—'], ['Homes retrofitted', fmt(S.retrofits || 0)], ['Housing stress', `${Math.round(S.econ.housingStress * 100)} / 100`], ['Catastrophes so far', S.log.length], ['Uninsured losses in the region', money(S.log.reduce((s, e) => s + e.unins, 0))]])}`;
    const h = S.history.slice(-200); body += `<h3>Protection gap over time</h3>` + lineChart([{ label: 'Uninsured homes', col: '#b6452c', pts: h.map(x => [x.d, x.gap]) }], { fx: v => yearOf(v) + '', fy: v => pct(v, 0), y0: 0 });
    body += `<h3>Achievements</h3>${ACHIEVEMENTS.map(([id, t, d]) => `<span class="ach ${S.ach[id] ? 'got' : ''}" title="${esc(d)}">${S.ach[id] ? '★' : '☆'} ${t}</span>`).join('')}`;
  }
  if (tab === 'events') body += `<table class="t"><tr><th>Date</th><th>Event</th><th class="n">Damage</th><th class="n">Uninsured</th></tr>${S.log.map(e => `<tr><td>${dateStr(e.d)}</td><td>${esc(e.t)}</td><td class="n">${money(e.gross)}</td><td class="n">${money(e.unins)}</td></tr>`).join('') || '<tr><td colspan=4>Nothing yet.</td></tr>'}</table><h3>Notes</h3>${S.notes.slice(0, 30).map(n => `<div class="note ${n.kind === 'alarm' ? 'bad' : n.kind === 'good' ? 'good' : ''}"><small>${dateStr(n.d)} · ${esc(n.who || '')}</small><br>${esc(n.t)}</div>`).join('')}`;
  return { title: 'Reports', sub: monthStr(S.day), tabs: [['score', 'Scorecard'], ['events', 'Events and notes']], tab, body, setTab: t => { A.ui.repTab = t; A.render(); }, acts: {} };
}

// ------------------------------------------------------------- site list ----
export function sitesPanel(A) {
  const S = A.S; const list = [...SITES, ...S.custom];
  const body = `<p class="sub">Opportunity sites around the lake. Click one to fly there.</p><table class="t"><tr><th>Site</th><th class="n">Slope</th><th class="n">Views</th><th class="n">Price</th></tr>${list.map(s => { const a = siteAnalysis(A, s), lk = S.mode === 'campaign' && s.ch > S.unlocked.ch;
    return `<tr><td><a href="#" data-act="go" data-v="${s.id}">${esc(s.name)}</a> ${S.sites[s.id]?.owned ? badge('Ours', 'good') : lk ? badge('Ch ' + s.ch) : ''}</td><td class="n">${a.slope.toFixed(1)}°</td><td class="n">${Math.round(a.view * 100)}%</td><td class="n">${money(D.landPrice(S, a))}</td></tr>`; }).join('')}</table>`;
  return { title: 'Sites', sub: 'Where we could build', body, acts: { go: v => A.openSite(v) } };
}
export function compareHTML(A) {
  const S = A.S, list = SITES.filter(s => S.mode !== 'campaign' || s.ch <= S.unlocked.ch);
  const rows = list.map(s => { const a = siteAnalysis(A, s), t = s.types.find(x => typeOk(S, x)) || 'house', n = Math.max(1, Math.min(4, D.capacity(a, t, {}, s.cap))); const e = D.estimate(S, s, a, { type: t, units: n, std: 'std', mit: {}, tenure: TYPES[t].tenure[0], equityShare: 0.4 }); const hz = siteHazardSummary(A, s, a).t;
    return `<tr><td>${esc(s.name)}</td><td class="n">${a.slope.toFixed(1)}°</td><td class="n">${Math.round(a.view * 100)}%</td><td class="n">${(a.dTown / 1000).toFixed(1)} km</td><td class="n">${money(D.landPrice(S, a))}</td><td class="n">${n} × ${TYPES[t].name.toLowerCase()}</td><td class="n">${pct(e.margin)}</td><td class="n">${pct(hz.catRate, 2)}</td></tr>`; }).join('');
  return `<p class="sub">Each site with a small default plan (standard construction, no mitigation). Hazard: modelled expected annual loss as a share of rebuild cost for a standard house.</p><table class="t"><tr><th>Site</th><th class="n">Slope</th><th class="n">Views</th><th class="n">To town</th><th class="n">Land</th><th class="n">Default plan</th><th class="n">Margin</th><th class="n">Hazard</th></tr>${rows}</table>`;
}

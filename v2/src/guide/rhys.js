// Rhys's contextual recommendation engine (an expanded descendant of Harbourline's ideaScan).
// Each rule inspects the live simulation and returns a recommendation with a priority, the
// person it comes from, a target to show, an explanation and an action Rhys can perform.
import { money, pct, monthOf, MONTHS } from '../core/util.js';
import { TYPES, SITES, INSURERS } from '../sim/catalog.js';
import { has, chapter, fill } from '../story/campaign.js';
import { capOf, overdraftLimit } from '../sim/game.js';
import { overdraftRate } from '../sim/develop.js';
import { FDR } from '../sim/hazard.js';

// `ui` is the interface state (what is open, the planner's numbers); `app` is the application, whose functions the
// buttons call (openPanel, showWhere, setOverlay, openSite, autoInsure, toast).
export function scan(S, ui, app = ui) {
  const out = [], add = o => { if (S.snooze[o.id] && S.snooze[o.id] > S.day) return; out.push(o); };
  const m = monthOf(S.day), cash = S.acc.dev.cash;
  const mine = S.props.filter(p => p.owner === 'player' && p.status !== 'sold');
  // 1. pending decisions
  for (const d of S.decisions) {
    if (d.k === 'reinsurance' && S.mutual?.rnPending) add({ id: 'dec-reins', pri: 10, who: 'kristine', mood: 'thoughtful', t: `It's July: the Mutual's reinsurance has expired. ${S.reins.news} Until we bind a new programme, every catastrophe loss sits entirely on our capital.`, why: 'Reinsurance renews each 1 July in this game (a fictional convention for the Mutual).', act: { label: 'Open the tower', fn: () => app.openPanel('mutual', 'reins') } });
  }
  // 1b. overdrawn: the overdraft costs money every month and has a limit
  if (cash < 0) { const lim = overdraftLimit(S), full = -cash >= lim - 1;
    add({ id: 'dec-insolv', pri: full ? 11 : 9.2, who: 'leila', mood: 'alarmed', t: `We're ${money(-cash)} overdrawn, and the bank charges ${pct(overdraftRate(S), 1)} a year on it. ${full ? `That's the limit: the bank has stopped paying our bills, so building work, premiums and repairs wait until money comes in.` : `At ${money(lim)} it stops paying our bills and the builders go home.`} Sell something, cut prices on unsold stock or raise equity.`, act: { label: 'Show me the options', fn: () => app.openPanel('finance') } }); }
  // 2. campaign objective
  if (S.mode === 'campaign') { const ch = chapter(S), st = ch.steps[S.campaign.step];
    if (st) add({ id: 'obj', pri: 9, who: 'rhys', mood: 'neutral', t: fill(st.t, S, ui), obj: st.obj, where: st.where, act: st.where ? { label: 'Show me where', fn: () => app.showWhere(st.where) } : null, manual: st.manual, campaign: 1 }); }
  // 3. active hazard warnings
  for (const ev of S.events) if (ev.state === 'warned') add({ id: 'warn' + ev.id, pri: 9.5, who: ev.p === 'fire' ? 'liam' : 'rhys', mood: 'alarmed', t: ev.p === 'fire' ? `Fire weather warning: ${FDR[ev.c]} fire danger in the next couple of days. Insurers won't sell new cover now, so check who's covered and who isn't.` : ev.p === 'rain' ? 'The Bureau has issued a severe weather warning for heavy rain. Creek lines and steep cuttings are where trouble starts.' : ev.p === 'hail' ? 'Severe thunderstorm warning: large hail possible.' : 'Damaging wind warning for the alpine areas.', act: { label: ev.p === 'fire' ? 'Show the bushfire map' : 'Show the flood map', fn: () => app.setOverlay(ev.p === 'fire' ? 'fire' : ev.p === 'rain' ? 'flood' : 'eal') } });
  // 4. uninsured finished properties
  const unins = mine.filter(p => (p.status === 'complete' || p.status === 'damaged') && !p.pol && p.tenure !== undefined);
  if (unins.length && has(S, 'insurance')) add({ id: 'unins', pri: 8, who: 'alex', mood: 'concerned', t: `${unins.length} finished ${unins.length > 1 ? 'properties are' : 'property is'} uninsured. If one burns, we lose the lot, and the bank calls it a breach.`, act: { label: 'Get quotes', fn: () => app.openPanel('insurance') }, auto: () => app.autoInsure(unins) });
  // 5. loans in breach
  for (const L of S.loans) if (L.status === 'breach') add({ id: 'breach' + L.id, pri: 9, who: 'leila', mood: 'alarmed', t: `A loan is in breach (loan-to-value ${pct(L.lvr || 0, 0)}). Insure the security or pay some debt down within ${Math.max(0, 90 - (S.day - L.breachDay))} days or the bank forces a sale.`, act: { label: 'Open finance', fn: () => app.openPanel('finance') } });
  // 6. cash runway
  const commits = S.projects.filter(p => p.stage === 'construction' || p.stage === 'approval').reduce((s, p) => { const L = S.loans.find(l => l.id === p.loanId); const left = p.budgetBuild * (1 - p.progress) - (L ? Math.max(0, L.limit - L.bal) : 0); return s + Math.max(0, left); }, 0);
  if (commits > cash * 0.9 && commits > 2e5) add({ id: 'runway', pri: 7.5, who: 'leila', mood: 'concerned', t: `The loans won't cover everything: we still need about ${money(commits)} of our own money for current projects and have ${money(cash)}. A profitable project can still sink us if the cash runs out first.`, act: { label: 'Show me the numbers', fn: () => app.openPanel('finance') } });
  // 7. unsold stock
  for (const pr of S.projects) if (pr.stage === 'complete' && pr.plan.tenure === 'sell' && S.day - pr.doneDay > 120 && !pr.priceCut) add({ id: 'cut' + pr.id, pri: 5.5, who: 'roxanne', mood: 'thoughtful', t: `${pr.name} has been on the market four months. A 7% price cut roughly doubles the chance of selling each month, and stops the interest clock.`, act: { label: 'Cut prices 7%', fn: () => { pr.priceCut = 1; app.toast('Prices cut at ' + pr.name, 'good'); } } });
  // 8. fire season prep
  if (has(S, 'overlays') && (m === 9 || m === 10) && mine.length) add({ id: 'fireseason' + Math.floor(S.day / 360), pri: 5, who: 'liam', mood: 'thoughtful', t: 'Bushfire season starts next month. Check the bushfire map over our properties. Defensible space and a second access road both reduce modelled losses, and Alex notices.', act: { label: 'Show the bushfire map', fn: () => app.setOverlay('fire') } });
  // 9. idle land
  for (const s of [...SITES, ...S.custom]) if (S.sites[s.id]?.owned && !S.projects.some(p => p.siteId === s.id) && S.day - (S.sites[s.id].boughtDay || 0) > 60 && has(S, 'plan')) add({ id: 'idle' + s.id, pri: 4.5, who: 'harry', mood: 'enthusiastic', t: `We own ${s.name} and it's just sitting there. Land doesn't pay interest, but it doesn't pay us either. Shall we plan something?`, act: { label: 'Open the planner', fn: () => app.openSite(s.id, 'plan') } });
  // 10. Mutual health
  if (S.mutual && !S.mutual.dead) { const sv = S.mutual.solv; if (sv != null && sv < 1.15) add({ id: 'solv', pri: 8.5, who: 'kristine', mood: 'alarmed', t: `Solvency is ${pct(sv, 0)}. Below 100% at renewal the regulator steps in. Options: raise prices, buy more reinsurance, or inject capital from Harry's company.`, act: { label: 'Open the Mutual', fn: () => app.openPanel('mutual') } });
    if ((S.stats.protectionGap || 0) > 0.18 && has(S, 'subsidy')) add({ id: 'gap', pri: 5, who: 'roxanne', mood: 'concerned', t: `${pct(S.stats.protectionGap, 0)} of homes have no insurance. A small targeted subsidy or less risk-based pricing brings them in, at a cost to someone.`, act: { label: 'Open the Mutual', fn: () => app.openPanel('mutual') } }); }
  // 11. claims to review
  const open = S.claims.filter(c => c.owner === 'player' && !c.seen);
  if (open.length && has(S, 'claims')) add({ id: 'claims' + open[0].ev, pri: 7, who: 'tim', mood: 'thoughtful', t: `I've inspected ${open.length} of our damaged properties. Some of it's covered. Some of it isn't, and you'll want to know why.`, act: { label: "Open Tim's report", fn: () => app.openPanel('claims') } });
  // 12. housing stress
  if (has(S, 'roxanne') && S.econ.housingStress > 0.75) add({ id: 'stress' + Math.floor(S.day / 180), pri: 4, who: 'roxanne', mood: 'concerned', t: `Rents are up ${pct(S.econ.rentIdx - 1, 0)} and seasonal workers can't find beds. Tourism businesses are short-staffed. Worker accommodation would ease it, and the regional fund offers a grant for it.`, act: { label: 'Show Cobbin Creek Flats', fn: () => app.openSite('cobbin-flats') } });
  // 13. opportunities from Harry
  if (has(S, 'plan') && !S.projects.some(p => p.stage === 'construction' || p.stage === 'approval') && cash > 2e6 && S.mode !== 'campaign') { const s = SITES.find(s => has(S, 'all') || s.ch <= S.unlocked.ch && !S.sites[s.id].owned); if (s) add({ id: 'opp' + s.id, pri: 3.5, who: 'harry', mood: 'enthusiastic', t: `Nothing under construction and ${money(cash)} in the bank. ${s.name}: ${s.pitch}`, act: { label: 'Have a look', fn: () => app.openSite(s.id) } }); }
  out.sort((a, b) => b.pri - a.pri); return out;
}
// A short answer to "Why is this happening?" based on the latest notable events
export function why(S) {
  const n = S.notes.find(n => n.kind === 'alarm' || n.kind === 'warn'); if (n) return { who: n.who?.toLowerCase() || 'rhys', t: n.t };
  if (S.log[0]) return { who: 'tim', t: `The last event was ${S.log[0].t}: ${S.log[0].n} properties damaged, ${money(S.log[0].gross)} of damage across the region, ${money(S.log[0].unins)} of it uninsured.` };
  return { who: 'rhys', t: "Nothing dramatic so far. Long may it last." };
}

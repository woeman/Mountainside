// Full-screen "scenes" built on the supplied artwork: main menu, act briefings and summaries,
// ambitions, Headquarters, the annual review, The Alpine Chronicle, catastrophe loss reports,
// failure and the 2050 epilogue. Every figure shown is read from the live game state.
import { ART, eventArtKey } from '../assets.js';
import { $, $$, face, say, kv, nameOf, roleOf } from './kit.js';
import { money, pct, fmt, dateStr, yearOf, monthOf, esc, clamp, MONTHS } from '../core/util.js';
import { PATHS, DYNASTY, pathStatus, stressTest, ACTS, actOf, actStatus, metrics, LANDMARKS, projectProfit } from '../sim/paths.js';
import * as GM from '../sim/game.js';
import { TYPES, INSURERS } from '../sim/catalog.js';
import { BOARD, agenda, views, boardDue, resolve, contribute } from '../sim/board.js';
import { issueDate } from '../story/chronicle.js';
import { score } from '../sim/score.js';
import { PERIL_NAME } from '../sim/hazard.js';

export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'Epilogue'];
const artCss = k => { const a = ART[k]; return a ? `background-image:url('${a.src}'),${a.fallback};background-position:${a.focus};` : 'background:#0f1413;'; };
const SHADE = { left: 'linear-gradient(90deg,rgba(12,16,15,.94) 0%,rgba(12,16,15,.78) 38%,rgba(12,16,15,.25) 70%,rgba(12,16,15,.1))', full: 'linear-gradient(0deg,rgba(12,16,15,.92),rgba(12,16,15,.62) 60%,rgba(12,16,15,.45))', dark: 'linear-gradient(0deg,rgba(10,12,12,.96),rgba(10,12,12,.86))' };

// ------------------------------------------------------------------ scene frame
export function scene(A, o) {
  let s = $('#scene'); if (!s) { s = document.createElement('div'); s.id = 'scene'; s.className = 'scene'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); $('#app').appendChild(s); }
  const render = () => {
    const tab = o.tab, body = typeof o.body === 'function' ? o.body(tab) : o.body;
    s.className = 'scene on ' + (o.cls || '');
    s.innerHTML = `<div class="sbg" style="${o.art ? artCss(o.art) : 'background:#121715'}"></div><div class="sshade" style="background:${SHADE[o.shade || 'left']}"></div>
    <div class="sbody"><div class="shead"><div>${o.kicker ? `<div class="kick">${o.kicker}</div>` : ''}${o.title ? `<h1>${o.title}</h1>` : ''}${o.sub ? `<div class="ssub">${o.sub}</div>` : ''}</div>${o.close !== false ? `<button class="sclose" data-sclose>${o.closeLabel || 'Close'}</button>` : ''}</div>
    ${o.tabs ? `<div class="stabs" role="tablist">${o.tabs.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-stab="${k}">${l}</button>`).join('')}</div>` : ''}
    <div class="scont">${body}</div></div>`;
    $$('[data-stab]', s).forEach(b => b.onclick = () => { o.tab = b.dataset.stab; A.sound?.('click'); render(); });
    const c = $('[data-sclose]', s); if (c) c.onclick = () => closeScene(A, o.onClose);
    o.mount?.(s, render, tab); const f = $('.scont button:not([disabled]), [data-sclose]', s); f?.focus({ preventScroll: true });
  };
  s.classList.add('on'); A.inScene = true; A.sceneClose = () => closeScene(A, o.onClose); A.setSpeed?.(0); render(); return { el: s, render };
}
export function closeScene(A, then) { const s = $('#scene'); if (s) { s.classList.remove('on'); s.innerHTML = ''; } A.inScene = false; A.sceneClose = null; then?.(); }

// ------------------------------------------------------------------- main menu
export function mainMenu(A, o) {
  const m = $('#menu'), sv = o.save;
  m.innerHTML = `<div class="mart" style="${artCss('dawn')}"></div><div class="mshade"></div><div class="mcol">
    <div class="mtitle"><span>A strategy game of property, insurance and catastrophe</span>Mountainside<em>Jindabyne, 2027 to 2050</em></div>
    <div class="tag">Fortune favours the well insured.</div>
    <p class="mgoal">Build a development company on the real slopes above Lake Jindabyne, insure what you build, and keep it all standing through 23 years of fire, flood and boom, so that by 2050 the company and the town are both better off.</p>
    <div class="mlist">${sv ? `<button class="main" data-m="cont">Continue<small>${esc(sv)}</small></button>` : ''}
      <button class="${sv ? '' : 'main'}" data-m="new">New Campaign<small>Five acts, 2027 to 2050, with a guide</small></button>
      <button data-m="sandbox">Sandbox<small>Everything unlocked, your rules</small></button>
      <button data-m="sc">Scenarios<small>Dry decade, insurance crisis, boom town and more</small></button>
      <button data-m="load">Load game<small>Saved games, and import from the earlier version</small></button>
      <button data-m="set">Settings<small>Graphics, sound, text size, motion</small></button>
      <button data-m="how">How to play</button>${o.inGame ? '<button data-m="back">Back to the game</button>' : ''}</div></div>
    <div class="mfoot">Terrain: Copernicus GLO-30 elevation and Sentinel-2 imagery · Map data © OpenStreetMap contributors · All companies and people are fictional · <button data-m="cred">Credits and data sources</button></div>`;
  m.classList.remove('off');
  $$('[data-m]', m).forEach(b => b.onclick = () => o.pick(b.dataset.m));
  $('[data-m]', m)?.focus();
}

// ------------------------------------------------------------- act briefing
export function briefing(A, act, done) {
  const S = A.S, x = metrics(S), ms = act.ms(x, S);
  scene(A, { art: act.art, kicker: act.n < 6 ? `Act ${ROMAN[act.n]} · ${yearOf(S.day)}` : act.kicker, title: act.title, closeLabel: 'Begin', onClose: done,
    body: `<div class="sgrid one"><div class="sglass brief">${act.brief.map(([w, m, t]) => say(w, m, t, 52)).join('')}
      <h3>To complete this act</h3><ul class="mslist">${ms.map(m => `<li>${esc(m.label)}${m.t != null && m.op && m.fmt(m.t) !== 'Yes' ? ` <small>(${m.op} ${m.fmt(m.t)})</small>` : ''}</li>`).join('')}</ul>
      ${act.reward ? `<p class="sub"><b>Reward:</b> ${esc(act.reward.text)}</p>` : ''}<p class="sub">Your objectives stay in the panel at the top left of the screen.</p>
      <div class="row"><button class="btn go" data-sclose2>Begin</button></div></div></div>`,
    mount: s => { $('[data-sclose2]', s).onclick = () => closeScene(A, done); } });
}
// ----------------------------------------------------------- act completed
export function actSummary(A, act, rec, done) {
  const S = A.S, x = metrics(S), ms = act.ms(x, S), nxt = ACTS.find(a => a.n === act.n + 1);
  const rows = [['Net assets', money(rec.nw0 ?? 0) + ' → ' + money(x.nw)], ['Dwellings built', fmt(rec.dw0 ?? 0) + ' → ' + fmt(x.dwellings)], ['Cash', money(x.cash)], ['Uninsured homes in the region', pct(x.gap, 0)], ['Years', `${yearOf(rec.d0 ?? 0)} to ${yearOf(S.day)}`]];
  scene(A, { art: act.n === 3 ? 'dusk' : 'dusk', kicker: `Act ${ROMAN[act.n]} complete`, title: act.title, closeLabel: 'Continue', onClose: done,
    body: `<div class="sgrid one"><div class="sglass">${say('jon', 'neutral', pick(act.n, ["The board has reviewed the year's work. It is, I am told, acceptable.", 'A creditable result. Do not let it go to your head.', 'We survived. That is not nothing, in this business.', 'The regulators have stopped writing to us. I count that as a triumph.', 'A legacy is starting to take shape.']), 52)}
      <h3>Milestones</h3><ul class="mslist done">${ms.map(m => `<li>✓ ${esc(m.label)} <small>${m.fmt(m.v)}</small></li>`).join('')}</ul>${kv(rows)}
      ${act.reward ? `<div class="note good"><b>Reward:</b> ${esc(act.reward.text)}</div>` : ''}${nxt ? `<p class="sub">Next: ${nxt.n < 6 ? `Act ${ROMAN[nxt.n]}, ` : ''}${esc(nxt.title)}${nxt.n < 6 ? '' : ', free play to 2050'}.</p>` : ''}
      <div class="row"><button class="btn go" data-sclose2>Continue</button></div></div></div>`,
    mount: s => { $('[data-sclose2]', s).onclick = () => closeScene(A, done); } });
}
const pick = (n, arr) => arr[(n - 1) % arr.length];

// ----------------------------------------------------------- ambitions
export function ambitionHTML(S, sel) {
  const ps = pathStatus(S).paths;
  return `<div class="ambs">${[...PATHS, DYNASTY].map(p => { const st = ps[p.k]; return `<button class="amb ${sel === p.k ? 'on' : ''}" data-amb="${p.k}">
    <div class="ah">${face(p.who, 'neutral', 44)}<div><b>${p.name}</b><small>${esc(p.blurb)}</small></div></div>
    <ul>${st.c.map(c => `<li class="${c.ok ? 'ok' : ''}"><span>${esc(c.label)}</span><b>${c.fmt(c.v)}${c.fmt(c.t) === 'Yes' ? '' : ` <i>/ ${c.op} ${c.fmt(c.t)}</i>`}</b></li>`).join('')}</ul>
    <div class="mbar"><i style="width:${Math.round(st.p * 100)}%"></i></div><small>${Math.round(st.p * 100)}% of the way there</small></button>`; }).join('')}</div>`;
}
export function ambitionPicker(A, cb, first) {
  const S = A.S;
  scene(A, { art: 'dawn', kicker: first ? 'Before you begin' : 'Headquarters', title: 'Choose your ambition', close: !first, onClose: () => cb(null),
    body: `<div class="sglass wide">${say('jon', 'thoughtful', "Every company needs to know what it is for. Pick one. The board will judge you on it in 2050, and you can change your mind later, at the cost of some explaining.", 48)}
    ${ambitionHTML(S, S.campaign.path)}<p class="sub">Progress is the average of each target's progress. Targets are measured on the live game state; at 2050 the targets you have met decide your result. The Jindabyne Score still counts for everyone.</p></div>`,
    mount: s => $$('[data-amb]', s).forEach(b => b.onclick = () => { S.campaign.path = b.dataset.amb; closeScene(A, () => cb(b.dataset.amb)); }) });
}

// ------------------------------------------------------------ Headquarters
const HQ_TABS = [['portfolio', 'Portfolio'], ['funding', 'Funding'], ['insurance', 'Insurance'], ['risk', 'Risk'], ['board', 'Board'], ['ambition', 'Ambition']];
export function hq(A, tab = 'portfolio') {
  const S = A.S;
  scene(A, { art: 'boardroom', shade: 'full', kicker: `Headquarters · ${dateStr(S.day)}`, title: 'Mountainside Developments', tabs: HQ_TABS, tab,
    body: t => hqBody(A, t), mount: (s, re, t) => hqMount(A, s, re, t) });
}
function kpis(list) { return `<div class="kpis">${list.map(([l, v, cls, g]) => `<div class="kpi ${cls || ''}"${g ? ` data-g="${g}"` : ''}><small>${l}</small><b>${v}</b></div>`).join('')}</div>`; }
function hqBody(A, tab) {
  const S = A.S, x = metrics(S), st = S.stats;
  if (tab === 'portfolio') {
    const rows = S.projects.map(pr => { const pp = projectProfit(S, pr), ty = TYPES[pr.plan.type]; return `<tr><td>${esc(pr.name)}</td><td>${pr.units.length} × ${esc(ty.name.toLowerCase())}</td><td>${{ approval: 'Awaiting approval', construction: `Building, ${Math.round(pr.progress * 100)}%`, complete: pr.plan.tenure === 'sell' ? `Selling (${pr.sold || 0} sold)` : 'Operating', done: 'Sold out' }[pr.stage] || pr.stage}</td><td class="n">${money(pp.cost)}</td><td class="n ${pp.profit < 0 ? 'neg' : ''}">${money(pp.profit)}${pp.done ? '' : ' <small>est.</small>'}</td></tr>`; }).join('');
    const held = S.props.filter(p => p.owner === 'player' && p.projId && p.status !== 'construction'), hv = held.reduce((s, p) => s + (p.mv || 0) * (1 - (p.dmg || 0)), 0);
    const land = Object.entries(S.sites).filter(([id, s]) => s.owned && !S.projects.some(pr => pr.siteId === id));
    return `${kpis([['Net assets', money(x.nw), '', 'netWorth'], ['Cash', money(x.cash), x.cash < 0 ? 'bad' : ''], ['Debt', money(x.debt), x.gearing > 0.55 ? 'bad' : '', 'debt'], ['Dwellings built', fmt(x.dwellings)], ['Properties held', fmt(held.length)], ['Jindabyne Score', score(S).total + ' / 100']])}
    <div class="sgrid"><div class="sdoc"><h3>Projects</h3>${rows ? `<table class="t"><tr><th>Site</th><th>What</th><th>Stage</th><th class="n">Cost</th><th class="n">Profit</th></tr>${rows}</table><p class="sub">Profit on unfinished projects is the feasibility estimate less known overruns. On finished ones it is sales (or current value for what we keep) plus grants, less total cost.</p>` : '<p>No projects yet. Open Sites in the toolbar to find land.</p>'}</div>
    <div class="sglass"><h3>Held for income</h3>${kv([['Properties', fmt(held.length)], ['Value (after damage)', money(hv)], ['Monthly net income', money(held.reduce((s, p) => s + (p.incomeM || 0), 0))], ['Worker beds', fmt(x.workerBeds)], ['Land bank (unbuilt sites)', land.length ? land.map(([id]) => esc(GM.siteById(S, id)?.name || id)).join(', ') : 'None']])}
    <h3>The team's view</h3>${teamLine(S)}</div></div>`;
  }
  if (tab === 'funding') {
    const L = S.loans.filter(l => l.bal > 0);
    return `${kpis([['Cash', money(x.cash), x.cash < 0 ? 'bad' : ''], ['Debt', money(x.debt)], ['Debt / assets', pct(x.gearing, 0), x.gearing > 0.55 ? 'bad' : '', 'lvr'], ['Cash rate', pct(S.econ.cash, 2)], ['Regional fund', money(S.acc.council.cash)], ['We have given', money(S.policy.contrib || 0)]])}
    <div class="sgrid"><div class="sdoc"><h3>Loans</h3>${L.length ? `<table class="t"><tr><th>Project</th><th>Type</th><th class="n">Balance</th><th class="n">Rate</th><th>Status</th></tr>${L.map(l => `<tr><td>${esc(S.projects.find(p => p.id === l.projId)?.name || '')}</td><td>${l.kind}</td><td class="n">${money(l.bal)}</td><td class="n">${pct(l.rate, 2)}</td><td>${l.status === 'breach' ? '<b class="neg">In breach</b>' : 'OK'}</td></tr>`).join('')}</table>` : '<p>No loans outstanding.</p>'}
    <p class="sub">Construction loans are repaid from sales. Loans on properties we keep become investment loans, which the bank checks monthly: over 70% of the property's value, or any uninsured security, puts the loan in breach.</p></div>
    <div class="sglass"><h3>Give to the regional resilience fund</h3><p class="sub">A gift to the council-run fund that pays for bushfire retrofits, insurance subsidies and Key Worker grants. The money leaves the company for good.</p>
    <div class="row"><button class="btn sec" data-give="250000" ${x.cash < 4e5 ? 'disabled' : ''}>Give $250k</button><button class="btn sec" data-give="1000000" ${x.cash < 1.2e6 ? 'disabled' : ''}>Give $1m</button></div>
    ${say('leila', x.cash < x.debt * 0.1 + 1e6 ? 'concerned' : 'neutral', x.cash < x.debt * 0.1 + 1e6 ? `I'd keep at least ${money(x.debt * 0.1 + 1e6)} in the bank. We have ${money(x.cash)}.` : 'We can afford to be generous, within reason.', 40)}</div></div>`;
  }
  if (tab === 'insurance') {
    const held = S.props.filter(p => p.owner === 'player' && p.status !== 'construction' && p.status !== 'sold' && p.status !== 'destroyed'), un = held.filter(p => !p.pol), prem = held.reduce((s, p) => s + (p.pol?.prem || 0), 0);
    const by = {}; for (const p of held) if (p.pol) by[p.pol.ins] = (by[p.pol.ins] || 0) + 1;
    return `${kpis([['Properties insured', `${held.length - un.length} of ${held.length}`, un.length ? 'bad' : 'good'], ['Premiums a year', money(prem), '', 'premium'], ['Uninsured homes, region', pct(x.gap, 0), x.gap > 0.15 ? 'bad' : '', 'gap'], ['Insurer appetite', S.ins.meridian.withdrawn ? 'Meridian has left' : 'Normal']])}
    <div class="sgrid"><div class="sdoc"><h3>Our cover</h3>${held.length ? `<table class="t"><tr><th>Insurer</th><th class="n">Properties</th></tr>${Object.entries(by).map(([k, n]) => `<tr><td>${k === 'mutual' ? 'High Country Mutual' : esc(INSURERS[k]?.name || k)}</td><td class="n">${n}</td></tr>`).join('')}${un.length ? `<tr><td><b class="neg">Uninsured</b></td><td class="n">${un.length}</td></tr>` : ''}</table>` : '<p>Nothing finished to insure yet. Buildings under construction are covered by the construction policy chosen when the plans were lodged.</p>'}
    ${un.length ? `<button class="btn go" data-insall>Insure all ${un.length} at the best available price</button>` : ''}<p class="sub">Open Insurance in the toolbar for quotes, excesses and exclusions property by property.</p></div>
    <div class="sglass">${say('alex', un.length ? 'concerned' : 'neutral', un.length ? `${un.length} of our properties have no cover. One bad afternoon and that comes straight off our net assets, and the bank will call the loans.` : 'Everything we hold is insured. Check the excesses and exclusions before the fire season.', 44)}</div></div>`;
  }
  if (tab === 'risk') {
    const t = stressTest(S), ev = S.log.slice(0, 8);
    let eal = 0, byP = {}; for (const p of S.props) { const t = p._tc || p._t; if (p.owner !== 'player' || !t || p.status === 'sold') continue; eal += (t.cat || 0) + (t.att || 0); for (const [k, v] of Object.entries(t.byPeril || {})) if (k !== 'total' && typeof v === 'number') byP[k] = (byP[k] || 0) + v; }
    return `${kpis([['Stress test', t.pass ? 'Passed' : 'Not passed', t.pass ? 'good' : 'bad'], ['Catastrophes so far', fmt(S.log.length)], ['Uninsured share of damage', pct(x.unInsShare, 0), x.unInsShare > 0.3 ? 'bad' : ''], ['Mutual solvency', x.solv != null ? pct(x.solv, 0) : x.mutual ? 'not measured yet: run the model in the Mutual panel' : '—', x.solv != null && x.solv < 1.2 ? 'bad' : '', 'solvency']])}
    <div class="sgrid"><div class="sdoc"><h3>Board stress test</h3><p class="sub">Would we survive a very bad year? The board checks four things.</p><ul class="mslist">${t.tests.map(q => `<li class="${q.ok ? 'ok' : 'no'}">${q.ok ? '✓' : '✗'} ${esc(q.label)}${q.t ? ` <small>(${money(q.v)} of ${money(q.t)})</small>` : ''}</li>`).join('')}</ul>
    <h3>Recent catastrophes</h3>${ev.length ? `<table class="t"><tr><th>Date</th><th>Event</th><th class="n">Damage</th><th class="n">Uninsured</th></tr>${ev.map(e => `<tr><td>${dateStr(e.d)}</td><td>${esc(e.t)}</td><td class="n">${money(e.gross)}</td><td class="n">${money(e.unins)}</td></tr>`).join('')}</table>` : '<p>None yet. Enjoy it.</p>'}</div>
    <div class="sglass"><h3>Modelled exposure of what we own</h3>${eal ? kv([['Expected yearly loss (all perils)', money(eal), 'eal'], ...Object.entries(byP).map(([k, v]) => [PERIL_NAME[k] || k, money(v)])]) + '<p class="sub">From the game\'s catastrophe model, not a real hazard assessment.</p>' : '<p class="sub">Shown once we hold insured or quoted properties.</p>'}
    ${say('liam', 'thoughtful', x.unInsShare > 0.3 ? 'Too much of the damage so far has landed on people with no cover. Mitigation and cheaper cover would both help.' : 'Mitigation is cheaper before the fire than after it.', 40)}</div></div>`;
  }
  if (tab === 'board') {
    const V = views(S), ag = agenda(S), due = boardDue(S), who = BOARD.filter(w => V[w]);
    return `<div class="sgrid"><div class="sdoc"><h3>${due ? `Resolution for ${yearOf(S.day)}` : `This year's resolution is passed`}</h3><p class="sub">The board passes one resolution a year. ${due ? 'Choose one; each director has a view.' : `Next one in January ${yearOf(S.day) + 1}.`}</p>
    ${ag.map(r => `<div class="option ${!r.ok || !due ? 'dim' : ''}"><b>${esc(r.name)}</b>${r.cost ? ` <small>${money(r.cost)}</small>` : ''}<small>${esc(r.d)}</small>
      <div class="views">${who.map(w => { const [stn, why] = V[w][r.k]; return `<span class="stance ${stn}" title="${esc(nameOf(w) + ': ' + why)}">${nameOf(w)}: ${stn === 'for' ? 'for' : stn === 'against' ? 'against' : 'unsure'}</span>`; }).join('')}</div>
      ${due && r.ok ? `<button class="btn sm" data-res="${r.k}">Pass this resolution</button>` : !r.ok ? '<small class="neg">Not possible right now.</small>' : ''}</div>`).join('')}</div>
    <div class="sglass"><h3>What the directors say</h3>${who.map(w => { const best = ag.filter(r => r.ok).find(r => V[w][r.k][0] === 'for') || ag[0]; return say(w, V[w][best.k][0] === 'for' ? 'confident' : 'thoughtful', `<b>${esc(best.name)}.</b> ${esc(V[w][best.k][1])}`, 40); }).join('')}
    <h3>Minutes</h3>${(S.policy.minutes || []).slice(0, 6).map(m => `<p class="sub">${dateStr(m.d)}: ${esc(m.t)}</p>`).join('') || '<p class="sub">No resolutions yet.</p>'}</div></div>`;
  }
  if (tab === 'ambition') return `<div class="sglass wide">${ambitionHTML(S, S.campaign.path)}<p class="sub">Click an ambition to make it the company's goal. The objective panel tracks it.</p></div>`;
  return '';
}
function teamLine(S) {
  const x = metrics(S), out = [], going = S.projects.filter(p => p.stage === 'construction' || p.stage === 'approval').length;
  out.push(say('harry', 'enthusiastic', x.completed ? `${x.completed} project${x.completed > 1 ? 's' : ''} done, ${going} on the go. Let's find the next site.` : going ? `${going} project${going > 1 ? 's' : ''} on the go. I can't wait to see the first one finished.` : "Let's get something built.", 36));
  out.push(say('leila', x.gearing > 0.5 || x.cash < 0 ? 'concerned' : 'neutral', x.cash < 0 ? 'We are overdrawn. Sell something or raise money.' : x.gearing > 0.5 ? `Debt is ${pct(x.gearing, 0)} of our assets. I'd like that lower before we start anything big.` : `Debt is ${pct(x.gearing, 0)} of assets. Comfortable.`, 36));
  if (x.insuredShare != null && x.insuredShare < 1) out.push(say('alex', 'concerned', 'Some of what we hold is uninsured. Fix that first.', 36));
  if (x.stress > 0.6) out.push(say('roxanne', 'concerned', `Housing stress is ${x.stress.toFixed(2)}. Worker beds would help the town and fill quickly.`, 36));
  return out.join('');
}
function hqMount(A, s, re, tab) {
  const S = A.S;
  $$('[data-give]', s).forEach(b => b.onclick = () => { const t = contribute(S, +b.dataset.give); A.toast(t, 'good', 'roxanne'); A.sound('good'); A.after?.(); re(); });
  const ia = $('[data-insall]', s); if (ia) ia.onclick = () => { A.autoInsure(S.props.filter(p => p.owner === 'player' && p.status !== 'construction' && p.status !== 'sold' && p.status !== 'destroyed' && !p.pol)); A.after?.(); re(); };
  $$('[data-res]', s).forEach(b => b.onclick = () => { const t = resolve(S, b.dataset.res); if (t) { A.toast(t, 'good', 'jon'); A.sound('good'); } A.after?.(); re(); });
  $$('[data-amb]', s).forEach(b => b.onclick = () => { S.campaign.path = b.dataset.amb; A.toast(`New ambition: ${[...PATHS, DYNASTY].find(p => p.k === b.dataset.amb).name}.`, 'good', 'jon'); A.after?.(); re(); });
}

// ------------------------------------------------------------ annual review
export function annualReview(A, done) {
  const S = A.S, x = metrics(S), y = yearOf(S.day) - 1, ago = S.day - 360, near = S.history.filter(h => Math.abs(h.d - ago) <= 45).sort((a, b) => Math.abs(a.d - ago) - Math.abs(b.d - ago))[0], open0 = S.ledger.find(l => l.e === 'dev' && l.c === 'capital')?.a;
  // last January's figures; in the first year, the opening capital (there is no score to compare with yet)
  const prev = S.day <= 400 && open0 ? { nw: open0, cash: open0, debt: 0 } : near || {};
  const evs = S.log.filter(e => e.d > S.day - 360 && e.gross > 0), built = S.projects.filter(p => p.doneDay > S.day - 360), sc = score(S);
  // arrow shows the direction; colour shows whether it is good news (less debt is good)
  const d = (a, b, f = money, lowerIsBetter = false) => b == null || f(Math.abs(a - b)) === f(0) ? f(a) : `${f(a)} <small class="${(a >= b) !== lowerIsBetter ? 'up' : 'dn'}">${a >= b ? '▲' : '▼'} ${f(Math.abs(a - b))}</small>`;
  const path = S.campaign.path ? pathStatus(S).paths[S.campaign.path] : null;
  const lodged = S.projects.filter(p => p.startDay > S.day - 360 && !(p.doneDay > S.day - 360)), dnw = prev.nw != null ? x.nw - prev.nw : 0, money_lines = [
    ...lodged.map(p => `<li>${p.stage === 'approval' ? 'Lodged plans for' : 'Started building'} ${esc(p.name)}: ${p.units.length} ${esc(p.units.length > 1 ? TYPES[p.plan.type].plural : TYPES[p.plan.type].name.toLowerCase())}.</li>`),
    prev.nw != null && Math.abs(dnw) > 0.05 * Math.max(1e6, Math.abs(prev.nw)) ? `<li>Net assets ${dnw > 0 ? 'rose' : 'fell'} by ${money(Math.abs(dnw))} over the year.</li>` : '',
    x.cash < 0 ? `<li>We ended the year ${money(-x.cash)} overdrawn.</li>` : ''].filter(Boolean);
  scene(A, { art: 'boardroom', shade: 'full', kicker: `Annual review · January ${y + 1}`, title: `The year ${y}`, tabs: [['year', 'The year'], ['board', 'Board resolution']], tab: 'year', closeLabel: 'Close the meeting', onClose: done,
    body: t => t === 'year' ? `${kpis([['Net assets', d(x.nw, prev.nw)], ['Cash', d(x.cash, prev.cash)], ['Debt', d(x.debt, prev.debt, money, true)], ['Jindabyne Score', d(sc.total, prev.sc, v => String(Math.round(v)))], ['Uninsured homes', pct(x.gap, 0)], ...(S.mutual ? [['Mutual capital', d(x.mcap, prev.mcap)]] : [])])}
      <div class="sgrid"><div class="sdoc"><h3>What happened</h3><ul class="mslist">${built.map(p => `<li>Finished ${esc(p.name)}: ${p.units.length} ${esc(p.units.length > 1 ? TYPES[p.plan.type].plural : TYPES[p.plan.type].name.toLowerCase())}.</li>`).join('')}${evs.map(e => `<li>${esc(e.t)}: ${money(e.gross)} of damage, ${money(e.unins)} uninsured.</li>`).join('')}${money_lines.join('')}${!built.length && !evs.length && !money_lines.length ? '<li>A quiet year.</li>' : ''}</ul>
      ${path ? `<h3>Our ambition: ${esc(path.name)}</h3><div class="mbar big"><i style="width:${Math.round(path.p * 100)}%"></i></div><p class="sub">${Math.round(path.p * 100)}% of the way. ${path.c.filter(c => !c.ok).map(c => `${esc(c.label)}: ${c.fmt(c.v)} of ${c.fmt(c.t)}.`).join(' ')}</p>` : ''}</div>
      <div class="sglass">${teamLine(S)}</div></div>` : hqBody(A, 'board'),
    mount: (s, re, t) => hqMount(A, s, re, t) });
}

// ---------------------------------------------------------- the Chronicle
export function chronicle(A, i = 0) {
  const S = A.S, list = S.news || [], ed = list[i];
  scene(A, { shade: 'dark', cls: 'news', kicker: 'The local paper', title: '', closeLabel: 'Close',
    body: ed ? `<div class="paper"><div class="mast"><h1>The Alpine Chronicle</h1><div class="ed"><span>No. ${ed.no}</span><span>${issueDate(ed.d)}</span><span>Jindabyne · Snowy Mountains</span></div></div>
      <div class="cols"><div class="lead"><div class="kick">${esc(ed.lead.kick)}</div><h2>${esc(ed.lead.h)}</h2>${ed.lead.p.map(p => `<p>${esc(p)}</p>`).join('')}
      <div class="fig">Weekly rent ${money(ed.fig.rent)} · Visitors this month ${fmt(ed.fig.tourists)} · Homes uninsured ${pct(ed.fig.gap, 0)}</div></div>
      <div class="side">${ed.side.map(a => `<article><div class="kick">${esc(a.kick)}</div><h4>${esc(a.h)}</h4>${a.p.slice(0, 2).map(p => `<p>${esc(p)}</p>`).join('')}</article>`).join('')}</div></div>
      <div class="arch"><b>Earlier editions:</b> ${list.slice(0, 18).map((e, j) => j === i ? `<b>${issueDate(e.d)}</b>` : `<button data-ed="${j}">${issueDate(e.d)}</button>`).join(' · ')}</div>
      <div class="foot">A fictional newspaper written from events in your game. Not real news; no real people, insurers or properties are described.</div></div>` : '<div class="sglass"><p>The first edition comes out at the end of the month.</p></div>',
    mount: s => $$('[data-ed]', s).forEach(b => b.onclick = () => chronicle(A, +b.dataset.ed)) });
}

// -------------------------------------------------------- catastrophe report
export function lossReport(A, ev, acc, title, o = {}) {
  const S = A.S, insd = Object.values(acc.ins).reduce((a, b) => a + b, 0), mine = acc.player, re = acc.mutualRe, fire = ev.p === 'fire';
  const myLoss = mine.reduce((s, c) => s + c.loss, 0), myPaid = mine.reduce((s, c) => s + c.paid, 0), open = S.claims.filter(c => c.status === 'open').reduce((s, c) => s + (c.paid - (c.settled || 0)), 0);
  const months = mine.length ? Math.max(...mine.map(c => c.months)) : 0;
  const by = Object.entries(acc.byInsurer || {}).map(([k, v]) => [k === 'mutual' ? 'High Country Mutual' : INSURERS[k]?.name || k, v]);
  const art = eventArtKey(ev, acc), cap = art && ART[art]?.caption;
  scene(A, { art, shade: art ? 'left' : 'dark', kicker: `${dateStr(S.day)} · Loss report`, title: esc(title), closeLabel: 'Continue', onClose: o.done,
    sub: fire ? '<span class="artnote">Illustration of a bushfire aftermath. It is not a picture of this fire or its footprint.</span>' : cap ? `<span class="artnote">Illustration: ${esc(cap)} It is not a picture of this event or where it struck.</span>` : '',
    body: `<div class="sgrid"><div class="sdoc"><h3>Across the region</h3><div class="lossgrid">
      <span>Buildings damaged</span><b>${fmt(acc.n)}${acc.dest ? ` (${fmt(acc.dest)} destroyed)` : ''}</b><span>Total damage</span><b>${money(acc.gross)}</b>
      ${by.map(([n, v]) => `<span>Paid by ${esc(n)}</span><b>${money(v.paid)}</b>`).join('')}
      <span>Excesses paid by owners</span><b>${money(acc.excess)}</b><span>Excluded by policy terms</span><b>${money(acc.excl)}</b><span>Above the sum insured</span><b>${money(acc.under)}</b>
      <span>No insurance at all</span><b>${money(acc.unins)}</b><span class="t">Paid by insurers</span><b class="t">${money(insd)}</b><span class="t">Borne by owners</span><b class="t">${money(acc.gross - insd)}</b></div>
      ${re ? `<h3>High Country Mutual</h3><div class="lossgrid"><span>Claims on the Mutual</span><b>${money(re.L)}</b><span>Recovered from reinsurers</span><b>${money(re.rec)}</b>${re.bond ? `<span>Catastrophe bond</span><b>${money(re.bond)}</b>` : ''}<span class="t">Net cost to the Mutual</span><b class="t">${money(re.net)}</b><span>Mutual capital now</span><b>${money(GM.capOf(S))}</b></div>` : ''}</div>
      <div class="sglass"><h3>Our properties</h3>${mine.length ? `<div class="lossgrid"><span>Properties hit</span><b>${mine.length}</b><span>Damage</span><b>${money(myLoss)}</b><span>Insurers will pay</span><b>${money(myPaid)}</b><span class="t">Our cost</span><b class="t">${money(myLoss - myPaid)}</b><span>Rebuild time</span><b>up to ${months} months</b><span>All claims still to be paid (to everyone)</span><b>${money(open)}</b></div>` : '<p class="sub">None of our properties were damaged.</p>'}
      ${say(fire ? 'chris' : 'tim', mine.length ? 'concerned' : 'relieved', fire ? `It's out. ${fmt(acc.n)} buildings damaged, ${fmt(acc.dest)} destroyed. Nobody was hurt.` : `${fmt(acc.n)} buildings damaged across the region.`, 44)}
      ${art === 'flood' ? say('liam', 'thoughtful', "Drainage and slope help explain where the water collected. They don't make every low road a safe bet.", 40) : art === 'landslip' ? say('liam', 'thoughtful', "Slope and soaked ground explain where the hill gave way. They don't make every cutting a safe bet.", 40) : ''}
      ${mine.some(c => !c.ins) ? say('alex', 'concerned', 'Some of what was hit had no insurance. That loss is all ours.', 40) : ''}
      <div class="row"><button class="btn" data-l="tim">Tim's claims report</button>${o.fly ? '<button class="btn sec" data-l="fly">Fly over with Chris</button>' : ''}<button class="btn sec" data-l="ok">Continue</button></div></div></div>`,
    mount: s => $$('[data-l]', s).forEach(b => b.onclick = () => closeScene(A, () => o.pick?.(b.dataset.l))) });
}

// ------------------------------------------------------------- endings
export function epilogue(A, o = {}) {
  const S = A.S, ps = pathStatus(S), sel = S.campaign.path ? ps.paths[S.campaign.path] : null, sc = score(S);
  const met = Object.values(ps.paths).filter(p => p.ok);
  const aim = sel ? (sel.k === 'dynasty' ? 'You set out to build a Mountainside Dynasty' : `You set out to be the ${sel.name}`) : '';
  const verdict = sel ? (sel.ok ? `${aim}, and you did.` : sel.p > 0.75 ? `${aim}. You came close: ${Math.round(sel.p * 100)}% of the way.` : `${aim}. You got ${Math.round(sel.p * 100)}% of the way.`) : 'You never chose an ambition, which is a kind of choice.';
  scene(A, { art: 'dusk', kicker: `Jindabyne, ${yearOf(S.day)}`, title: sel?.ok ? 'A legacy on the mountain' : 'The view from 2050', closeLabel: 'Keep playing',
    body: `<div class="sgrid one"><div class="sglass">${say('jon', sel?.ok ? 'enthusiastic' : 'thoughtful', verdict, 56)}
    ${kpis([['Jindabyne Score', `${sc.total} (${sc.grade[1]})`], ['Net assets', money(ps.x.nw)], ['Dwellings built', fmt(ps.x.dwellings)], ['Uninsured homes', pct(ps.x.gap, 0)]])}
    <h3>Your record</h3><ul class="mslist">${legacyRecord(S, ps.x).map(t => `<li>${t}</li>`).join('')}</ul>
    <h3>Ambitions achieved</h3><p>${met.length ? met.map(p => `<b>${esc(p.name)}</b>`).join(', ') : 'None in full.'}</p>${ambitionHTML(S, S.campaign.path)}
    <div class="row"><button class="btn go" data-e="card">Full report card</button><button class="btn sec" data-e="menu">Main menu</button><button class="btn sec" data-sclose2>Keep playing</button></div></div></div>`,
    mount: s => { $$('[data-e]', s).forEach(b => b.onclick = () => closeScene(A, () => o.pick?.(b.dataset.e))); $('[data-sclose2]', s).onclick = () => closeScene(A); } });
}
// What the player actually did, read from the game record (no new state)
function legacyRecord(S, x) {
  const out = [], done = S.projects.filter(p => p.stage === 'done' || p.stage === 'complete');
  out.push(done.length ? `Finished ${fmt(done.length)} project${done.length > 1 ? 's' : ''} and ${fmt(x.dwellings)} dwellings${x.workerBeds ? `, including ${fmt(x.workerBeds)} worker beds` : ''}.` : 'Finished no projects.');
  const hill = S.projects.filter(p => p.siteId === 'hilltop-panorama');
  if (hill.length) out.push(`Built at Hill Top Panorama: ${hill.map(p => `${p.units.length} ${esc(TYPES[p.plan.type].plural)}`).join(', ')}.`);
  if (S.campaign.route === 'retrofit') out.push(`In the Act IV crisis the board chose <i>A Safer Mountain</i>${S.mutual ? ', and later founded the Mutual anyway' : ''}.`);
  else if (S.campaign.route === 'mutual') out.push('In the Act IV crisis the board chose to found High Country Mutual.');
  if (S.mutual) out.push(S.mutual.dead ? 'High Country Mutual did not survive.' : `High Country Mutual insures ${fmt(x.policies)} homes${x.solv != null ? ` at ${pct(x.solv, 0)} solvency` : ''}.`);
  if (x.retrofits) out.push(`${fmt(x.retrofits)} homes retrofitted; ${pct(x.safer, 0)} of the region's homes made safer.`);
  if (S.policy?.contrib) out.push(`Gave ${money(S.policy.contrib)} to the regional resilience fund.`);
  out.push(S.log.length ? `Came through ${fmt(S.log.length)} catastrophe${S.log.length > 1 ? 's' : ''}; ${pct(x.unInsShare || 0, 0)} of the damage across the region was uninsured.` : 'No catastrophe struck the region.');
  if (x.debt > 0) out.push(`Debt ${money(x.debt)}, ${pct(x.gearing, 0)} of assets.`); else out.push('No debt.');
  return out;
}
export function collapse(A, o = {}) {
  const S = A.S, x = metrics(S);
  scene(A, { art: 'boardroom', shade: 'dark', kicker: dateStr(S.day), title: 'The company has failed', close: false,
    body: `<div class="sgrid one"><div class="sglass">${say('leila', 'alarmed', `We have been overdrawn for six months and we owe more than we own: ${money(x.debt)} of debt against ${money(x.nw + x.debt)} of assets. The bank has appointed administrators.`, 56)}
    ${say('jon', 'thoughtful', 'It happens to better companies than ours. Usually after a fire nobody insured for, or a project the bank should never have funded.', 44)}
    <h3>What went wrong</h3><ul class="mslist">${[x.unInsShare > 0.3 ? 'A large share of catastrophe damage was uninsured.' : null, x.gearing > 0.6 ? `Debt reached ${pct(x.gearing, 0)} of assets.` : null, S.projects.some(p => projectProfit(S, p).profit < 0) ? 'At least one project lost money.' : null].filter(Boolean).map(t => `<li>${t}</li>`).join('') || '<li>The cash simply ran out.</li>'}</ul>
    <div class="row"><button class="btn go" data-f="load">Load a saved game</button><button class="btn sec" data-f="new">Start again</button><button class="btn sec" data-f="menu">Main menu</button></div></div></div>`,
    mount: s => $$('[data-f]', s).forEach(b => b.onclick = () => closeScene(A, () => o.pick?.(b.dataset.f))) });
}

// ------------------------------------------------------ objective tracker
export function trackerHTML(S, ch, st, min) {
  if (S.mode !== 'campaign') { const sel = S.campaign.path ? pathStatus(S).paths[S.campaign.path] : null;
    return sel ? `<div class="act">Sandbox · ${yearOf(S.day)}</div><div class="actt">${esc(sel.name)}</div>${msRows(sel.c)}<div class="path"><span>${Math.round(sel.p * 100)}% of the way</span><button class="lnk" data-o="amb">Change</button></div>` : `<div class="act">Sandbox · ${yearOf(S.day)}</div><div class="actt">No ambition chosen</div><div class="path"><span>Pick one to get targets.</span><button class="lnk" data-o="amb">Choose</button></div>`; }
  const as = actStatus(S), a = as.act, wrap = S.campaign.wrap;
  let h = `<div class="act">${a.n < 6 ? `Act ${ROMAN[a.n]}` : a.kicker} · ${yearOf(S.day)}</div><div class="actt">${esc(a.title)}</div>`;
  if (wrap) h += `<div class="now"><div><b>Finish the act</b><small>The chapters are done. Meet the remaining milestones below to move on.</small></div></div>`;
  else if (st) h += `<div class="now"><div><small>Chapter ${ch.n > 15 ? ROMAN[a.n] + '·b' : ch.n} · ${esc(ch.title)}</small><b>${esc(st.obj)}</b></div></div>`;
  if (!min) { h += `<div class="mshead">Act milestones</div>${msRows(as.ms)}`;
    const sel = S.campaign.path ? pathStatus(S).paths[S.campaign.path] : null;
    h += `<div class="path">${sel ? `<span>Ambition: <b>${esc(sel.name)}</b> ${Math.round(sel.p * 100)}%</span><button class="lnk" data-o="amb">Details</button>` : `<span>No ambition chosen</span><button class="lnk" data-o="amb">Choose</button>`}</div>`; }
  return h;
}
const msRows = list => `<div class="ms">${list.map(m => `<span class="${m.ok ? 'ok' : ''}">${m.ok ? '✓ ' : ''}${esc(m.label)}</span><b>${m.fmt(m.v)}${m.t != null && !m.ok && /\d/.test(m.fmt(m.t)) ? ` / ${m.fmt(m.t)}` : ''}</b><div class="mbar"><i class="${m.ok ? 'ok' : ''}" style="width:${Math.round(clamp(m.p, 0, 1) * 100)}%"></i></div>`).join('')}</div>`;

// Explaining the game: the goal and score, report cards, a guided tour of the screen,
// hover tooltips for every metric, and automatic links on jargon wherever it appears.
import { esc, monthStr, yearOf, money, pct } from '../core/util.js';
import { score, PARTS, weakest } from '../sim/score.js';
import { GLOSSARY, TERMS } from '../guide/glossary.js';
import { $, $$, say, bar, lineChart } from './kit.js';

export const GOAL_TEXT = "Here's the deal. Harry wants to make money building in Jindabyne, and that's fine. But this town sits between bushfire country, a lake and the mountains. Build carelessly, or let insurance get too dear, and one bad fire wipes people out. So we're doing two things at once: <b>grow the business</b> and <b>leave the town safer, insured and housed</b>. The Jindabyne Score adds both up.";
const GRADE_COL = { A: '#2f7d4f', B: '#5b8f3a', C: '#b88a1e', D: '#c0622b', E: '#a3302a' };
export const gradeChip = sc => `<i class="grd" style="background:${GRADE_COL[sc.grade[1]]}">${sc.grade[1]}</i>`;

function partsHTML(sc, comments) {
  return PARTS.map(p => { const v = Math.round(sc.parts[p.k]); return `<div class="spart"><div class="spt"><b>${p.name}</b><span>${v} / 100 · counts for ${Math.round(p.w * 100)}%</span></div>${bar(v / 100, v >= 65 ? '#3f7d57' : v >= 40 ? '#c4922a' : '#b6452c')}${comments ? comments[p.k] : `<p class="sub">${p.what}</p>`}</div>`; }).join('');
}
function scoreHead(S, sc, label) {
  return `<div class="scorebig"><div class="sgrade" style="background:${GRADE_COL[sc.grade[1]]}">${sc.grade[1]}</div><div><div class="sv"><b>${sc.total}</b> / 100 · ${sc.grade[2]}</div><div class="sub">${label || 'Jindabyne Score, ' + monthStr(S.day)}</div></div></div>`;
}
export function goalModal(A) {
  const S = A.S, sc = score(S), wk = weakest(sc), camp = S.mode === 'campaign';
  A.modal("What's the point of the game?", `${say('rhys', 'enthusiastic', GOAL_TEXT, 64)}
${scoreHead(S, sc)}${partsHTML(sc)}
${say('rhys', 'thoughtful', `The part that would lift the score most right now: <b>${esc(wk.name.toLowerCase())}</b>. ${wk.tip}`, 48)}
<h3>How you win</h3><ul class="plain"><li>${camp ? "<b>In the story</b>, finish each chapter's short checklist (bottom left) to move on. Each chapter teaches one part of the game." : '<b>In the sandbox</b> there are no chapters. Aim for the best score you can.'}</li>
<li><b>In 2050</b> you get a final report card with a grade from A to E. You can check your report card so far at any time.</li>
<li><b>You lose</b> only if Harry's company runs out of cash and can't raise more. If the Mutual runs out of capital it is wound up, and the score drops.</li>
<li><b>Net worth, not cash, is the business measure.</b> Spending cash on land or buildings is fine if they are worth it.</li></ul>
<div class="row"><button class="btn" id="gCard">See my report card so far</button><button class="btn sec" id="gTour">Show me around the screen</button><button class="btn sec" id="gGloss">Explain the jargon</button></div>`, m => {
    $('#gCard', m).onclick = () => reportCard(A); $('#gTour', m).onclick = () => { A.closeModal(); tour(A); }; $('#gGloss', m).onclick = () => glossaryModal(A); });
}
const COMMENT = {
  wealth: ['leila', v => v >= 75 ? "The business has grown handsomely. The bank returns our calls now." : v >= 50 ? "We're ahead of where we started. Steady, not spectacular." : v >= 30 ? "We're worth less than when we started. Margins and debt need attention." : "The company is in serious trouble. We need cash and fewer risky projects."],
  protect: ['alex', v => v >= 75 ? "Nearly every home in the region has cover. That's rare in fire country." : v >= 50 ? "Most homes are insured, but a fair few people would be on their own after a disaster." : "Too many homes have no insurance. One big fire and those families have nothing to rebuild with."],
  housing: ['roxanne', v => v >= 70 ? "People who work here can find somewhere to live. The cafés are staffed." : v >= 45 ? "Housing is tight. Seasonal workers are sharing rooms and rents are climbing." : "Workers can't afford to live here. Businesses can't hire, and the town feels it."],
  resilience: ['liam', v => v >= 70 ? "The region is well prepared: safer homes, cover in place, and money to pay claims." : v >= 45 ? "Some preparation done, but plenty of homes would still burn and some losses would land on owners." : "We're not ready. Retrofits, fire breaks and a well-funded Mutual would all help."],
};
export function reportCard(A, final) {
  const S = A.S, sc = score(S), yr = yearOf(S.day);
  const comments = Object.fromEntries(PARTS.map(p => { const [who, f] = COMMENT[p.k]; return [p.k, say(who, sc.parts[p.k] >= 50 ? 'neutral' : 'concerned', f(sc.parts[p.k]), 40)]; }));
  const h = S.history.filter(x => x.sc != null), pts = h.map(x => [x.d, x.sc]);
  const verdict = { A: "Harry's rich, the town's safe, and somebody's naming a park bench after us.", B: "A good effort. The town's better off, and so is Harry.", C: "We got by. Some wins, some scars.", D: "It's been rough. Plenty to learn from.", E: "Well. That happened. Let's never speak of it." }[sc.grade[1]];
  A.modal(final ? 'Jindabyne 2050: final report card' : `Report card, ${monthStr(S.day)}`, `${scoreHead(S, sc, final ? `Final Jindabyne Score after ${yr - 2027} years` : `Jindabyne Score so far, ${yr}`)}
${say('rhys', sc.total >= 50 ? 'enthusiastic' : 'concerned', final ? verdict + " You can keep playing if you like." : `If it ended today: grade ${sc.grade[1]}, ${sc.grade[2].toLowerCase()}. ${verdict}`, 56)}
${partsHTML(sc, comments)}
<h3>Score over time</h3>${pts.length > 1 ? lineChart([{ label: 'Score', col: '#3f6fa0', pts }], { fx: v => yearOf(v) + '', fy: v => Math.round(v) + '', y0: 0 }) : '<p class="sub">The chart fills in as months pass.</p>'}
<h3>The numbers behind it</h3><table class="t"><tr><td>Net worth now / at start</td><td class="n">${money(sc.detail.nw)} / ${money(sc.detail.nw0)}</td></tr><tr><td>Homes with no insurance</td><td class="n">${pct(sc.detail.gap, 0)}</td></tr><tr><td>Housing stress (0 to 1.5)</td><td class="n">${sc.detail.stress.toFixed(2)}</td></tr><tr><td>Homes made safer</td><td class="n">${sc.detail.safer} of ${sc.detail.homes}</td></tr><tr><td>Uninsured disaster damage so far</td><td class="n">${money(sc.detail.unins)}</td></tr><tr><td>Mutual solvency</td><td class="n">${sc.detail.solv != null ? pct(sc.detail.solv, 0) : 'No Mutual yet'}</td></tr></table>
<p class="sub">The weights and thresholds in the score are game design choices, not an official measure. Click "Jindabyne Score" in any explanation for the formula.</p>`);
}
// --- glossary browser
const GROUP = { leila: 'Money and building', harry: 'Money and building', liam: 'Land and hazards', ollie: 'Land and hazards', chris: 'Land and hazards', alex: 'Insurance and claims', tim: 'Insurance and claims', kristine: 'The Mutual and reinsurance', roxanne: 'The town', rhys: 'The game', jon: 'The town', ralph: 'Insurance and claims' };
export function glossaryModal(A) {
  const groups = {}; for (const [k, g] of Object.entries(GLOSSARY)) (groups[GROUP[g.who] || 'Other'] ||= []).push([k, g]);
  const order = ['The game', 'Money and building', 'Land and hazards', 'Insurance and claims', 'The Mutual and reinsurance', 'The town', 'Other'];
  A.modal('Jargon buster', `<p class="sub">Every term in the game, in plain English. Hover a term to see a one-line meaning; click for Rhys's version, the expert's version and the live numbers. Terms with a dotted underline anywhere in the game work the same way.</p>
<input id="gsearch" class="gsearch" type="search" placeholder="Search, e.g. excess or reinsurance" aria-label="Search the glossary">
${order.filter(o => groups[o]).map(o => `<h3>${o}</h3><div class="glist">${groups[o].sort((a, b) => a[1].title.localeCompare(b[1].title)).map(([k, g]) => `<button class="gitem" data-gl="${k}"><b>${esc(g.title)}</b><span>${g.rhys}</span></button>`).join('')}</div>`).join('')}`, m => {
    $$('[data-gl]', m).forEach(b => b.onclick = () => A.explain(b.dataset.gl));
    $('#gsearch', m).oninput = e => { const q = e.target.value.toLowerCase(); $$('.gitem', m).forEach(b => b.hidden = q && !b.textContent.toLowerCase().includes(q)); $$('.glist', m).forEach(l => { l.previousElementSibling.hidden = l.querySelectorAll('.gitem:not([hidden])').length === 0; }); };
    setTimeout(() => $('#gsearch', m)?.focus(), 50); });
}
// --- tour of the screen
const TOOL_TIPS = { tSites: 'Sites: every development site and what it is like.', tMaps: 'Maps: colour the land by steepness, flood, fire risk, land value and more.', tHeli: 'Helicopter: fly over the region with Chris.',
  tFin: 'Finance: cash, loans, income and costs, account by account.', tIns: 'Insurance: insure what you own and compare quotes.', tClaims: "Claims: Tim's assessments after a disaster.", tMutual: 'Mutual: run High Country Mutual, its prices, reinsurance and risk model.',
  tRegion: "Region: the town's economy, housing and council programmes.", tRep: 'Reports: your score, report card, achievements and history.', tMenu: 'Menu: save, load, settings and help.' };
export function tour(A) {
  const vis = id => { const e = $(id); return e && !e.hidden && e.offsetParent !== null; };
  const tools = Object.entries(TOOL_TIPS).filter(([id]) => vis('#' + id)).map(([, t]) => `<li>${t}</li>`).join('');
  const steps = [
    ['#view', 'The map', "This is the real land around Lake Jindabyne, built from satellite elevation data. Drag to move around, Shift-drag to turn, scroll or pinch to zoom (W A S D move, J L turn, I K tilt, Space clicks), and click a glowing ring to look at a site."],
    ['#top .time', 'The clock', "The date and season. Time is paused until you press play. The arrows run it faster, and Next month jumps ahead a month. Enter pauses."],
    ['#hudScore', 'The Jindabyne Score', "How you're doing overall, out of 100, with a grade. It mixes Harry's business with how safe, insured and housed the town is. Click it for the breakdown."],
    ['#top .stats', 'The numbers', "Cash in the bank, net worth (what you own minus what you owe), debt, and more as the story goes on. Hover any of them for a plain explanation."],
    ['#gsel', 'How much help', "Choose how much I help: hold your hand, a nudge now and then, or leave you to it. Change it whenever you like."],
    ['#tools', 'Your toolbar', `<ul class="plain">${tools}</ul>More buttons appear as the story unlocks them.`],
    ['#rhys', 'Me, Rhys', "Your current task and my suggestion are here. The buttons underneath ask me things: what to do next, what something means, or to just do it for you. Click my face to tuck me away."],
    [null, "That's it", "Dotted-underlined words are jargon: hover for a quick meaning, click for more. And if you ever wonder what the point is, click the score."],
  ].filter(s => !s[0] || vis(s[0]));
  let i = 0; let box = $('#tourBox'); if (!box) { box = document.createElement('div'); box.id = 'tourBox'; document.body.append(box); }
  const show = () => {
    if (i >= steps.length) { box.innerHTML = ''; box.className = ''; return; }
    const [sel, title, txt] = steps[i], e = sel && $(sel), r = e ? e.getBoundingClientRect() : null;
    const hl = r ? `<div class="thl" style="left:${r.left - 6}px;top:${r.top - 6}px;width:${r.width + 12}px;height:${r.height + 12}px"></div>` : '<div class="thl full"></div>';
    const cw = 360, ch = 220; let x = r ? (r.right + 16 + cw < innerWidth ? r.right + 16 : r.left - cw - 16) : innerWidth / 2 - cw / 2, y = r ? Math.min(innerHeight - ch - 12, Math.max(12, r.top)) : innerHeight / 2 - ch / 2;
    if (r && (x < 0 || r.width > innerWidth * .6)) { x = Math.max(12, Math.min(innerWidth - cw - 12, r.left + r.width / 2 - cw / 2)); y = r.top > innerHeight / 2 ? r.top - ch - 16 : r.bottom + 16; }
    box.className = 'on'; box.innerHTML = `${hl}<div class="tcard" style="left:${x}px;top:${y}px;width:${cw}px">${say('rhys', 'neutral', `<b>${title}</b><br>${txt}`, 48)}<div class="row"><span class="sub">${i + 1} of ${steps.length}</span><span style="flex:1"></span>${i ? '<button class="btn sec sm" id="tBack">Back</button>' : ''}<button class="btn sec sm" id="tEnd">Close</button><button class="btn sm" id="tNext">${i < steps.length - 1 ? 'Next' : 'Done'}</button></div></div>`;
    $('#tNext').onclick = () => { i++; show(); }; $('#tEnd').onclick = () => { i = steps.length; show(); }; const b = $('#tBack'); if (b) b.onclick = () => { i--; show(); }; $('#tNext').focus();
  };
  show();
}
// --- hover tooltips and automatic jargon links
const plain = h => h.replace(/<[^>]+>/g, '');
export function installHelp(A) {
  const tip = document.createElement('div'); tip.id = 'gtip'; tip.setAttribute('role', 'tooltip'); document.body.append(tip);
  let cur = null;
  document.addEventListener('mouseover', e => { const g = e.target.closest?.('[data-g]'); if (g === cur) return; cur = g; if (!g || !GLOSSARY[g.dataset.g] || A.ui?.noTips) { tip.className = ''; return; }
    const G = GLOSSARY[g.dataset.g]; tip.innerHTML = `<b>${esc(G.title)}</b><span>${plain(G.rhys)}</span><small>Click for more</small>`; tip.className = 'on';
    const r = g.getBoundingClientRect(), w = 280; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    const below = r.bottom + 10, th = tip.offsetHeight || 90; tip.style.top = (below + th > innerHeight - 8 ? r.top - th - 10 : below) + 'px'; });
  document.addEventListener('scroll', () => { tip.className = ''; cur = null; }, true);
  document.addEventListener('mousedown', () => { tip.className = ''; cur = null; });
  // jargon links
  const terms = [...TERMS].sort((a, b) => b[0].length - a[0].length), map = new Map(terms);
  const re = new RegExp(`(?<![\\w-])(${terms.map(t => t[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\w-])`, 'g');
  const SKIP = 'button,a,select,option,input,textarea,label,[data-g],.jg,svg,script,style,h2,.ph,.bar,.chips,.rbtns,.nm,.who';
  const gloss = root => { if (!root) return; const seen = new Set($$('.jg', root).map(x => x.dataset.g)); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const list = []; let n;
    while ((n = w.nextNode())) { if (!n.nodeValue.trim() || n.parentElement?.closest(SKIP)) continue; re.lastIndex = 0; if (re.test(n.nodeValue)) list.push(n); }
    for (const t of list) { const s = t.nodeValue; re.lastIndex = 0; let m, last = 0, frag = null;
      while ((m = re.exec(s))) { const k = map.get(m[1]); if (!k || seen.has(k) || !GLOSSARY[k]) continue; seen.add(k); frag ||= document.createDocumentFragment(); frag.append(s.slice(last, m.index)); const sp = document.createElement('span'); sp.className = 'jg'; sp.dataset.g = k; sp.textContent = m[1]; frag.append(sp); last = m.index + m[1].length; }
      if (frag) { frag.append(s.slice(last)); t.replaceWith(frag); } } };
  const roots = ['#panel', '#modal', '#rhys', '#dlg', '#toasts'];
  const obs = new MutationObserver(() => { if (A.SET?.jargon === 0) return; obs.disconnect(); for (const r of roots) gloss($(r)); obs.takeRecords(); watch(); });
  const watch = () => roots.forEach(r => { const e = $(r); if (e) obs.observe(e, { childList: true, subtree: true, characterData: true }); });
  watch(); A.gloss = gloss;
}

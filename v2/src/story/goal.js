// The one-line answer to "what am I meant to be doing?", worked out from the real state: the current step of the
// current chapter, the act's milestones, and how far through the five acts the company is. Read-only on the state.
// Used by the goal banner at the top of the screen (ui/polish.js); the objective tracker keeps the detail.
import { ACTS, actOf, actStatus, pathStatus } from '../sim/paths.js';
import { chapter } from './campaign.js';
import { score } from '../sim/score.js';
import { yearOf } from '../core/util.js';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
const c01 = v => Math.max(0, Math.min(1, v || 0));
const BIG = 'The big picture: finish all five acts and reach 2050 with the company solvent.';

// how the company's money looks: decides the colour of the bar
function solvency(S) {
  if (S.campaign?.failed) return 'lost';
  const cash = S.acc?.dev?.cash ?? 0, neg = S.campaign?.neg || 0;
  if (cash < 0 && (neg >= 3 || (S.stats?.netWorth || 0) < 0)) return 'bad';
  if (cash < 0 || (S.loans || []).some(l => l.status === 'breach')) return 'warn';
  return 'ok';
}
const todo = ms => ms.filter(m => !m.ok).map(m => m.label);

/** -> { kicker, title, why, value 0..1, label, status, icon } */
export function goalOf(S) {
  const status = solvency(S), money = status === 'bad' ? ' The company is overdrawn: sell, cut prices or raise money before the bank calls it in.' : status === 'warn' ? ' Watch the cash: the company is overdrawn or a loan is in breach.' : '';
  if (S.mode !== 'campaign') {
    const linked = !!S.link, sel = S.campaign?.path ? pathStatus(S).paths[S.campaign.path] : null;
    if (sel) { const left = todo(sel.c);
      return { icon: '★', kicker: `Your goal · ${linked ? 'Jindabyne in the national economy' : 'Sandbox'} · ${yearOf(S.day)}`, title: left[0] ? `${sel.name}: ${left[0]}` : `${sel.name}: every target met`,
        why: `${left.length ? 'Still to do: ' + left.join('; ') + '.' : 'Hold it there.'} Keep the company solvent while you do it.${money}`, value: c01(sel.p), label: `${Math.round(c01(sel.p) * 100)}% of the ambition`, status: sel.p >= 1 && status === 'ok' ? 'won' : status };
    }
    const sc = score(S);
    return { icon: '★', kicker: `Your goal · ${linked ? 'Jindabyne in the national economy' : 'Sandbox'} · ${yearOf(S.day)}`, title: 'Build, insure and keep the company solvent',
      why: `${linked ? "Harry's company is one business on the map of Australia: its building, jobs and losses go back to the national economy every month. " : ''}Buy land, plan a project, insure it and sell or let it. The Jindabyne Score rates the company and the town together. Choose an ambition at headquarters for sharper targets.${money}`,
      value: c01(sc.total / 100), label: `Jindabyne Score ${sc.total} of 100`, status };
  }
  const as = actStatus(S), act = as.act, ch = chapter(S), st = S.campaign.wrap ? null : ch.steps[S.campaign.step], left = todo(as.ms);
  if (act.n >= 6) { const p = c01(S.day / (23 * 360)), done = S.rc2050 || yearOf(S.day) >= 2050;
    return { icon: '★', kicker: `Your goal · Your legacy · ${yearOf(S.day)}`, title: done ? 'The five acts are done and it is 2050' : 'Carry the company and the town to 2050',
      why: `All five acts are finished. The board judges the whole record in 2050: the company, the insurer and the town. Stay solvent.${money}`, value: done ? 1 : p, label: done ? 'Legacy complete' : `Five acts done · ${2050 - yearOf(S.day)} years to 2050`, status: status === 'ok' ? 'won' : status };
  }
  const chIdx = Math.max(0, act.ch.indexOf(ch.n)), steps = ch.steps.length || 1;
  const chP = S.campaign.wrap ? 1 : c01((chIdx + Math.min(S.campaign.step, steps) / steps) / act.ch.length);
  const actP = c01(0.5 * chP + 0.5 * c01(as.p)), value = c01((act.n - 1 + actP) / 5);
  const title = st ? st.obj : left[0] ? `Finish Act ${ROMAN[act.n]}: ${left[0]}` : `Act ${ROMAN[act.n]} is complete`;
  return { icon: ROMAN[act.n], kicker: `Your goal · Act ${ROMAN[act.n]} of V, ${act.title} · Chapter ${ch.n > 15 ? ROMAN[act.n] + '·b' : ch.n}`, title,
    why: `${left.length ? `To finish this act: ${left.join('; ')}.` : 'This act\'s milestones are met.'} ${BIG}${money}`,
    value, label: `Act ${ROMAN[act.n]} of V · ${Math.round(value * 100)}% of the story`, status };
}
export const ACT_COUNT = ACTS.filter(a => a.n <= 5).length;

// The board of directors: yearly resolutions with real, money-conserving effects, and the
// advisers' data-driven opinions. Every stance is computed from the live state, so the
// characters disagree for reasons the player can check.
import { transfer, capOf, note } from './game.js';
import { metrics } from './paths.js';
import { money, pct, yearOf } from '../core/util.js';

const unsold = S => S.props.filter(p => p.owner === 'player' && p.tenure === 'sell' && p.status === 'complete').length;
export const BOARD = ['jon', 'leila', 'harry', 'roxanne', 'kristine'];
// Resolutions. cost(S) is cash leaving the company; ok(S) says whether it can be passed.
export const RESOLUTIONS = {
  hold: { name: 'Hold cash', d: 'Do nothing new this year. Keep the money in the bank as a buffer.', cost: () => 0, ok: () => true,
    apply: () => 'The board resolved to hold cash.' },
  marketing: { name: 'Marketing campaign', d: 'Spend $400k on a regional sales campaign. Buyer demand for our homes rises 15% for twelve months.', cost: () => 4e5, ok: S => S.acc.dev.cash > 9e5,
    apply: S => { transfer(S, 'dev', 'external', 4e5, 'marketing', 'Board resolution: marketing campaign'); S.policy.boost = Math.max(S.policy.boost || 0, 0.15); S.policy.boostUntil = S.day + 360; return 'A $400k marketing campaign is under way. Sales demand +15% for a year.'; } },
  dividend: { name: 'Pay a dividend', d: "Return 4% of net assets to Harry's investors. Investor confidence lowers our construction loan rate by 0.3% for twelve months.", cost: S => Math.round(Math.max(0, metrics(S).nw) * 0.04), ok: S => S.acc.dev.cash > Math.max(0, metrics(S).nw) * 0.04 + 1e6,
    apply: S => { const c = Math.round(Math.max(0, metrics(S).nw) * 0.04); transfer(S, 'dev', 'external', c, 'dividend', 'Board resolution: dividend to investors'); S.policy.rateTmp = -0.003; S.policy.rateUntil = S.day + 360; S.policy.dividends = (S.policy.dividends || 0) + c; return `Paid a ${money(c)} dividend. The bank has trimmed our loan rate by 0.3% for a year.`; } },
  community: { name: 'Regional resilience fund', d: 'Give $1m to the council-run regional fund. It pays for bushfire retrofits, insurance subsidies and Key Worker grants.', cost: () => 1e6, ok: S => S.acc.dev.cash > 1.5e6,
    apply: S => contribute(S, 1e6) },
  capital: { name: 'Recapitalise the Mutual', d: 'Move $3m from the company into High Country Mutual as extra capital. It raises solvency; the money belongs to the Mutual after that.', cost: () => 3e6, ok: S => !!S.mutual && !S.mutual.dead && S.acc.dev.cash > 3.5e6,
    apply: S => { transfer(S, 'dev', 'mutual', 3e6, 'capital', 'Board resolution: capital for the Mutual'); return 'Moved $3m of capital into the Mutual.'; } },
};
export function contribute(S, amt) { transfer(S, 'dev', 'council', amt, 'donation', 'Contribution to the regional resilience fund'); S.policy.contrib = (S.policy.contrib || 0) + amt; return `Gave ${money(amt)} to the regional resilience fund. The council can now fund more retrofits and subsidies.`; }
// Each adviser's view on each resolution: [stance, reason]. stance: for | against | caution
export function views(S) {
  const x = metrics(S), buffer = x.debt * 0.1 + 1e6, thin = x.cash < buffer, m = S.mutual && !S.mutual.dead ? S.mutual : null, solv = m?.solv ?? null;
  const V = {};
  V.jon = { hold: thin ? ['for', `Cash of ${money(x.cash)} is thin against ${money(x.debt)} of debt.`] : ['caution', 'Cash in the bank earns very little.'],
    marketing: unsold(S) ? ['for', `${unsold(S)} finished homes are still unsold.`] : ['caution', 'There is nothing much to sell at the moment.'],
    dividend: x.gearing < 0.35 && !thin ? ['for', `Debt is only ${pct(x.gearing, 0)} of assets. Investors have been patient.`] : ['against', `Not with debt at ${pct(x.gearing, 0)} of assets.`],
    community: x.gap > 0.15 ? ['for', `${pct(x.gap, 0)} of homes are uninsured. That is a risk to our buyers too.`] : ['caution', 'Generous, and not obviously our job.'],
    capital: solv != null && solv < 1.3 ? ['for', `Solvency at ${pct(solv, 0)} is too close to the line.`] : ['caution', 'The Mutual should stand on its own.'] };
  V.leila = { hold: thin ? ['for', `I want at least ${money(buffer)} on hand. We have ${money(x.cash)}.`] : ['caution', 'We could afford to do something.'],
    marketing: thin ? ['against', 'We cannot spend on marketing with this little cash.'] : unsold(S) ? ['for', 'Unsold stock is costing us interest every month.'] : ['against', 'Marketing what?'],
    dividend: thin || x.gearing > 0.4 ? ['against', 'Paying out money we may need is how developers fail.'] : ['caution', 'Affordable, but it leaves less for the next project.'],
    community: thin ? ['against', 'Not this year.'] : ['caution', 'It is a gift. It will not come back to us as cash.'],
    capital: !m ? ['against', 'There is no Mutual.'] : thin ? ['against', 'The company needs the money more.'] : ['caution', 'Capital we put in cannot be taken out again easily.'] };
  V.harry = { hold: ['against', 'Money in the bank builds nothing.'], marketing: ['for', 'Get the name out there. People buy from people they have heard of.'],
    dividend: ['caution', 'Investors like dividends. I like cranes.'], community: ['caution', "Good for the town. Do it once we're bigger."], capital: ['against', 'That is $3m I could build with.'] };
  V.roxanne = { hold: ['caution', 'The town has needs right now.'], marketing: x.stress > 0.6 ? ['against', 'Selling holiday homes while workers sleep in their cars.'] : ['caution', 'Fine, if what we sell is homes for locals.'],
    dividend: ['against', 'Investors are already doing well.'], community: x.gap > 0.12 || x.stress > 0.5 ? ['for', `${[x.stress > 0.5 ? `Housing stress is ${x.stress.toFixed(2)}` : null, x.gap > 0.12 ? `${pct(x.gap, 0)} of homes are uninsured` : null].filter(Boolean).join(' and ')}. The fund helps with that.`] : ['for', 'Retrofits pay off for decades.'],
    capital: ['for', 'A strong local insurer keeps people covered.'] };
  if (m) V.kristine = { hold: ['caution', 'Neutral.'], marketing: ['caution', 'Not my area.'], dividend: solv != null && solv < 1.4 ? ['against', 'Not while the Mutual is short of capital.'] : ['caution', 'As long as the Mutual is not asked to pay one.'],
    community: ['for', 'Retrofitted homes are cheaper to insure. That helps the Mutual directly.'], capital: solv != null && solv < 1.5 ? ['for', `Solvency is ${pct(solv, 0)}. I would like it above 150%.`] : ['caution', 'We are adequately capitalised for now.'] };
  return V;
}
// A resolution about the Mutual is not on the agenda until there is a Mutual.
export function agenda(S) { return Object.entries(RESOLUTIONS).filter(([k]) => k !== 'capital' || (S.mutual && !S.mutual.dead)).map(([k, r]) => ({ k, ...r, cost: r.cost(S), ok: r.ok(S) })); }
// one resolution per year at the annual meeting
export const boardDue = S => (S.policy.boardYear || 0) < yearOf(S.day);
export function resolve(S, k) { const r = RESOLUTIONS[k]; if (!r || !r.ok(S)) return null; S.policy.boardYear = yearOf(S.day); const t = r.apply(S); (S.policy.minutes = S.policy.minutes || []).unshift({ d: S.day, k, t }); if (S.policy.minutes.length > 30) S.policy.minutes.length = 30; return t; }

// Opinions on a development plan in the planner. Each is computed from the plan's numbers.
export function planViews(S, site, a, plan, est, hz) {
  const out = [], m = est.margin, sell = plan.tenure === 'sell', local = ['house', 'townhouse', 'apartments', 'worker'].includes(plan.type), stress = S.econ.housingStress;
  out.push(['harry', m > 0.18 || (a.view > 0.5 && sell) ? 'for' : m > 0.08 ? 'caution' : 'against', m > 0.18 ? `${pct(m, 0)} margin. Let's go.` : a.view > 0.5 ? `The views sell themselves, even at ${pct(m, 0)}.` : `${pct(m, 0)} is a lot of work for not much.`]);
  out.push(['leila', m >= 0.15 && est.equity < S.acc.dev.cash * 0.7 ? 'for' : m < 0.08 || est.equity > S.acc.dev.cash ? 'against' : 'caution',
    est.equity > S.acc.dev.cash ? `We'd need ${money(est.equity)} of our own money and have ${money(S.acc.dev.cash)}.` : m < 0.12 ? `A ${pct(m, 0)} margin won't survive a cost blow-out.` : `Margin ${pct(m, 0)}, our equity ${money(est.equity)}. Workable.`]);
  if (hz) out.push(['liam', hz > 0.004 ? 'against' : hz > 0.002 ? 'caution' : 'for', hz > 0.004 ? `This site's modelled catastrophe cost is ${pct(hz, 2)} of value a year. Mitigate or think again.` : hz > 0.002 ? 'Moderate hazard. Defensible space and drainage would pay for themselves.' : 'Low hazard by the model. My favourite kind of site.']);
  out.push(['roxanne', plan.type === 'worker' ? 'for' : local && !sell && stress > 0.4 ? 'for' : plan.type === 'chalet' || plan.tenure === 'str' ? (stress > 0.5 ? 'against' : 'caution') : 'caution',
    plan.type === 'worker' ? 'Beds for the people who run this town. Yes.' : plan.type === 'chalet' || plan.tenure === 'str' ? `Holiday lets don't house anyone${stress > 0.5 ? `, and housing stress is already ${stress.toFixed(2)}` : ''}.` : sell ? 'Fine, if locals can afford them.' : 'Long-term rentals help the town.']);
  return out;
}

// The Jindabyne Score: one number (0 to 100) for how well you are doing, commercially and for
// the town. Four parts, each scored 0 to 100. Weights and thresholds are game design choices.
import { clamp } from '../core/util.js';
export const PARTS = [
  { k: 'wealth', name: 'Your business', w: 0.35, what: 'How much your development company is worth now compared with when you started. Break even scores 50; four times your starting worth scores 100; losing everything scores 0.' },
  { k: 'protect', name: 'Protected homes', w: 0.25, what: 'The share of homes in the region that have insurance. Every home insured scores 100; if 35% or more have no insurance it scores 0.' },
  { k: 'housing', name: 'Somewhere to live', w: 0.2, what: 'Whether locals and seasonal workers can find a home they can afford. It falls when demand outstrips housing, and when workers have no beds.' },
  { k: 'resilience', name: 'Ready for disaster', w: 0.2, what: 'How well the region copes with fires, floods and storms: homes made safer (retrofits and fire breaks), how little of past damage was left uninsured, and, once it exists, how financially safe the Mutual is.' },
];
export const GRADES = [[80, 'A', 'Outstanding'], [65, 'B', 'Strong'], [50, 'C', 'Getting by'], [35, 'D', 'Struggling'], [0, 'E', 'In trouble']];
export const gradeOf = v => GRADES.find(g => v >= g[0]);
export function score(S) {
  const st = S.stats || {}, nw = st.netWorth || 0;
  if (S.nw0 == null && nw > 0) S.nw0 = nw;
  const nw0 = S.nw0 || Math.max(1, nw);
  const wealth = nw <= 0 ? 0 : clamp(50 + 50 * Math.log(nw / nw0) / Math.log(4), 0, 100);
  const protect = clamp(100 * (1 - (st.protectionGap || 0) / 0.35), 0, 100);
  const housing = clamp(100 * (1 - ((S.econ?.housingStress ?? 0.3) - 0.1) / 0.9), 0, 100);
  let homes = 0, safer = 0, tiv = 0;
  for (const p of S.props || []) { if (p.status === 'construction' || p.status === 'sold' && p.owner === 'player') continue; homes++; tiv += p.V || 0; if (p.mit && Object.values(p.mit).some(Boolean)) safer++; }
  const saferS = clamp((homes ? safer / homes : 0) / 0.25 * 100, 0, 100);
  const unins = (S.log || []).reduce((s, e) => s + (e.unins || 0), 0), lossS = clamp(100 * (1 - (tiv ? unins / tiv : 0) / 0.03), 0, 100);
  const bits = [saferS, lossS]; if (S.mutual && !S.mutual.dead && S.mutual.solv != null) bits.push(clamp((S.mutual.solv - 0.8) / 0.7 * 100, 0, 100));
  const resilience = bits.reduce((a, b) => a + b, 0) / bits.length;
  const parts = { wealth, protect, housing, resilience };
  const total = Math.round(PARTS.reduce((s, p) => s + p.w * parts[p.k], 0));
  return { total, grade: gradeOf(total), parts, detail: { nw, nw0, safer, homes, unins, tiv, gap: st.protectionGap || 0, stress: S.econ?.housingStress ?? 0, solv: S.mutual?.solv ?? null } };
}
// What would lift the score most, in plain words (used by Rhys).
export function weakest(sc) {
  const p = PARTS.map(x => ({ ...x, v: sc.parts[x.k] })).sort((a, b) => a.v - b.v)[0];
  const tips = { wealth: 'Finish projects that make a healthy margin, and keep debt under control.', protect: 'More homes need insurance. Founding or growing the Mutual and making homes safer both bring prices down.',
    housing: 'Build homes locals can afford, or worker housing for the winter season.', resilience: 'Retrofit homes in the fire zones, keep cover in place before disasters, and keep the Mutual well funded.' };
  return { ...p, tip: tips[p.k] };
}

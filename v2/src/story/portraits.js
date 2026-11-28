import { PORTRAITS } from '../assets.js';
// Procedural painted portraits: one consistent semi-realistic style for all twelve characters,
// each with ten expressions. Original designs; the brief only informed broad age, grooming and demeanour.
const SK = { fair: ['#f1d2bb', '#d9b298'], olive: ['#e2bc98', '#c59a77'], tan: ['#dcae86', '#bd8c66'], warm: ['#b98660', '#99694a'], deep: ['#8d5f42', '#6f4a33'], pale: ['#f4dccb', '#dcbfab'] };
export const MOODS = ['neutral', 'enthusiastic', 'thoughtful', 'concerned', 'confident', 'alarmed', 'amused', 'disappointed', 'relieved', 'exasperated'];
export const CAST = {
  harry: { name: 'Harry', role: 'Property developer', grp: 'dev', skin: 'olive', hair: 'long', hc: '#2a1d17', eye: '#4a3020', jaw: 'angular', stub: 'goatee', top: 'jacket', tc: '#2c2d33', tc2: '#d9d2c4', acc: 'scarf', ac: '#8a2d2a', age: 1 },
  ollie: { name: 'Ollie', role: 'Carpenter and builder', grp: 'dev', skin: 'tan', hair: 'surf', hc: '#e2c06d', eye: '#3c6a8a', jaw: 'square', stub: 'none', top: 'work', tc: '#294257', tc2: '#f0811f', acc: 'pencil', age: 0 },
  rhys: { name: 'Rhys', role: 'Your mate', grp: 'dev', skin: 'fair', hair: 'tousle', hc: '#7a5232', eye: '#3a6f9c', jaw: 'square', stub: 'stubble', top: 'hoodie', tc: '#6b7278', tc2: '#545a60', acc: 'none', age: 0 },
  liam: { name: 'Liam', role: 'Civil engineer', grp: 'dev', skin: 'fair', hair: 'part', hc: '#4c3524', eye: '#476b52', jaw: 'square', stub: 'none', top: 'shirt', tc: '#7c95a8', tc2: '#2f3c47', acc: 'glasses', age: 1 },
  chris: { name: 'Chris', role: 'Helicopter pilot', grp: 'dev', skin: 'tan', hair: 'crop', hc: '#6b5a48', eye: '#5a4632', jaw: 'oval', stub: 'mo', top: 'flight', tc: '#56603c', tc2: '#d1a64a', acc: 'aviators', age: 2 },
  jon: { name: 'Jon', role: 'Strategic adviser', grp: 'adv', skin: 'pale', hair: 'silver', hc: '#d7d4cf', eye: '#5d6f7d', jaw: 'long', stub: 'none', top: 'tweed', tc: '#6d5a45', tc2: '#7a2630', acc: 'tie', age: 3 },
  roxanne: { name: 'Roxanne', role: 'Economic strategist', grp: 'adv', skin: 'olive', hair: 'curls', hc: '#7d3a24', eye: '#3f6a55', jaw: 'oval', stub: 'none', top: 'blazerW', tc: '#5b2f67', tc2: '#e8c46a', acc: 'hoops', lips: '#a8323a', nose: 'strong', fem: 1, age: 2 },
  leila: { name: 'Leila', role: 'Financial analyst', grp: 'adv', skin: 'warm', hair: 'bob', hc: '#16110f', eye: '#3a2618', jaw: 'heart', stub: 'none', top: 'turtle', tc: '#2c4a4a', tc2: '#2c4a4a', acc: 'round', lips: '#8a4a45', fem: 1, age: 0 },
  ralph: { name: 'Ralph', role: 'Senior executive, Southern Alpine General', grp: 'ins', skin: 'fair', hair: 'slick', hc: '#4a4644', eye: '#4b5866', jaw: 'square', stub: 'none', top: 'suit', tc: '#1f2a44', tc2: '#9fb4d6', acc: 'tie', ac: '#3b5c9a', age: 2 },
  tim: { name: 'Tim', role: 'Loss adjuster', grp: 'ins', skin: 'tan', hair: 'bald', hc: '#5a4a3c', eye: '#4c3a2a', jaw: 'round', stub: 'beard', top: 'polo', tc: '#3f4e5c', tc2: '#d9e64a', acc: 'vest', age: 1 },
  alex: { name: 'Alex', role: 'Underwriter', grp: 'ins', skin: 'deep', hair: 'undercut', hc: '#1d1714', eye: '#3a2a1e', jaw: 'oval', stub: 'none', top: 'blazerN', tc: '#3d4a3f', tc2: '#e6e1d6', acc: 'stud', age: 0 },
  kristine: { name: 'Kristine', role: 'Reinsurance and capital', grp: 'ins', skin: 'pale', hair: 'bun', hc: '#d8b878', eye: '#4c6e8e', jaw: 'heart', stub: 'none', top: 'blazerW', tc: '#22262d', tc2: '#f4f2ee', acc: 'pearls', lips: '#b05a5e', fem: 1, age: 1 },
};
// Painted, semi-realistic look: soft lighting from the upper left, modelled skin, textured
// hair and cloth. Each portrait is rendered once to an image and cached.
const GRP = { dev: ['#c9b08a', '#6f5a45'], adv: ['#9db3aa', '#4a5f58'], ins: ['#a3afc2', '#4a5468'] };
const jaw = (w, cw, cy) => `M${58 - w},96 C${57 - w},140 ${70 - w * .5},${cy - 13} ${100 - cw},${cy - 2.5} C${100 - cw * .45},${cy} ${100 + cw * .45},${cy} ${100 + cw},${cy - 2.5} C${130 + w * .5},${cy - 13} ${143 + w},140 ${142 + w},96`;
const JAW = { angular: jaw(0, 10, 186), square: jaw(1, 14, 184), oval: jaw(0, 9, 186), long: jaw(-1, 10, 193), heart: jaw(-.5, 7, 184), round: jaw(2, 13, 186) };
const HEAD = j => `${JAW[j]} C143,62 124,47 100,47 C76,47 57,62 58,96Z`;
// Expression: brow raise, inner-brow raise, lid openness, gaze, mouth corner lift, mouth width, opening, asymmetry, teeth
const EXP = {
  neutral: { br: 0, bi: 0, lid: 1, cl: 0, w: 12, op: 0 },
  enthusiastic: { br: 3, bi: 0, lid: 1.02, cl: 4.5, w: 15, op: 5, teeth: 1, cheek: 1 },
  thoughtful: { br: 1, bi: 1, lid: .82, lx: -3, ly: -1, cl: -.3, w: 11, asym: -1.6, browAsym: 3 },
  concerned: { br: 1, bi: 4.5, lid: 1, cl: -2, w: 11.5, op: 0 },
  confident: { br: -1, bi: -1, lid: .82, cl: 1.4, w: 13, asym: 2.6 },
  alarmed: { br: 6, bi: 3, lid: 1.32, cl: -1, w: 9.5, op: 5.5 },
  amused: { br: 1, bi: 0, lid: .78, cl: 3.2, w: 14, op: .6, cheek: 1 },
  disappointed: { br: -.5, bi: 3, lid: .74, ly: 2, cl: -2.8, w: 12 },
  relieved: { br: 1.5, bi: 2.5, lid: .7, cl: 2.4, w: 13, cheek: .5 },
  exasperated: { br: 2, bi: -1.5, lid: .58, ly: -2.5, cl: -1, w: 13, asym: -2 },
};
const CAP = { std: 'M57,99 C55,60 76,43 100,43 C124,43 145,60 143,99 C140,82 128,70 100,69 C72,70 60,82 57,99Z', undercut: 'M60,92 C58,58 80,42 104,43 C130,44 146,60 143,90 C136,76 120,68 100,68 C82,69 68,76 60,92Z', crop: 'M58,96 C57,60 78,46 100,46 C122,46 143,60 142,96 C138,82 126,72 100,71 C74,72 62,82 58,96Z' };
// how each mood tints the ring around a painted portrait: warm for upbeat, cool for thinking, amber for worry, red for alarm
export const MOOD_TONE = { neutral: '', enthusiastic: '#d9a441', confident: '#d9a441', amused: '#d9a441', relieved: '#6fae7a', thoughtful: '#6f93b8', concerned: '#d08a3a', disappointed: '#9a8f86', exasperated: '#c9733e', alarmed: '#c8483c' };
const cache = new Map();
export function portraitSVG(id, mood = 'neutral', size = 120) {
  const c = CAST[id]; if (!c) return '';
  // the painted portrait is used for every mood (Will, 28 Nov 2026); the mood shows as a subtle tinted ring
  // drawn by CSS from the mood class, never as a different face. The procedural face is only a fallback for
  // a character with no painting.
  const art = PORTRAITS[id], mk = MOOD_TONE[mood] ? mood : 'neutral';
  if (art) return `<img class="pimg painted pm-${mk}" src="${size < 40 ? art.face : art.card}" width="${size}" height="${Math.round(size * 1.2)}" alt="${c.name}${mk === 'neutral' ? '' : ', ' + mk}" draggable="false">`;
  const k = id + '|' + mood; let uri = cache.get(k);
  if (!uri) { uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(portraitMarkup(id, mood)); cache.set(k, uri); }
  return `<img class="pimg" src="${uri}" width="${size}" height="${Math.round(size * 1.2)}" alt="${c.name}, ${mood}" draggable="false">`;
}
export function portraitMarkup(id, mood = 'neutral') {
  const c = CAST[id], m = EXP[mood] || EXP.neutral, [sk, sk2] = SK[c.skin], g = GRP[c.grp];
  const hi = shade(sk, .3), lo = shade(sk2, -.18), deepSk = c.skin === 'deep' || c.skin === 'warm';
  const lip = c.lips || mix(sk2, deepSk ? '#5a2c28' : '#a4564c', .55), hair = HAIR[c.hair] ? HAIR[c.hair](c.hc) : ['', ''];
  const head = HEAD(c.jaw), lid = m.lid, lx = m.lx || 0, ly = m.ly || 0, age = c.age || 0;
  const browC = c.hair === 'silver' ? '#a9a49c' : c.hair === 'bald' ? shade(c.hc, -.2) : shade(c.hc, c.hc === '#e2c06d' || c.hc === '#d8b878' ? -.35 : -.1);
  // --- eyes
  const eye = (x, s) => { // s=+1 left eye (inner corner at +x), -1 right eye
    const ix = x + s * 9.5, ox = x - s * 9.5, cy = 121, up = 6.4 * lid, low = 3.4 - (m.cheek ? .9 : 0);
    const upper = `M${ox},${cy + .6} C${ox + s * 4},${cy - up} ${ix - s * 6},${cy - up - .4} ${ix},${cy}`;
    const shape = `${upper} C${ix - s * 5},${cy + low} ${ox + s * 4},${cy + low + .5} ${ox},${cy + .6}Z`;
    const ir = 4.7, px = x + lx + s * .3, py = cy + .3 + ly, cid = 'e' + (s > 0 ? 'L' : 'R');
    return `<path d="M${x - 13},${cy - 2} C${x - 9},${cy - 10} ${x + 9},${cy - 10} ${x + 13},${cy - 2} C${x + 10},${cy + 8} ${x - 10},${cy + 8} ${x - 13},${cy - 2}Z" fill="${lo}" opacity="${.32 + age * .05}" filter="url(#b3)"/>
<clipPath id="${cid}"><path d="${shape}"/></clipPath>
<path d="${shape}" fill="#efe8e1"/>
<g clip-path="url(#${cid})"><circle cx="${px}" cy="${py}" r="${ir}" fill="url(#iris)"/><circle cx="${px}" cy="${py}" r="${ir}" fill="none" stroke="${shade(c.eye, -.55)}" stroke-width="1"/>
<circle cx="${px}" cy="${py}" r="${1.9 + (mood === 'alarmed' ? -.4 : 0)}" fill="#0c0a09"/><path d="${upper}" stroke="#2a1c16" stroke-width="5" fill="none" opacity=".33" filter="url(#b1)"/>
<ellipse cx="${px - 1.6}" cy="${py - 1.7}" rx="1.3" ry="1" fill="#fff" opacity=".9"/></g>
<path d="${upper}" stroke="#1c1310" stroke-width="${c.fem ? 2.1 : 1.6}" fill="none" stroke-linecap="round"/>
${c.fem ? `<path d="M${ox},${cy + .6} l${-s * 2.4},-2.2" stroke="#1c1310" stroke-width="1.4" stroke-linecap="round"/>` : ''}
<path d="M${ox + s * 1},${cy - up * .55 - 3.2} C${ox + s * 5},${cy - up - 4.5} ${ix - s * 6},${cy - up - 4.6} ${ix - s * 1},${cy - 3.2}" stroke="${lo}" stroke-width="1.1" fill="none" opacity=".7" filter="url(#b05)"/>
<path d="M${ix},${cy} C${ix - s * 5},${cy + low + .3} ${ox + s * 4},${cy + low + .8} ${ox},${cy + .6}" stroke="${lo}" stroke-width=".8" fill="none" opacity=".65"/>
${age >= 1 ? `<path d="M${ix - s * 2},${cy + 5.5} C${x},${cy + 8.5} ${ox + s * 3},${cy + 7.5} ${ox - s * 1},${cy + 4.5}" stroke="${lo}" stroke-width="${.6 + age * .25}" fill="none" opacity="${.35 + age * .1}" filter="url(#b05)"/>` : ''}
${age >= 2 || m.cheek ? `<path d="M${ox - s * 3},${cy - 1} l${-s * 4},-2 M${ox - s * 3},${cy + 2} l${-s * 4.5},1.5 ${age >= 3 ? `M${ox - s * 2.5},${cy + 5} l${-s * 3.5},3` : ''}" stroke="${lo}" stroke-width=".7" opacity="${age >= 2 ? .55 : .3}" filter="url(#b05)"/>` : ''}`;
  };
  const brow = (x, s) => {
    const a = (m.browAsym || 0) * (s > 0 ? 1 : 0), yi = 107 - m.br - m.bi - a, yo = 106 - m.br * .8 + m.bi * .25 - a * .5, ym = Math.min(yi, yo) - 2.6 - m.br * .2;
    const ix = x + s * 11, ox = x - s * 13, mx = x - s * 3, t = c.fem ? 2.3 : 3.6;
    return `<path d="M${ix},${yi + t * .55} C${ix - s * 4},${yi - t * .6} ${mx + s * 2},${ym - t * .4} ${mx},${ym - t * .35} C${mx - s * 5},${ym - .4} ${ox + s * 2},${yo - .6} ${ox},${yo + 1.4} C${ox + s * 3},${yo + .9} ${mx - s * 3},${ym + t * .6} ${mx},${ym + t * .62} C${mx + s * 4},${ym + t * .7} ${ix - s * 3},${yi + t * 1.1} ${ix},${yi + t * .55}Z" fill="${browC}" opacity=".92" filter="url(#b05)"/>`;
  };
  // --- nose
  const strong = c.nose === 'strong', nb = strong ? 1.25 : 1;
  const nose = `<path d="M104,110 C106,124 108,134 110,${141 + nb}" stroke="${lo}" stroke-width="6" fill="none" opacity=".5" filter="url(#b3)"/>
<path d="M98.5,112 C98,124 98,134 98.6,140" stroke="${hi}" stroke-width="3.2" fill="none" opacity=".4" filter="url(#b2)"/>
<ellipse cx="99" cy="${142 + nb}" rx="${4.4 * nb}" ry="3.3" fill="${hi}" opacity=".35" filter="url(#b1)"/>
<path d="M${92 - nb * 2},${146 + nb} C${89 - nb},${141 + nb} ${93},${140 + nb} ${95},${143 + nb}" stroke="${lo}" stroke-width="1.2" fill="none" opacity=".75" filter="url(#b05)"/>
<path d="M${108 + nb * 2},${146 + nb} C${111 + nb},${141 + nb} ${107},${140 + nb} ${105},${143 + nb}" stroke="${lo}" stroke-width="1.3" fill="none" opacity=".85" filter="url(#b05)"/>
<ellipse cx="95.3" cy="${147.6 + nb}" rx="2.5" ry="1.15" fill="${shade(lo, -.45)}" opacity=".85" filter="url(#b05)"/><ellipse cx="104.7" cy="${147.6 + nb}" rx="2.5" ry="1.15" fill="${shade(lo, -.45)}" opacity=".9" filter="url(#b05)"/>
<path d="M${90 - nb * 2},${147 + nb} C${88 - nb},${140 + nb} ${94},${137 + nb} ${100},${139 + nb} C${106},${137 + nb} ${112 + nb},${140 + nb} ${110 + nb * 2},${147 + nb} C${106},${150 + nb} ${94},${150 + nb} ${90 - nb * 2},${147 + nb}Z" fill="${lo}" opacity=".22" filter="url(#b1)"/>
<ellipse cx="101" cy="${151.5 + nb}" rx="9" ry="2.4" fill="${lo}" opacity=".45" filter="url(#b2)"/>`;
  // --- mouth
  const w = m.w, cl = m.cl, as = m.asym || 0, op = m.op || 0, my = 160;
  const L = [100 - w, my - cl + as * .5], R = [100 + w, my - cl - as];
  const upTop = `M${L[0]},${L[1]} C${92},${my - 4.2} ${96},${my - 5.4} ${100},${my - 4} C${104},${my - 5.4} ${108},${my - 4.2} ${R[0]},${R[1]}`;
  const seamU = `C${108},${my - .2 + cl * .25} ${92},${my - .2 + cl * .25} ${L[0]},${L[1]}`;
  const seamD = `M${L[0]},${L[1]} C${92},${my + op + cl * .25} ${108},${my + op + cl * .25} ${R[0]},${R[1]}`;
  const lowBot = `C${108},${my + 6.4 + op} ${92},${my + 6.4 + op} ${L[0]},${L[1]}`;
  const mouth = `${op > .5 ? `<path d="M${L[0]},${L[1]} C92,${my - .2 + cl * .25} 108,${my - .2 + cl * .25} ${R[0]},${R[1]} C108,${my + op + cl * .25} 92,${my + op + cl * .25} ${L[0]},${L[1]}Z" fill="#3a1a17"/>
${m.teeth ? `<clipPath id="mo"><path d="M${L[0]},${L[1]} C92,${my - .2 + cl * .25} 108,${my - .2 + cl * .25} ${R[0]},${R[1]} C108,${my + op + cl * .25} 92,${my + op + cl * .25} ${L[0]},${L[1]}Z"/></clipPath><rect x="${L[0] + 2}" y="${my - 3}" width="${2 * w - 4}" height="${3 + op * .6}" fill="#ece6dc" clip-path="url(#mo)"/>` : ''}` : ''}
<path d="${upTop} ${seamU}Z" fill="${shade(lip, -.08)}" opacity=".92"/>
<path d="${seamD} ${lowBot}Z" fill="${lip}" opacity=".88"/>
<ellipse cx="100" cy="${my + 3.6 + op}" rx="${w * .42}" ry="1.2" fill="#fff" opacity=".16" filter="url(#b1)"/>
<path d="M${L[0]},${L[1]} ${op > .5 ? `C92,${my - .2 + cl * .25} 108,${my - .2 + cl * .25} ${R[0]},${R[1]}` : `C92,${my + .6 + cl * .3} 108,${my + .6 + cl * .3} ${R[0]},${R[1]}`}" stroke="${shade(lip, -.5)}" stroke-width="1.1" fill="none" opacity=".85"/>
<circle cx="${L[0] - .6}" cy="${L[1] + .2}" r="1.2" fill="${lo}" opacity=".55" filter="url(#b05)"/><circle cx="${R[0] + .6}" cy="${R[1] + .2}" r="1.2" fill="${lo}" opacity=".55" filter="url(#b05)"/>
<ellipse cx="100" cy="${my + 10 + op}" rx="${w * .7}" ry="2.6" fill="${lo}" opacity=".4" filter="url(#b2)"/>
<path d="M97.5,${my - 5} C98,${my - 8} 98,${my - 10} 98.4,${my - 12.5} M102.5,${my - 5} C102,${my - 8} 102,${my - 10} 101.6,${my - 12.5}" stroke="${lo}" stroke-width="1.2" opacity=".35" fill="none" filter="url(#b1)"/>`;
  const folds = (age >= 1 || cl > 2.5) ? `<path d="M${91 - nb * 2},${148} C${84 - w * .3},${153} ${84 - w * .35},${160} ${L[0] - 3},${L[1] + 5} M${109 + nb * 2},${148} C${116 + w * .3},${153} ${116 + w * .35},${160} ${R[0] + 3},${R[1] + 5}" stroke="${lo}" stroke-width="${1.4 + age * .3}" fill="none" opacity="${Math.min(.7, .25 + age * .12 + (cl > 2.5 ? .15 : 0))}" filter="url(#b1)"/>` : '';
  const forehead = age >= 2 || m.br > 4 ? `<path d="M80,${93 - age} Q100,${90 - age} 120,${93 - age} M84,${87 - age} Q100,${84 - age} 116,${87 - age}" stroke="${lo}" stroke-width=".9" fill="none" opacity="${age >= 3 ? .55 : .3}" filter="url(#b05)"/>` : '';
  const frown = m.bi > 2.5 || (m.br < 0 && m.bi < 0) ? `<path d="M97,${110 - m.bi} l1,6 M103,${110 - m.bi} l-1,6" stroke="${lo}" stroke-width=".9" opacity=".45" filter="url(#b05)"/>` : '';
  // --- facial hair
  const fh = {
    stubble: `<path d="M64,140 C68,176 86,186 100,186 C114,186 132,176 136,140 C130,166 116,172 100,170 C84,172 70,166 64,140Z M86,153 C92,150 108,150 114,153 C108,156 92,156 86,153Z" fill="${c.hc}" opacity=".38" filter="url(#stip)"/>`,
    goatee: `<path d="M88,166 C88,182 96,188 100,188 C104,188 112,182 112,166 C106,171 94,171 88,166Z" fill="${c.hc}" filter="url(#hair)"/><path d="M85,154 C92,149 108,149 115,154 C108,153 92,153 85,154Z" stroke="${c.hc}" stroke-width="2.6" fill="${c.hc}" opacity=".85" filter="url(#hair)"/><path d="M66,140 C70,176 88,186 100,186 C112,186 130,176 134,140 C128,166 114,172 100,170 C86,172 72,166 66,140Z" fill="${c.hc}" opacity=".2" filter="url(#stip)"/>`,
    mo: `<path d="M83,155 C88,147 96,148 100,150 C104,148 112,147 117,155 C110,153 104,154 100,154.5 C96,154 90,153 83,155Z" fill="${shade(c.hc, -.1)}" filter="url(#hair)"/>`,
    beard: `<path d="M60,118 C60,168 80,194 100,194 C120,194 140,168 140,118 C136,146 124,162 112,166 C106,163 94,163 88,166 C76,162 64,146 60,118Z" fill="${c.hc}" filter="url(#hair)"/><path d="M84,155 C90,148 110,148 116,155 C108,152 92,152 84,155Z" stroke="${c.hc}" stroke-width="4" fill="${c.hc}" filter="url(#hair)"/>`,
    none: '',
  }[c.stub] || '';
  // --- clothes
  const T = {
    jacket: [`M14,240 C18,206 46,190 80,184 L100,214 L120,184 C154,190 182,206 186,240Z`, `<path d="M80,184 L100,214 L120,184 L113,180 L100,198 L87,180Z" fill="${c.tc2}" filter="url(#vol)"/><path d="M80,184 L92,240 M120,184 L108,240" stroke="${shade(c.tc, -.4)}" stroke-width="1.5" opacity=".7"/>`],
    work: [`M12,240 C16,204 50,190 84,184 L100,200 L116,184 C150,190 184,204 188,240Z`, `<path d="M84,184 L100,200 L116,184" stroke="${shade(c.tc, -.45)}" stroke-width="3" fill="none"/><path d="M54,196 L70,240 L82,240 L66,190Z M146,196 L130,240 L118,240 L134,190Z" fill="${c.tc2}" opacity=".95" filter="url(#vol)"/><path d="M56,200 L72,240 M144,200 L128,240" stroke="#e8e4da" stroke-width="2" opacity=".6"/>`],
    hoodie: [`M10,240 C14,204 46,186 82,182 C90,194 110,194 118,182 C154,186 186,204 190,240Z`, `<path d="M66,186 C72,210 128,210 134,186 C126,200 74,200 66,186Z" fill="${shade(c.tc, -.25)}" filter="url(#b1)"/><path d="M94,204 C93,212 92,220 93,228 M106,204 C107,212 108,220 107,228" stroke="#d9d9d4" stroke-width="1.8" fill="none"/>`],
    shirt: [`M14,240 C18,206 50,190 84,184 L100,206 L116,184 C150,190 182,206 186,240Z`, `<path d="M84,184 L93,201 L100,193 L107,201 L116,184 L108,180 L100,190 L92,180Z" fill="#f4f3ef" filter="url(#vol)"/><path d="M100,193 L100,240" stroke="${shade(c.tc, -.25)}" stroke-width="1"/><circle cx="100" cy="214" r="1.3" fill="#e9e6df"/><circle cx="100" cy="230" r="1.3" fill="#e9e6df"/><path d="M38,210 L60,240 M162,210 L140,240" stroke="${c.tc2}" stroke-width="13" opacity=".7" filter="url(#b1)"/>`],
    flight: [`M12,240 C16,204 50,188 82,184 L100,204 L118,184 C150,188 184,204 188,240Z`, `<path d="M82,184 L100,204 L118,184 L110,192 L100,188 L90,192Z" fill="#3a2f22"/><rect x="128" y="208" width="22" height="8" rx="1" fill="${c.tc2}" opacity=".9"/><path d="M128,208 L150,208" stroke="#fff" stroke-width=".8" opacity=".5"/><path d="M64,178 C70,196 130,196 136,178" stroke="#242424" stroke-width="6" fill="none" filter="url(#vol)"/><circle cx="63" cy="176" r="9" fill="#2b2b2b" filter="url(#vol)"/><circle cx="137" cy="176" r="9" fill="#2b2b2b" filter="url(#vol)"/>`],
    tweed: [`M14,240 C18,206 46,190 80,184 L100,222 L120,184 C154,190 182,206 186,240Z`, `<path d="M80,184 L100,222 L120,184 L111,180 L100,196 L89,180Z" fill="#f2efe8" filter="url(#vol)"/>`],
    blazerW: [`M18,240 C22,208 50,192 84,186 L100,214 L116,186 C150,192 178,208 182,240Z`, `<path d="M84,186 L100,214 L116,186 L108,182 L100,200 L92,182Z" fill="${c.tc2}" filter="url(#vol)"/><path d="M84,186 L94,240 M116,186 L106,240" stroke="${shade(c.tc, -.45)}" stroke-width="1.3" opacity=".7"/>`],
    turtle: [`M16,240 C20,208 48,194 80,188 C84,178 116,178 120,188 C152,194 180,208 184,240Z`, `<path d="M80,170 C80,194 120,194 120,170 L121,190 C112,199 88,199 79,190Z" fill="${shade(c.tc, -.1)}" filter="url(#vol)"/><path d="M82,176 C92,180 108,180 118,176 M81,183 C92,187 108,187 119,183" stroke="${shade(c.tc, -.35)}" stroke-width="1" fill="none" opacity=".6"/>`],
    suit: [`M14,240 C18,206 46,190 80,184 L100,222 L120,184 C154,190 182,206 186,240Z`, `<path d="M80,184 L100,222 L120,184 L113,180 L100,197 L87,180Z" fill="#f4f6fa" filter="url(#vol)"/><path d="M60,196 L78,228 M140,196 L122,228" stroke="${shade(c.tc, -.5)}" stroke-width="1.6" opacity=".8"/>`],
    polo: [`M12,240 C16,204 50,190 84,184 L100,198 L116,184 C150,190 184,204 188,240Z`, `<path d="M84,184 L100,198 L116,184 L109,190 L100,192 L91,190Z" fill="${shade(c.tc, -.3)}"/>`],
    blazerN: [`M16,240 C20,206 48,190 84,184 L100,212 L116,184 C152,190 180,206 184,240Z`, `<path d="M84,184 L100,212 L116,184 L108,180 L100,196 L92,180Z" fill="${c.tc2}" filter="url(#vol)"/><path d="M84,184 L94,240 M116,184 L106,240" stroke="${shade(c.tc, -.45)}" stroke-width="1.3" opacity=".7"/>`],
  }[c.top] || ['M14,240 C18,206 46,190 80,184 L120,184 C154,190 182,206 186,240Z', ''];
  const A = {
    scarf: `<path d="M72,180 C84,196 116,196 128,180 L132,192 C118,208 82,208 68,192Z" fill="${c.ac || c.tc2}" filter="url(#vol)"/><path d="M110,198 L119,234 L106,234 L101,200Z" fill="${shade(c.ac || c.tc2, -.1)}" filter="url(#vol)"/>`,
    pencil: `<g transform="rotate(-28 141 108)"><rect x="139" y="94" width="4.4" height="27" rx="1" fill="#e6ad35"/><rect x="139" y="94" width="1.5" height="27" fill="#f6cf6c"/><path d="M139,121 L141.2,127 L143.4,121Z" fill="#e8d1a8"/></g>`,
    glasses: `<g fill="rgba(220,235,245,.06)" stroke="#55606a" stroke-width="1.5"><rect x="69" y="112" width="25" height="17" rx="6"/><rect x="106" y="112" width="25" height="17" rx="6"/><path d="M94,118 C97,116 103,116 106,118 M69,117 L58,115 M131,117 L142,115" fill="none"/></g><path d="M73,115 L80,115 M110,115 L117,115" stroke="#fff" stroke-width="1.5" opacity=".35" stroke-linecap="round"/>`,
    aviators: `<path d="M64,113 L95,113 C96,130 87,135 79,134 C68,133 64,124 64,113Z M105,113 L136,113 C136,124 132,133 121,134 C113,135 104,130 105,113Z" fill="url(#avi)" stroke="#b49046" stroke-width="1.2"/><path d="M95,115 C98,113 102,113 105,115" stroke="#b49046" stroke-width="1.5" fill="none"/><path d="M68,117 L80,117 M109,117 L121,117" stroke="#fff" stroke-width="1.6" opacity=".25" stroke-linecap="round"/>`,
    tie: `<path d="M96,196 L104,196 L108,236 L100,242 L92,236Z" fill="${c.ac || c.tc2}" filter="url(#vol)"/><path d="M96,196 L104,196 L102,202 L98,202Z" fill="${shade(c.ac || c.tc2, -.3)}"/>`,
    hoops: `<circle cx="56" cy="140" r="6.5" fill="none" stroke="#d7ad48" stroke-width="2.2"/><circle cx="144" cy="140" r="6.5" fill="none" stroke="#c49a3c" stroke-width="2.2"/>`,
    round: `<g fill="rgba(255,255,255,.05)" stroke="#5c3a22" stroke-width="2.2"><circle cx="82" cy="121" r="12.5"/><circle cx="118" cy="121" r="12.5"/><path d="M94.5,119 C97,117 103,117 105.5,119 M69.5,119 L58,116 M130.5,119 L142,116" fill="none"/></g><path d="M75,114 C78,111 82,110 85,111" stroke="#fff" stroke-width="1.4" opacity=".35" fill="none" stroke-linecap="round"/>`,
    vest: '', stud: `<circle cx="56.5" cy="136" r="2" fill="#dedede"/><circle cx="56" cy="135.5" r=".7" fill="#fff"/>`, pearls: `<circle cx="56" cy="137" r="3.6" fill="url(#pearl)"/><circle cx="144" cy="137" r="3.6" fill="url(#pearl)"/>`, none: '',
  };
  const vestOver = c.acc === 'vest' ? `<path d="M40,200 L62,240 L90,240 L78,190Z M160,200 L138,240 L110,240 L122,190Z" fill="#cfdc45" filter="url(#vol)"/><path d="M46,214 L70,214 M154,214 L130,214" stroke="#c9c9c9" stroke-width="3.5" opacity=".9"/>` : '';
  const ears = [56, 144].map((x, i) => `<path d="M${x + (i ? -4 : 4)},${113} C${x + (i ? 5 : -5)},${109} ${x + (i ? 8 : -8)},${122} ${x + (i ? 5 : -5)},${133} C${x + (i ? 3 : -3)},${142} ${x + (i ? -2 : 2)},${142} ${x + (i ? -4 : 4)},${139}Z" fill="${i ? sk2 : sk}" filter="url(#vol)"/><path d="M${x + (i ? 0 : 0)},${118} C${x + (i ? 5 : -5)},${118} ${x + (i ? 6 : -6)},${128} ${x + (i ? 2 : -2)},${134}" stroke="${lo}" stroke-width="1.2" fill="none" opacity=".6" filter="url(#b05)"/>`).join('');
  return `<svg viewBox="0 0 200 240" width="200" height="240" xmlns="http://www.w3.org/2000/svg">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(g[0], .25)}"/><stop offset=".62" stop-color="${g[0]}"/><stop offset="1" stop-color="${g[1]}"/></linearGradient>
<radialGradient id="skin" cx=".4" cy=".36" r=".72"><stop offset="0" stop-color="${hi}"/><stop offset=".5" stop-color="${sk}"/><stop offset="1" stop-color="${sk2}"/></radialGradient>
<linearGradient id="neck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(sk2, -.25)}"/><stop offset=".45" stop-color="${sk2}"/><stop offset="1" stop-color="${sk}"/></linearGradient>
<radialGradient id="iris" cx=".45" cy=".42" r=".6"><stop offset="0" stop-color="${shade(c.eye, .45)}"/><stop offset=".55" stop-color="${c.eye}"/><stop offset="1" stop-color="${shade(c.eye, -.45)}"/></radialGradient>
<linearGradient id="avi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f2a33" stop-opacity=".95"/><stop offset="1" stop-color="#5a6e7c" stop-opacity=".8"/></linearGradient>
<radialGradient id="pearl" cx=".35" cy=".35"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#d6cfc2"/></radialGradient>
<radialGradient id="vig" cx=".5" cy=".42" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></radialGradient>
<filter id="b05" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".5"/></filter>
<filter id="b1" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1"/></filter>
<filter id="b2" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2"/></filter>
<filter id="b3" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
<filter id="b7" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter>
<filter id="vol" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur in="SourceGraphic" stdDeviation=".35" result="s"/><feGaussianBlur in="SourceAlpha" stdDeviation="9" result="ab"/>
<feDiffuseLighting in="ab" surfaceScale="7" diffuseConstant="1.05" lighting-color="#fff" result="lt"><feDistantLight azimuth="225" elevation="48"/></feDiffuseLighting>
<feComposite in="s" in2="lt" operator="arithmetic" k1="1.05" k2=".12" k3="0" k4="0" result="m"/><feComposite in="m" in2="s" operator="in"/></filter>
<filter id="hair" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur in="SourceGraphic" stdDeviation=".7" result="s"/>
<feTurbulence type="fractalNoise" baseFrequency="0.22 0.025" numOctaves="3" seed="${id.length * 7}" result="n"/>
<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -1.7 0 0 0 .95" result="nd"/><feComposite in="nd" in2="s" operator="in" result="dk"/>
<feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  2 0 0 0 -1.15" result="nl"/><feComposite in="nl" in2="s" operator="in" result="lt0"/>
<feGaussianBlur in="SourceAlpha" stdDeviation="6" result="ab"/><feSpecularLighting in="ab" surfaceScale="5" specularConstant=".75" specularExponent="16" lighting-color="#fff" result="sp"><feDistantLight azimuth="225" elevation="40"/></feSpecularLighting>
<feComposite in="sp" in2="s" operator="in" result="sp2"/><feComponentTransfer in="sp2" result="sp3"><feFuncA type="linear" slope=".32"/></feComponentTransfer>
<feMerge><feMergeNode in="s"/><feMergeNode in="dk"/><feMergeNode in="sp3"/></feMerge></filter>
<filter id="stip" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="1" seed="4" result="n"/>
<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  3 0 0 0 -1.2" result="na"/><feComposite in="SourceGraphic" in2="na" operator="in" result="d"/><feGaussianBlur in="d" stdDeviation=".35"/></filter>
<filter id="tex" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="9" result="n"/><feColorMatrix in="n" type="saturate" values="0"/></filter>
<clipPath id="face"><path d="${head}"/></clipPath>
<clipPath id="frame"><rect width="200" height="240" rx="16"/></clipPath>
</defs>
<g clip-path="url(#frame)">
<rect width="200" height="240" fill="url(#bg)"/>
<path d="M-10,150 L30,96 L58,122 L92,70 L130,118 L160,90 L210,140 L210,240 L-10,240Z" fill="${shade(g[1], -.15)}" opacity=".45" filter="url(#b3)"/>
<path d="M-10,176 L40,138 L80,160 L120,132 L170,158 L210,142 L210,240 L-10,240Z" fill="${shade(g[1], -.3)}" opacity=".45" filter="url(#b3)"/>
<circle cx="42" cy="56" r="26" fill="#fff" opacity=".18" filter="url(#b7)"/>
${hair[0] ? `<g filter="url(#hair)">${hair[0]}</g>` : ''}
<path d="M84,160 L83,194 C90,204 110,204 117,194 L116,160Z" fill="url(#neck)"/>
<path d="${T[0]}" fill="${c.tc}" filter="url(#vol)"/>
<path d="M80,186 C88,196 112,196 120,186" stroke="#000" stroke-width="6" opacity=".22" fill="none" filter="url(#b3)"/>
${T[1]}
${ears}
<path d="${head}" fill="url(#skin)"/>
<g clip-path="url(#face)">
<rect x="40" y="40" width="120" height="160" filter="url(#tex)" opacity="${deepSk ? .05 : .07}" style="mix-blend-mode:multiply"/>
<path d="M128,62 C150,96 150,150 120,188 L160,190 L160,60Z" fill="${lo}" opacity="${deepSk ? .38 : .55}" filter="url(#b7)"/>
<path d="M66,70 C52,100 54,150 74,182 L40,190 L40,60Z" fill="${lo}" opacity=".22" filter="url(#b7)"/>
<ellipse cx="100" cy="72" rx="44" ry="12" fill="${lo}" opacity=".35" filter="url(#b7)"/>
<ellipse cx="90" cy="86" rx="20" ry="9" fill="#fff" opacity="${deepSk ? .12 : .16}" filter="url(#b7)"/>
<ellipse cx="76" cy="138" rx="12" ry="8" fill="#fff" opacity="${deepSk ? .1 : .12}" filter="url(#b3)"/>
<ellipse cx="124" cy="140" rx="11" ry="9" fill="${lo}" opacity="${deepSk ? .14 : .26}" filter="url(#b3)"/>
<ellipse cx="75" cy="${146 - (m.cheek ? 3 : 0)}" rx="11" ry="7" fill="#d8605a" opacity="${deepSk ? .07 : c.fem ? .16 : .1}" filter="url(#b3)"/><ellipse cx="125" cy="${146 - (m.cheek ? 3 : 0)}" rx="11" ry="7" fill="#d8605a" opacity="${deepSk ? .07 : c.fem ? .16 : .1}" filter="url(#b3)"/>
<ellipse cx="98" cy="178" rx="10" ry="5" fill="#fff" opacity=".12" filter="url(#b2)"/>
${forehead}${frown}${folds}
</g>
${fh}
${eye(82, 1)}${eye(118, -1)}${brow(82, 1)}${brow(118, -1)}
${nose}${mouth}
${c.hair !== 'bald' || hair[1] ? `<g filter="url(#hair)">${c.hair === 'bald' ? '' : `<path d="${CAP[c.hair] || CAP.std}" fill="${c.hc}"/>`}${hair[1]}</g>` : ''}
${A[c.acc] || ''}${vestOver}
<rect width="200" height="240" fill="url(#vig)"/>
</g></svg>`;
}
function mix(a, b, t) { const p = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)], A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; const f = v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); return '#' + ((f(r) << 16) | (f(g) << 8) | f(b)).toString(16).padStart(6, '0'); }
// each style returns [back layer, front layer]
const HAIR = {
  long: c => [`<path d="M48,100 C40,40 160,30 152,100 C158,140 150,170 144,176 L136,120 L64,120 L56,176 C48,166 42,140 48,100Z" fill="${c}"/>`, `<path d="M56,104 C52,52 92,38 112,44 C140,46 152,72 146,104 C140,80 128,70 112,72 C100,86 76,80 68,74 C62,82 58,92 56,104Z" fill="${c}"/><path d="M70,74 C78,84 92,86 104,76" stroke="${shade(c, .25)}" stroke-width="2" fill="none"/>`],
  surf: c => ['', `<path d="M54,104 C48,52 90,36 112,40 C146,42 156,74 148,104 C144,84 132,72 118,70 C108,62 96,66 88,72 C76,70 62,82 54,104Z" fill="${c}"/><path d="M88,72 C96,58 112,56 124,62 M70,84 C78,70 90,66 100,66" stroke="${shade(c, .3)}" stroke-width="3" fill="none"/>`],
  tousle: c => ['', `<path d="M56,102 C50,60 76,40 102,41 C132,41 152,62 146,100 C143,90 140,84 136,82 C134,88 130,90 126,86 C122,80 116,78 110,80 C104,76 96,74 90,78 C84,80 78,78 74,82 C68,84 62,90 56,102Z" fill="${c}"/><path d="M70,80 C76,66 90,58 104,60 M90,76 C100,62 118,60 130,70 M112,78 C120,70 132,72 140,84" stroke="${shade(c, .28)}" stroke-width="2.4" fill="none"/>`],
  part: c => ['', `<path d="M56,100 C52,58 78,44 102,44 C132,44 150,62 146,98 C142,78 132,70 116,68 L84,68 C70,70 60,82 56,100Z" fill="${c}"/><path d="M84,50 C82,58 82,64 84,68" stroke="${shade(c, -.3)}" stroke-width="2" fill="none"/><path d="M84,68 C100,60 124,62 140,80" stroke="${shade(c, .2)}" stroke-width="2" fill="none"/>`],
  crop: c => ['', `<path d="M58,96 C56,60 80,48 100,48 C124,48 146,60 142,96 C138,80 126,70 100,70 C76,70 62,80 58,96Z" fill="${c}"/>`],
  silver: c => ['', `<path d="M56,104 C50,60 76,42 102,42 C130,42 152,60 146,102 C142,82 132,64 112,62 C92,60 70,72 62,92 C60,96 58,100 56,104Z" fill="${c}"/><path d="M70,74 C88,58 116,56 136,72 M66,86 C84,66 120,64 140,86" stroke="#f3f1ec" stroke-width="2.2" fill="none"/>`],
  curls: c => [`<g fill="${c}">${[[44, 96, 26], [56, 64, 24], [80, 44, 26], [112, 40, 26], [140, 58, 26], [156, 92, 26], [150, 130, 24], [48, 132, 24], [40, 160, 20], [160, 160, 20]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`, `<g fill="${shade(c, .1)}">${[[70, 70, 16], [92, 60, 15], [114, 60, 15], [134, 74, 15], [60, 92, 12], [142, 96, 12]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`],
  bob: c => [`<path d="M46,110 C40,46 160,40 154,110 L156,158 C140,164 132,150 132,140 L68,140 C68,150 60,164 44,158Z" fill="${c}"/>`, `<path d="M54,112 C52,54 148,50 146,112 C140,92 132,80 118,76 C100,82 76,82 62,86 C58,94 56,102 54,112Z" fill="${c}"/><path d="M62,86 C80,80 106,78 128,78" stroke="${shade(c, .3)}" stroke-width="2" fill="none"/>`],
  slick: c => ['', `<path d="M56,100 C52,56 80,44 102,44 C128,44 150,58 146,98 C140,80 126,70 108,70 C88,70 66,76 56,100Z" fill="${c}"/><path d="M66,82 C86,66 116,64 138,76 M64,92 C86,74 122,72 142,88" stroke="${shade(c, .35)}" stroke-width="1.6" fill="none"/>`],
  bald: c => ['', `<path d="M56,104 C56,96 58,90 62,86 C60,98 60,110 62,118 Z M144,104 C144,96 142,90 138,86 C140,98 140,110 138,118Z" fill="${c}"/><ellipse cx="100" cy="62" rx="26" ry="10" fill="#fff" opacity=".18"/>`],
  undercut: c => ['', `<path d="M58,98 C56,58 84,42 108,44 C136,46 150,64 144,92 C134,74 118,66 100,68 C86,70 74,74 66,86 Z" fill="${c}"/><path d="M58,98 C58,90 60,86 64,84 L64,110 Z M144,92 L140,110 L140,86Z" fill="${c}" opacity=".45"/>`],
  bun: c => [`<circle cx="100" cy="36" r="22" fill="${c}"/>`, `<path d="M56,104 C52,58 80,44 100,44 C122,44 150,58 144,104 C140,82 130,70 100,68 C72,70 60,82 56,104Z" fill="${c}"/><path d="M68,78 C84,64 118,62 134,78" stroke="${shade(c, .3)}" stroke-width="2" fill="none"/>`],
};

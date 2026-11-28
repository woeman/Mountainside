// Acceptance play-through of Act V (The Last Frontier) and the Legacy period in the browser.
// Part 1, Property Magnate: jump to chapter 14, read the Act V briefing and the landmark, try a
// loss-making Hill Top plan on bank debt (refused), fund it from our own cash instead, build and
// insure 30 houses, pass the board stress test, see the Act V summary and the Legacy briefing,
// then play on to 2050 and read the epilogue. Part 2: the landmark follows each other ambition.
// Run: NODE_PATH=<playwright> node tests/e2e/v2_act5_legacy.cjs
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const LOG = path.join(__dirname, 'v2_epilogue.log'); fs.writeFileSync(LOG, '');
const log = (...a) => { const t = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); fs.appendFileSync(LOG, t + '\n'); console.log(t); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.addInitScript(() => localStorage.setItem('msv2-settings', JSON.stringify({ quality: 'low', sound: 0, reduced: true, autosave: 0 })));
  const errs = []; p.on('console', m => { if (m.type() === 'error') { errs.push(m.text()); log('CONSOLE', m.text()); } }); p.on('pageerror', e => { errs.push(e.stack); log('PAGEERROR', e.stack); });
  p.setDefaultTimeout(180000);
  const shot = async n => { await p.screenshot({ path: path.join(OUT, n + '.png'), timeout: 240000 }); log('shot', n); };
  const ev = (f, a) => p.evaluate(f, a);
  const click = sel => ev(s => { const e = document.querySelector(s); if (!e) return 'missing ' + s; if (e.disabled) return 'disabled ' + s; e.click(); return 'ok'; }, sel);
  const st = () => ev(() => ({ ch: HSJ.S?.campaign.ch, step: HSJ.S?.campaign.step, wrap: HSJ.S?.campaign.wrap, year: 2027 + Math.floor(HSJ.S.day / 360), cash: Math.round(HSJ.S?.acc.dev.cash), scene: document.querySelector('#scene h1')?.innerText || null }));
  const tracker = () => ev(() => document.querySelector('#objt')?.innerText.replace(/\n+/g, ' | '));
  const toasts = () => ev(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '));
  const skip = async () => { for (let i = 0; i < 30; i++) { const on = await ev(() => document.querySelector('#dlg').classList.contains('on')); if (!on) return; await click('#dskip').then(r => r !== 'ok' && click('#dnext')); await p.waitForTimeout(150); } };
  const scenes = [];
  const sceneText = () => ev(() => HSJ.inScene ? (document.querySelector('#scene .kick')?.innerText || '') + ' / ' + (document.querySelector('#scene h1')?.innerText || '') : null);
  const clear = async (stopAt) => { for (let i = 0; i < 8; i++) { await skip(); const t = await sceneText(); if (!t) { if ((await click('[data-mclose]')) !== 'ok') return; continue; }
      if (!scenes.includes(t)) scenes.push(t); if (stopAt && stopAt.test(t)) return t;
      if ((await click('#scene [data-l="ok"]')) === 'ok') continue; if ((await click('#scene [data-sclose2]')) === 'ok') continue; if ((await click('#scene [data-sclose]')) === 'ok') continue; return; } };
  const run = async (days, until, stopAt) => { for (let d = 0; d < days; d += 30) { const s = await clear(stopAt); if (s && stopAt && stopAt.test(s)) return s; await ev(n => HSJ.runTo(n), 30); if (until && await ev(until)) return true; } return false; };
  const plan = (o) => ev(o => { HSJ.ui.plan = null; HSJ.ui.planTab = 'design'; HSJ.openSite('hilltop-panorama', 'plan'); Object.assign(HSJ.ui.plan, o); HSJ.ui.planTab = 'finance'; HSJ.render(); const e = HSJ.ui.est; return { type: o.type, units: o.units, eq: o.equityShare, tdc: Math.round(e.tdc), equity: Math.round(e.equity), debt: Math.round(e.debt), profit: Math.round(e.profit), margin: +e.margin.toFixed(3) }; }, o);
  const cover = async () => { await ev(() => { HSJ.ui.planTab = 'insure'; HSJ.render(); }); await click('#btnAlex'); await p.waitForSelector('[data-cov]:not([disabled])', { timeout: 90000 }).catch(() => {});
    return ev(() => { const r = [...document.querySelectorAll('[data-cov]')].find(x => !x.disabled); if (r) { r.checked = true; r.dispatchEvent(new Event('change')); } return !!HSJ.ui.planCover; }); };
  await p.goto('file://' + path.resolve(__dirname, '../../dist/index.html'));
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 240000 }); log('ready');

  // Epilogue check: a short version of Part 1 of v2_act5_legacy.cjs, then the clock is moved to late 2049
  // (test shortcut; the full run in v2_act5_legacy.cjs reaches 2050 by playing every month).
  await ev(() => HSJ.newGame({ mode: 'campaign', guide: 'nudge', chapter: 14, seed: 7 })); await p.waitForSelector('[data-amb="magnate"]'); await click('[data-amb="magnate"]'); await p.waitForSelector('[data-sclose2]'); await p.waitForTimeout(400); await click('[data-sclose2]'); await p.waitForTimeout(1500); await skip();
  await ev(() => { const S = HSJ.S, x = 30e6; S.acc.dev.cash += x; S.acc.dev.tot.capital = (S.acc.dev.tot.capital || 0) + x; S.acc.external.cash -= x; S.ledger.push({ d: S.day, e: 'dev', a: x, c: 'capital', n: 'Earlier profits (test set-up)' }); });
  await ev(() => HSJ.openSite('hilltop-panorama')); await click('#btnBuy'); await p.waitForTimeout(300);
  log('plan', await plan({ type: 'house', units: 30, tenure: 'sell', equityShare: 1 })); log('cover', await cover()); log('lodge', await click('#btnLodge')); await p.waitForTimeout(300); await skip();
  log('act V', await run(1500, null, /Act V complete/i)); await clear(); await skip(); log('now', await st());
  await ev(() => { HSJ.S.day = 23 * 360 - 45; }); const epi = await run(120, null, /Jindabyne, 205/i); log('epilogue', epi);
  if (epi) { await shot('l07_epilogue'); log('epilogue text', await ev(() => document.querySelector('#scene').innerText)); }
  log('errors', errs.length); await b.close();
})().catch(e => { log('FAIL', e.stack); process.exit(1); });

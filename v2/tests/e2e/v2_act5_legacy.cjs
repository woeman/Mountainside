// Acceptance play-through of Act V (The Last Frontier) and the Legacy period in the browser.
// Part 1, Property Magnate: jump to chapter 14, read the Act V briefing and the landmark, try a
// loss-making Hill Top plan on bank debt (refused), fund it from our own cash instead, build and
// insure 30 houses, pass the board stress test, see the Act V summary and the Legacy briefing,
// then play on to 2050 and read the epilogue. Part 2: the landmark follows each other ambition.
// Run: NODE_PATH=<playwright> node tests/e2e/v2_act5_legacy.cjs
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const LOG = path.join(__dirname, 'v2_act5_legacy.log'); fs.writeFileSync(LOG, '');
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

  // ---------------- Part 1: Property Magnate through Act V and Legacy
  await ev(() => HSJ.newGame({ mode: 'campaign', guide: 'nudge', chapter: 14, seed: 7 })); await p.waitForSelector('[data-amb="magnate"]');
  log('ambition', await click('[data-amb="magnate"]')); await p.waitForSelector('[data-sclose2]'); await p.waitForTimeout(500);
  log('briefing', await sceneText()); await shot('l01_act5_briefing'); await click('[data-sclose2]'); await p.waitForTimeout(1500); await skip();
  log('start', await st()); log('tracker', await tracker()); await shot('l02_act5_tracker');
  // a mature company by Act V: earlier profits, as the chapter jump does for cash (test set-up, recorded in the ledger)
  await ev(() => { const S = HSJ.S, x = 30e6; S.acc.dev.cash += x; S.acc.dev.tot.capital = (S.acc.dev.tot.capital || 0) + x; S.acc.external.cash -= x; S.ledger.push({ d: S.day, e: 'dev', a: x, c: 'capital', n: 'Earlier profits (test set-up)' }); });
  await ev(() => HSJ.openSite('hilltop-panorama')); log('buy land', await click('#btnBuy')); await p.waitForTimeout(400);
  // Harry's plan on bank debt loses money: the bank should refuse it
  log('plan on debt', await plan({ type: 'house', units: 30, tenure: 'sell', equityShare: 0.4 })); log('cover', await cover()); log('lodge on debt', await click('#btnLodge')); await p.waitForTimeout(300);
  log('toasts', await toasts()); log('projects after refused lodge', await ev(() => HSJ.S.projects.length));
  // the same plan paid for entirely from our own cash
  log('plan own cash', await plan({ type: 'house', units: 30, tenure: 'sell', equityShare: 1 })); log('cover', await cover()); log('lodge own cash', await click('#btnLodge')); await p.waitForTimeout(400); await skip();
  log('projects', await ev(() => HSJ.S.projects.map(pr => [pr.siteId, pr.stage, pr.units.length]))); await shot('l03_hilltop_lodged');
  log('built?', await run(1200, () => HSJ.S.projects.some(pr => pr.siteId === 'hilltop-panorama' && pr.units.every(id => HSJ.S.props.find(u => u.id === id)?.status !== 'construction'))), await st());
  log('tracker', await tracker());
  // Act V summary appears once the landmark and stress test are met
  const s5 = await run(720, null, /Act V complete/i); log('act V summary', s5, await st()); if (s5) { await shot('l04_act5_summary'); log('summary text', await ev(() => document.querySelector('#scene').innerText.slice(0, 900))); }
  if (!s5) { log('stress', await ev(() => { HSJ.openPanel?.('hq'); return document.querySelector('#objt')?.innerText; })); }
  await click('#scene [data-sclose2]').then(r => r !== 'ok' && click('#scene [data-sclose]')); await p.waitForTimeout(800);
  const leg = await sceneText(); log('next scene', leg); if (leg) { await shot('l05_legacy_briefing'); await clear(); } await skip(); log('legacy', await st()); log('tracker', await tracker()); await shot('l06_legacy_tracker');
  // save and load in Legacy
  await ev(() => HSJ.saveGame('3')); const before = await st(); await ev(() => HSJ.loadText(localStorage.getItem('msv2-save-3'))); await p.waitForTimeout(800); await skip(); const after = await st(); log('save/load', JSON.stringify({ ...before, scene: null }) === JSON.stringify({ ...after, scene: null }) ? 'identical' : ['differs', before, after]);
  // play on to 2050
  let epi = null; for (let i = 0; i < 60 && !epi; i++) epi = await run(360, null, /Jindabyne, 205/i) || null; log('epilogue', epi, await st()); if (epi) { await shot('l07_epilogue'); log('epilogue text', await ev(() => document.querySelector('#scene').innerText)); }
  await click('#scene [data-sclose2]'); await p.waitForTimeout(600); log('after epilogue', await st(), await tracker());
  await ev(() => HSJ.runTo(400)); await clear(); log('after 2050 +400 days', await st(), 'annual review shown again?', scenes.filter(s => /review/i.test(s)).length);
  log('scenes seen', scenes); scenes.length = 0;

  // ---------------- Part 2: the Act V landmark follows each ambition
  for (const k of ['titan', 'community', 'resilience', 'dynasty']) {
    await ev(() => HSJ.newGame({ mode: 'campaign', guide: 'nudge', chapter: 14, seed: 11 })); await p.waitForSelector(`[data-amb="${k}"]`); await click(`[data-amb="${k}"]`); await p.waitForSelector('[data-sclose2]'); await p.waitForTimeout(400); await click('[data-sclose2]'); await p.waitForTimeout(1200); await skip();
    log('landmark', k, await ev(() => [HSJ.S.campaign.landmark, document.querySelector('#objt')?.innerText.replace(/\n+/g, ' | ')]));
  }
  log('errors', errs.length); await b.close();
})().catch(e => { log('FAIL', e.stack); process.exit(1); });

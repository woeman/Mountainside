// Acceptance play-through of the V2 campaign in the browser: Act I chapter by chapter (buy,
// plan, insure, finance, build and sell the first project), the Act I summary and the Act II
// briefing, then Act III and Act IV from a chapter jump (fire, claims, the route choice, the
// Mutual, reinsurance), and save/load. Run: node tests/e2e/v2_campaign.cjs
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const LOG = path.join(__dirname, 'v2_campaign.log'); fs.writeFileSync(LOG, '');
const log = (...a) => { const t = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); fs.appendFileSync(LOG, t + '\n'); console.log(t); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.addInitScript(() => localStorage.setItem('msv2-settings', JSON.stringify({ quality: 'low', sound: 0, reduced: true, autosave: 1 })));
  const errs = []; p.on('console', m => { if (m.type() === 'error') { errs.push(m.text()); log('CONSOLE', m.text()); } }); p.on('pageerror', e => { errs.push(e.stack); log('PAGEERROR', e.stack); });
  p.setDefaultTimeout(120000);
  const shot = async n => { await p.screenshot({ path: path.join(OUT, n + '.png'), timeout: 180000 }); log('shot', n); };
  const ev = (f, a) => p.evaluate(f, a);
  const click = sel => ev(s => { const e = document.querySelector(s); if (!e) return 'missing ' + s; if (e.disabled) return 'disabled ' + s; e.click(); return 'ok'; }, sel);
  const st = () => ev(() => ({ ch: HSJ.S?.campaign.ch, step: HSJ.S?.campaign.step, wrap: HSJ.S?.campaign.wrap, day: HSJ.S?.day, cash: Math.round(HSJ.S?.acc.dev.cash), scene: document.querySelector('#scene h1')?.innerText || null }));
  const skip = async () => { for (let i = 0; i < 30; i++) { const on = await ev(() => document.querySelector('#dlg').classList.contains('on')); if (!on) return; await click('#dskip').then(r => r !== 'ok' && click('#dnext')); await p.waitForTimeout(150); } };
  const scenes = []; // close any scene, noting its title
  const clear = async () => { for (let i = 0; i < 6; i++) { await skip(); const t = await ev(() => HSJ.inScene ? document.querySelector('#scene h1')?.innerText || document.querySelector('#scene .kick')?.innerText : null); if (!t) { if ((await click('[data-mclose]')) !== 'ok') return; continue; } scenes.push(t);
      if ((await click('#scene [data-l="ok"]')) === 'ok') continue; if ((await click('#scene [data-sclose2]')) === 'ok') continue; if ((await click('#scene [data-sclose]')) === 'ok') continue; if ((await click('#scene [data-rt="mutual"]')) === 'ok') continue; return; } };
  // advance to chapter n: finish dialogues and press the tracker's Next when a step is just 'continue'
  const adv = async (n, act) => { for (let i = 0; i < 40; i++) { await skip(); if (await ev(n => HSJ.S.campaign.ch >= n, n)) return; if (act) await act(); await click('#objNext'); await p.waitForTimeout(400); } log('stuck before ch' + n, await st()); };
  const run = async (days, until) => { for (let d = 0; d < days; d += 15) { await clear(); await ev(n => HSJ.runTo(n), 15); if (until && await ev(until)) return true; } return false; };
  await p.goto('file://' + path.resolve(__dirname, '../../dist/index.html'));
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 180000 }); log('ready');
  await click('[data-m="new"]'); await click('[data-gm="hand"]'); await p.waitForSelector('[data-amb="magnate"]');
  log('ambition', await click('[data-amb="magnate"]')); await p.waitForSelector('[data-sclose2]'); await p.waitForTimeout(400); log('brief', await click('[data-sclose2]')); await p.waitForTimeout(1600); await skip();
  // chapter 1
  await click('#objNext'); await ev(() => [...document.querySelectorAll('.pin')].find(d => d.textContent.includes('Mountainside')).click()); await p.waitForTimeout(300); await click('#objNext'); log('buy', await click('#btnBuy')); await p.waitForTimeout(300);
  await adv(2); log('ch2', await st());
  await click('#btnPlan'); await p.waitForTimeout(200); await shot('c01_catalogue'); await adv(3); log('ch3', await st());
  for (const id of ['harrys-hill', 'tyrolean-ridge', 'cobbin-flats']) { await ev(id => HSJ.openSite(id), id); log(id, await click('#btnLiam')); await skip(); await p.waitForTimeout(300); }
  await adv(4); log('ch4', await st());
  await ev(() => { HSJ.ui.planTab = 'insure'; HSJ.openSite('harrys-hill', 'plan'); }); log('alex', await click('#btnAlex')); await p.waitForSelector('[data-cov]:not([disabled])', { timeout: 60000 }).catch(() => {}); log('uw', await ev(() => HSJ.ui.uw.outcome));
  const pickCover = () => ev(() => { const r = [...document.querySelectorAll('[data-cov]')].find(x => !x.disabled); if (r) { r.checked = true; r.dispatchEvent(new Event('change')); } return !!HSJ.ui.planCover; });
  log('cover', await pickCover()); log('lodge', await click('#btnLodge'));
  await adv(5, async () => { await ev(() => { if (!HSJ.S.projects.length) { HSJ.ui.planTab = 'insure'; HSJ.openSite('harrys-hill', 'plan'); } }); if (!(await ev(() => HSJ.ui.uw))) await click('#btnAlex'); await p.waitForSelector('[data-cov]:not([disabled])', { timeout: 30000 }).catch(() => {}); await pickCover(); log('lodge again', await click('#btnLodge')); }); log('ch5', await st());
  await adv(6, async () => { await ev(() => HSJ.flyHeli('lake')); await p.waitForTimeout(2500); await skip(); await ev(() => HSJ.setOverlay('fire')); await p.waitForTimeout(400); await ev(() => HSJ.openSite('kalkite-slopes')); await p.waitForTimeout(600); }); log('ch6', await st());
  await ev(() => HSJ.setOverlay(null));
  // construction stages are visible while the first project is built
  await run(150, () => HSJ.S.projects[0]?.stage === 'construction' && HSJ.S.projects[0].progress > 0.3); await ev(() => { const s = HSJ.S.projects[0]; HSJ.camPreset('site'); HSJ.ui.selSite = s.siteId; HSJ.camPreset('site'); }); await p.waitForTimeout(3000); await shot('c02_building'); log('building', await ev(() => HSJ.S.projects[0].progress));
  log('sold?', await run(720, () => (HSJ.S.campaign.flags.sold || 0) >= 1), await st()); await shot('c03_sold');
  await ev(() => HSJ.openSite('kalkite-slopes')); log('buyK', await click('#btnBuy')); await ev(() => { HSJ.ui.plan = null; HSJ.ui.planTab = 'design'; HSJ.openSite('kalkite-slopes', 'plan'); HSJ.ui.planTab = 'finance'; HSJ.render(); });
  // look for a design that clears Leila's 12% rule, as a player would in the planner
  log('bestK', await ev(() => { let best = null; for (const type of ['house', 'townhouse', 'chalet', 'apartments', 'lodge']) for (const units of [2, 4, 6, 8, 10, 14, 18, 24]) { HSJ.ui.plan.type = type; HSJ.ui.plan.units = units; HSJ.render(); const e = HSJ.ui.est, m = e?.margin; if (m != null && m >= 0.13 && (!best || e.equity < best.eq)) best = { type, units, m, eq: e.equity }; } HSJ.ui.plan.type = best.type; HSJ.ui.plan.units = best.units; HSJ.ui.planTab = 'design'; HSJ.render(); return best; }));
  await shot('c04_planner_views'); log('marginK', await ev(() => HSJ.ui.est.margin)); await ev(() => { HSJ.ui.planTab = 'insure'; HSJ.render(); }); await click('#btnAlex'); await p.waitForSelector('[data-cov]:not([disabled])', { timeout: 60000 }).catch(() => {});
  await ev(() => { const r = [...document.querySelectorAll('[data-cov]')].find(x => !x.disabled); if (r) { r.checked = true; r.dispatchEvent(new Event('change')); } }); log('lodgeK', await click('#btnLodge')); await p.waitForTimeout(300); await skip(); await p.waitForTimeout(300); await skip();
  log('after ch6', await st(), await ev(() => document.querySelector('#objt').innerText));
  // Act I closes when its milestones are met
  log('projects', await ev(() => HSJ.S.projects.length), await ev(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | ')));
  // if the bank said no, wait for cash and lodge again, as a player would
  const relodge = async () => { if (await ev(() => HSJ.S.projects.length >= 2 || HSJ.S.acc.dev.cash < 2.5e6)) return; await ev(() => HSJ.openSite('kalkite-slopes')); log('rebuy', await click('#btnBuy')); await ev(() => { HSJ.ui.planTab = 'insure'; HSJ.openSite('kalkite-slopes', 'plan'); }); await click('#btnAlex'); await p.waitForSelector('[data-cov]:not([disabled])', { timeout: 60000 }).catch(() => {}); await ev(() => { const r = document.querySelector('[data-cov]:not([disabled])'); if (r) { r.checked = true; r.dispatchEvent(new Event('change')); } }); log('relodge', await click('#btnLodge'), await ev(() => HSJ.S.projects.length)); await skip(); };
  for (let i = 0; i < 12 && await ev(() => HSJ.S.projects.length < 2); i++) { await run(60); await relodge(); }
  const actDone = await run(900, () => (HSJ.S.campaign.acts[1] || {}).done > 0 || HSJ.inScene && /complete/i.test(document.querySelector('#scene .kick')?.innerText || ''));
  log('act I done?', actDone, await st()); if (await ev(() => HSJ.inScene)) await shot('c05_act_summary');
  await clear(); await p.waitForTimeout(500); if (await ev(() => HSJ.inScene)) await shot('c06_act2_briefing'); await clear(); await skip(); log('act II', await st());
  log('scenes seen', scenes); scenes.length = 0;
  // save and load
  await ev(() => HSJ.saveGame('2')); const before = await st(); await ev(() => HSJ.loadText(localStorage.getItem('msv2-save-2'))); await p.waitForTimeout(800); const after = await st(); log('save/load', JSON.stringify(before) === JSON.stringify({ ...after, scene: before.scene }) ? 'identical' : ['differs', before, after]);
  // Act III and IV from a chapter jump
  await ev(() => HSJ.newGame({ mode: 'campaign', guide: 'nudge', chapter: 9 })); await p.waitForSelector('[data-amb="titan"]'); await click('[data-amb="titan"]'); await p.waitForTimeout(400); await click('[data-sclose2]'); await p.waitForTimeout(1500); await skip();
  log('fire', await run(240, () => HSJ.S.log.some(e => e.p === 'fire')), await st()); await clear(); await run(60); await clear(); log('claims', await click('#tClaims')); await p.waitForTimeout(500); await click('[data-mclose]'); await clear();
  log('to ch11', await run(900, () => HSJ.S.campaign.ch >= 11), await st(), scenes);
  await clear(); await skip(); log('route', await ev(() => HSJ.S.campaign.route), await st());
  await ev(() => { HSJ.openPanel('mutual'); }); log('found', await click('[data-act="found"]')); await p.waitForTimeout(300); await skip(); log(await st());
  log('errors', errs.length); await b.close();
})().catch(e => { log('FAIL', e.stack); process.exit(1); });

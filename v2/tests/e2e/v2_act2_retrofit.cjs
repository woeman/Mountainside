// Browser play-through of the parts the other campaign scripts jump over: Act II (chapters 7 and 8,
// rentals, winter, insuring everything held, the act's milestones) and the Act IV retrofit route
// (chapter 16: give to the regional fund, retrofit 300 homes, keep everything insured, then Act V).
// Run: node tests/e2e/v2_act2_retrofit.cjs   (headless Chromium, software WebGL)
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const LOG = path.join(__dirname, 'v2_act2_retrofit.log'); fs.writeFileSync(LOG, '');
const log = (...a) => { const t = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); fs.appendFileSync(LOG, t + '\n'); console.log(t); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.addInitScript(() => localStorage.setItem('msv2-settings', JSON.stringify({ quality: 'low', sound: 0, reduced: true, autosave: 1 })));
  const errs = []; p.on('console', m => { if (m.type() === 'error') { errs.push(m.text()); log('CONSOLE', m.text()); } }); p.on('pageerror', e => { errs.push(e.stack); log('PAGEERROR', e.stack); });
  p.setDefaultTimeout(180000);
  const shot = async n => { await p.screenshot({ path: path.join(OUT, n + '.png'), timeout: 240000 }); log('shot', n); };
  const ev = (f, a) => p.evaluate(f, a);
  const click = sel => ev(s => { const e = document.querySelector(s); if (!e) return 'missing ' + s; if (e.disabled) return 'disabled ' + s; e.click(); return 'ok'; }, sel);
  const st = () => ev(() => ({ ch: HSJ.S?.campaign.ch, step: HSJ.S?.campaign.step, wrap: HSJ.S?.campaign.wrap, date: HSJ.S.day, cash: Math.round(HSJ.S?.acc.dev.cash), scene: document.querySelector('#scene h1')?.innerText || null }));
  const tracker = () => ev(() => document.querySelector('#objt')?.innerText.replace(/\n+/g, ' | '));
  const toasts = () => ev(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '));
  const skip = async () => { for (let i = 0; i < 30; i++) { const on = await ev(() => document.querySelector('#dlg').classList.contains('on')); if (!on) return; await click('#dskip').then(r => r !== 'ok' && click('#dnext')); await p.waitForTimeout(150); } };
  const scenes = [];
  // close scenes; pick the route given when the Act IV board decision appears
  let route = 'mutual';
  const clear = async () => { for (let i = 0; i < 8; i++) { await skip(); const t = await ev(() => HSJ.inScene ? (document.querySelector('#scene .kick')?.innerText || '') + ' / ' + (document.querySelector('#scene h1')?.innerText || '') : null); if (!t) { if ((await click('[data-mclose]')) !== 'ok') return; continue; } scenes.push(t);
      if ((await click(`#scene [data-rt="${route}"]`)) === 'ok') continue; if ((await click('#scene [data-l="ok"]')) === 'ok') continue; if ((await click('#scene [data-sclose2]')) === 'ok') continue; if ((await click('#scene [data-sclose]')) === 'ok') continue; return; } };
  const run = async (days, until) => { for (let d = 0; d < days; d += 30) { await clear(); await ev(n => HSJ.runTo(n), 30); if (until && await ev(until)) return true; } return false; };
  const cover = async () => { await ev(() => { HSJ.ui.planTab = 'insure'; HSJ.render(); }); await click('#btnAlex'); await p.waitForSelector('[data-cov]:not([disabled])', { timeout: 90000 }).catch(() => {});
    return ev(() => { const r = [...document.querySelectorAll('[data-cov]')].find(x => !x.disabled); if (r) { r.checked = true; r.dispatchEvent(new Event('change')); } return !!HSJ.ui.planCover; }); };
  const plan = (site, o) => ev(([site, o]) => { HSJ.ui.plan = null; HSJ.ui.planTab = 'design'; HSJ.openSite(site, 'plan'); Object.assign(HSJ.ui.plan, o); HSJ.ui.planTab = 'finance'; HSJ.render(); const e = HSJ.ui.est; return { site, ...o, equity: Math.round(e.equity), margin: +e.margin.toFixed(3) }; }, [site, o]);
  const lodge = async (site, o) => { await ev(s => HSJ.openSite(s), site); if (await ev(s => !HSJ.S.sites[s].owned, site)) log('buy', site, await click('#btnBuy')); log('plan', await plan(site, o)); log('cover', await cover()); log('lodge', await click('#btnLodge')); await p.waitForTimeout(300); await skip(); log('toasts', await toasts()); };
  await p.goto('file://' + path.resolve(__dirname, '../../dist/index.html'));
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 240000 }); log('ready');

  // ---------------- Part 1: Act II from a chapter 7 start (PART=2 skips it)
  if (process.env.PART !== '2') {
  await ev(() => HSJ.newGame({ mode: 'campaign', guide: 'nudge', chapter: 7, seed: 5 })); await p.waitForSelector('[data-amb="community"]'); await click('[data-amb="community"]');
  await p.waitForSelector('[data-sclose2]'); await p.waitForTimeout(400); log('briefing', await ev(() => document.querySelector('#scene h1')?.innerText)); await click('[data-sclose2]'); await p.waitForTimeout(1500); await skip();
  log('start', await st()); log('tracker', await tracker()); await shot('a201_act2_tracker');
  // chapter 7: hold rentals on Mountainside's later stages
  await lodge('mountainside-2', { type: 'house', units: 6, tenure: 'rent', equityShare: 0.4 });
  log('projects', await ev(() => HSJ.S.projects.map(pr => [pr.siteId, pr.stage, pr.units.length, pr.plan.tenure])));
  log('ch7 hold?', await run(60, () => HSJ.S.campaign.step >= 1 || HSJ.S.campaign.ch >= 8), await st(), await tracker());
  log('ch8?', await run(420, () => HSJ.S.campaign.ch >= 8), await st(), await tracker());
  await skip(); log('ins panel', await click('#tIns')); await p.waitForTimeout(400); await shot('a202_ins_panel'); await click('[data-mclose]');
  // insure everything held, as the chapter asks
  const insure = () => ev(() => { const S = HSJ.S; HSJ.autoInsure(S.props.filter(p => p.owner === 'player' && p.status !== 'sold' && p.status !== 'construction' && !p.pol)); HSJ.after(); return [S.stats.myInsured, S.stats.myHeld]; });
  log('insure', await insure());
  // Act II wants three projects started and a tourism or worker property
  await lodge('cobbin-flats', { type: 'worker', units: 1, tenure: 'rent', equityShare: 0.4 });
  // the bank refuses a loss-making worker block, so pay for it from our own cash, as the toast suggests
  if (await ev(() => !HSJ.S.projects.some(pr => pr.siteId === 'cobbin-flats'))) await lodge('cobbin-flats', { type: 'worker', units: 1, tenure: 'rent', equityShare: 1 });
  for (let i = 0; i < 24 && !(await ev(() => (HSJ.S.campaign.acts[2] || {}).done > 0)); i++) {
    await run(60); await insure();
    if (await ev(() => HSJ.S.projects.length < 3 && HSJ.S.acc.dev.cash > 6e6)) await lodge('mountainside-2', { type: 'house', units: 12, tenure: 'sell', equityShare: 0.4 });
    if (i % 4 === 0) log('act II', await st(), await tracker());
  }
  log('act II done?', await ev(() => HSJ.S.campaign.acts[2]), await st(), await tracker());
  log('scenes', scenes); scenes.length = 0;
  }

  // ---------------- Part 2: the retrofit route from chapter 10
  route = 'retrofit';
  await ev(() => HSJ.newGame({ mode: 'campaign', guide: 'nudge', chapter: 10, seed: 9 })); await p.waitForSelector('[data-amb="resilience"]'); await click('[data-amb="resilience"]'); await p.waitForSelector('[data-sclose2]'); await p.waitForTimeout(400); await click('[data-sclose2]'); await p.waitForTimeout(1500); await skip();
  log('ch10', await st(), await tracker());
  await ev(() => HSJ.openPanel('claims')); await p.waitForTimeout(300); await click('[data-mclose]');
  log('to ch16', await run(400, () => HSJ.S.campaign.ch === 16 || HSJ.S.campaign.ch === 11), await st(), await tracker(), scenes);
  await clear(); await skip(); log('route', await ev(() => HSJ.S.campaign.route), await st(), await tracker()); await shot('a203_ch16_tracker');
  // step 1: the tracker says where to give; try the Board tab first as the text says, then Funding
  await click('#tHQ'); await p.waitForTimeout(600);
  const tabs = await ev(() => [...document.querySelectorAll('#scene [data-tab], #scene .tabs button')].map(b => b.innerText)); log('hq tabs', tabs);
  log('board tab', await ev(() => { const b = [...document.querySelectorAll('#scene button')].find(x => x.innerText.trim() === 'Board'); if (!b) return 'no tab'; b.click(); return 'ok'; })); await p.waitForTimeout(400);
  log('board says', await ev(() => (document.querySelector('#scene h3')?.innerText || '') + ' | ' + [...document.querySelectorAll('#scene [data-res]')].map(b => b.closest('.option').querySelector('b').innerText).join(', ')));
  log('pass community', await click('#scene [data-res="community"]')); await p.waitForTimeout(300);
  if (await ev(() => !(HSJ.S.policy?.contrib > 0))) { log('funding tab', await ev(() => { const b = [...document.querySelectorAll('#scene button')].find(x => x.innerText.trim() === 'Funding'); b?.click(); return !!b; })); await p.waitForTimeout(400); log('give', await click('#scene [data-give="1000000"]')); }
  await click('#scene [data-sclose]'); await p.waitForTimeout(400); await clear(); log('after fund', await st(), await tracker());
  // step 2: retrofit 300 homes from the Region panel
  for (let i = 0; i < 4 && await ev(() => (HSJ.S.retrofits || 0) < 300); i++) { await ev(() => HSJ.openPanel('region')); await p.waitForTimeout(300); log('retro', await click('[data-act="retro"]'), await toasts()); await click('[data-mclose]'); }
  log('retrofits', await ev(() => HSJ.S.retrofits), await st(), await tracker());
  await insure(); await run(60); await insure();
  log('act IV?', await run(900, () => (HSJ.S.campaign.acts[4] || {}).done > 0 || HSJ.S.campaign.ch === 14), await st(), await tracker());
  await clear(); log('act V', await st(), await tracker()); await shot('a204_act5_from_retrofit');
  log('scenes', scenes);
  log('errors', errs.length); await b.close();
})().catch(e => { log('FAIL', e.stack); process.exit(1); });

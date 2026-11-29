// Browser check of the Mutual balance change (28 Nov 2026): found the Mutual in chapter 11, the capacity row,
// capacity slider and Jon's pricing hint, Kristine's tower priced and bound, then chapter 13: the crisis, the
// new gap target in the tracker, and a second July binding. Run: node tests/e2e/v2_mutual.cjs
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const LOG = path.join(__dirname, 'v2_mutual.log'); fs.writeFileSync(LOG, '');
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
  const mc = async () => { await click('[data-act="run"]'); for (let i = 0; i < 240; i++) { await p.waitForTimeout(500); if (await ev(() => !HSJ.ui.mcBusy && !!HSJ.ui.mcRes)) return true; } return false; };
  const txt = sel => ev(s => document.querySelector(s)?.innerText || '', sel);
  await p.goto('file://' + path.resolve(__dirname, '../../dist/index.html'));
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 180000 });
  await ev(() => HSJ.newGame({ mode: 'campaign', guide: 'nudge', chapter: 11 })); await p.waitForSelector('[data-amb="titan"]'); await click('[data-amb="titan"]'); await p.waitForTimeout(400); await click('[data-sclose2]'); await p.waitForTimeout(1500); await clear();
  await ev(() => { HSJ.S.acc.dev.cash += 0; HSJ.openPanel('mutual'); }); log('found', await click('[data-act="found"]')); await p.waitForTimeout(300); await clear(); log(await st());
  await run(120); await clear();
  await ev(() => HSJ.openPanel('mutual', 'overview')); await p.waitForTimeout(300);
  const ov = await txt('#panel'); log('capacity row', (ov.match(/New customers[^\n]*\n?[^\n]*/) || ['missing'])[0].replace(/\s+/g, ' '));
  await ev(() => HSJ.openPanel('mutual', 'price')); await p.waitForTimeout(400); const pr = await txt('#panel');
  log('slider', /Capacity limit/.test(pr), 'jon hint', /reinsurance bill/.test(pr), 'preview', (pr.match(/Homes that would choose us[^\n]*\n?[^\n]*/) || ['missing'])[0].replace(/\s+/g, ' '));
  await shot('mu01_pricing');
  log('apply', await click('[data-act="apply"]'));
  log('to July', await run(400, () => HSJ.S.mutual?.rnPending || HSJ.S.campaign.ch >= 12), await st());
  await ev(() => HSJ.openPanel('mutual', 'reins')); await p.waitForTimeout(300); log('model', await mc()); log('rec', await click('[data-act="rec"]')); await p.waitForTimeout(500); log('model2', await mc());
  await shot('mu02_tower'); log('bind', await click('[data-act="bind"]')); await p.waitForTimeout(300);
  const m1 = await ev(() => { const m = HSJ.S.mutual; return { n: HSJ.S.stats.market.n.mutual, book: Math.round(m.book), solv: +m.solv.toFixed(2), reinsShare: +(m.reinsRatio || 0).toFixed(2), scrRatio: +(m.scrRatio || 0).toFixed(2) }; }); log('bound', m1);
  await clear(); await ev(() => HSJ.startChapter(13)); await p.waitForTimeout(800); await clear();
  log('ch13', await st(), 'target', await ev(() => HSJ.S.campaign.gapT), 'objective', (await txt('#objt')).replace(/\s+/g, ' ').slice(0, 200));
  await ev(() => HSJ.openPanel('mutual', 'overview')); await p.waitForTimeout(300); await shot('mu03_ch13_overview');
  log('to next July', await run(400, () => HSJ.S.mutual?.rnPending), await ev(() => ({ gap: +HSJ.S.stats.protectionGap.toFixed(3), n: HSJ.S.stats.market.n.mutual, full: HSJ.S.mutual.full })));
  await ev(() => HSJ.openPanel('mutual', 'reins')); await p.waitForTimeout(300); await mc(); await click('[data-act="rec"]'); await p.waitForTimeout(500); await mc(); log('bind2', await click('[data-act="bind"]'));
  log('after', await ev(() => ({ solv: +(HSJ.S.mutual.solv || 0).toFixed(2), gap: +HSJ.S.stats.protectionGap.toFixed(3), cap: Math.round(HSJ.S.acc.mutual.cash - HSJ.S.mutual.outstanding) })));
  log('est', await ev(() => HSJ.S.mutual && +(HSJ.S.campaign.ch) ), (await txt('#panel')).match(/Solvency forecast[^\n]*\n?[^\n]*/)?.[0]?.replace(/\s+/g, ' '));
  log('ch13 still open after binding', await ev(() => HSJ.S.campaign.ch === 13));
  log('save/load', await ev(() => { HSJ.saveGame('3'); HSJ.loadText(localStorage.getItem('msv2-save-3')); return HSJ.S.campaign.gapT; }), (await txt('#objt')).replace(/\s+/g, ' ').slice(0, 120));
  log('errors', errs.length); await b.close();
})().catch(e => { log('FAIL', e.stack); process.exit(1); });

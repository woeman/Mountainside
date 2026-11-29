// Browser play-through of the V2 vertical slice: menu, ambition, Act I briefing, tracker,
// Headquarters, the Chronicle, the annual review and board, a catastrophe loss report.
// Run: node tests/e2e/v2_slice.cjs   (headless Chromium, software WebGL)
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const shot = async (p, n) => { await p.screenshot({ path: path.join(OUT, n + '.png'), timeout: 120000 }); console.log('shot', n); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.addInitScript(() => localStorage.setItem('msv2-settings', JSON.stringify({ quality: 'low', sound: 0, reduced: true })));
  const errs = []; p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERROR ' + e.stack));
  p.setDefaultTimeout(60000);
  await p.goto('file://' + path.resolve(__dirname, '../../dist/index.html'));
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 180000 });
  const st = () => p.evaluate(() => ({ ch: HSJ.S?.campaign.ch, step: HSJ.S?.campaign.step, day: HSJ.S?.day, path: HSJ.S?.campaign.path, scene: HSJ.inScene, dlg: HSJ.inDlg, cash: Math.round(HSJ.S?.acc.dev.cash || 0) }));
  const skipDlg = async () => { for (let i = 0; i < 20; i++) { const on = await p.evaluate(() => document.querySelector('#dlg').classList.contains('on')); if (!on) return; const sk = await p.$('#dskip'); if (sk) await sk.click(); else await p.click('#dnext'); await p.waitForTimeout(250); } };
  const js = (f, a) => p.evaluate(f, a);
  await p.waitForTimeout(800); await shot(p, 'v01_menu');
  await js(() => document.querySelector('[data-m="new"]').click()); await js(() => document.querySelector('[data-gm="hand"]').click());
  await p.waitForTimeout(1800); await shot(p, 'v02_ambition'); console.log('ambition', await st());
  await js(() => document.querySelector('[data-amb="magnate"]').click()); await p.waitForTimeout(800); await shot(p, 'v03_briefing'); console.log('brief', await st());
  await js(() => document.querySelector('[data-sclose2]').click()); await p.waitForTimeout(1500); await shot(p, 'v04_ch1_dialogue'); await skipDlg(); await p.waitForTimeout(600);
  await shot(p, 'v05_tracker'); console.log('ch1', await st(), await js(() => document.querySelector('#objt').innerText.slice(0, 300)));
  // HQ
  await js(() => document.querySelector('#tHQ').click()); await p.waitForTimeout(700); await shot(p, 'v06_hq_portfolio');
  for (const t of ['funding', 'insurance', 'risk', 'board', 'ambition']) { await js(t => document.querySelector(`[data-stab="${t}"]`).click(), t); await p.waitForTimeout(300); }
  await shot(p, 'v07_hq_ambition'); await js(() => document.querySelector('[data-stab="board"]').click()); await p.waitForTimeout(300); await shot(p, 'v08_hq_board');
  await js(() => document.querySelector('#scene [data-sclose]').click()); await p.waitForTimeout(300);
  // play chapter 1 by the API: buy Mountainside Stage 1, then run a month for the Chronicle
  await js(() => { HSJ.openSite('harrys-hill'); }); await p.waitForTimeout(500); await js(() => document.querySelector('#btnBuy')?.click()); await p.waitForTimeout(600); await skipDlg(); await skipDlg();
  console.log('after buy', await st());
  await js(() => HSJ.runTo(31)); await p.waitForTimeout(600); await skipDlg();
  await js(() => HSJ.chronicle()); await p.waitForTimeout(600); await shot(p, 'v09_chronicle'); await js(() => document.querySelector('#scene [data-sclose]').click());
  // jump to January: annual review
  await js(() => { const S = HSJ.S; HSJ.runTo(360 - (S.day % 360) + 1); }); await p.waitForTimeout(2500); await skipDlg(); await p.waitForTimeout(2000);
  console.log('jan', await st(), await js(() => document.querySelector('#scene h1')?.innerText));
  await shot(p, 'v10_annual_review');
  if (await js(() => !!document.querySelector('[data-stab="board"]'))) { await js(() => document.querySelector('[data-stab="board"]').click()); await p.waitForTimeout(300); await shot(p, 'v11_board_vote');
    const r = await js(() => { const b = document.querySelector('[data-res="hold"]'); if (b) { b.click(); return true; } return false; }); console.log('resolution passed', r); }
  await js(() => document.querySelector('#scene [data-sclose]')?.click()); await p.waitForTimeout(400);
  // catastrophe: start at chapter 9 (scripted fire)
  await js(() => { HSJ.newGame({ mode: 'campaign', guide: 'nudge', chapter: 9 }); }); await p.waitForTimeout(1800);
  await js(() => document.querySelector('[data-amb="resilience"]')?.click()); await p.waitForTimeout(600); console.log('ch9 start', await st());
  await js(() => document.querySelector('[data-sclose2]')?.click()); await p.waitForTimeout(1200); await skipDlg();
  await js(() => { const S = HSJ.S; const ev = S.events.find(e => e.scripted); HSJ.runTo(Math.max(1, ev.day - S.day - 1)); }); await p.waitForTimeout(800); await shot(p, 'v12_fire_warning');
  await js(() => HSJ.runTo(4)); for (let i = 0; i < 40; i++) { await p.waitForTimeout(1000); if (await js(() => HSJ.inScene)) break; }
  await p.waitForTimeout(800); await shot(p, 'v13_loss_report'); console.log('loss', await js(() => document.querySelector('#scene h1')?.innerText));
  await js(() => document.querySelector('#scene [data-l="ok"]')?.click()); await p.waitForTimeout(800);
  // camera views menu and the light presets
  await js(() => document.querySelector('#tCam').click()); await p.waitForTimeout(300); await shot(p, 'v14_camera_menu');
  await js(() => { HSJ.setLight('dusk'); HSJ.camPreset('town'); document.querySelector('#ovmenu').classList.remove('on'); }); await p.waitForTimeout(3500); await shot(p, 'v15_dusk_town');
  console.log('ERRORS', errs.length); console.log(errs.slice(0, 20).join('\n'));
  await b.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

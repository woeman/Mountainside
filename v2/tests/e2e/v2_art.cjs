// Checks the art pack in the browser: painted portraits at every size and in every mood (mood shown as a tinted ring), and each event illustration on its own kind of loss report only.
// Run: NODE_PATH=<playwright> node tests/e2e/v2_art.cjs
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const LOG = path.join(__dirname, 'v2_art.log'); fs.writeFileSync(LOG, '');
const log = (...a) => { const t = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); fs.appendFileSync(LOG, t + '\n'); console.log(t); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await p.addInitScript(() => localStorage.setItem('msv2-settings', JSON.stringify({ quality: 'low', sound: 0, reduced: true, autosave: 0 })));
  const errs = []; p.on('console', m => { if (m.type() === 'error') { errs.push(m.text()); log('CONSOLE', m.text()); } }); p.on('pageerror', e => { errs.push(e.stack); log('PAGEERROR', e.stack); });
  p.setDefaultTimeout(180000);
  const shot = async (n, clip) => { await p.screenshot({ path: path.join(OUT, n + '.png'), timeout: 240000, clip }); log('shot', n); };
  const ev = (f, a) => p.evaluate(f, a);
  const click = sel => ev(s => { const e = document.querySelector(s); if (!e) return 'missing ' + s; e.click(); return 'ok'; }, sel);
  const skip = async () => { for (let i = 0; i < 30; i++) { const on = await ev(() => document.querySelector('#dlg').classList.contains('on')); if (!on) return; await click('#dskip').then(r => r !== 'ok' && click('#dnext')); await p.waitForTimeout(150); } };
  await p.goto('file://' + path.resolve(__dirname, '../../dist/index.html'));
  await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 240000 }); log('ready');
  // 1. portrait sheet at the sizes the game uses: dialogue 92, Rhys card 56, speech 48 and 40, board views 30, icons 22
  await ev(() => { const ids = ['harry', 'ollie', 'rhys', 'liam', 'chris', 'jon', 'roxanne', 'leila', 'ralph', 'tim', 'alex', 'kristine'], d = document.createElement('div'); d.id = 'artsheet';
    d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#f4efe6;padding:14px;overflow:auto;font:12px Inter,sans-serif;color:#222';
    d.innerHTML = ids.map(id => `<div style="display:flex;align-items:flex-end;gap:10px;margin-bottom:6px"><b style="width:70px">${id}</b>${[92, 56, 48, 30, 22].map(s => HSJ.test.face(id, 'neutral', s)).join('')}<span style="width:16px"></span>${HSJ.test.face(id, 'concerned', 56)}${HSJ.test.face(id, 'enthusiastic', 56)}</div>`).join('');
    document.body.appendChild(d); });
  await p.waitForTimeout(800); log('painted imgs', await ev(() => [...document.querySelectorAll('#artsheet img.painted')].filter(i => i.complete && i.naturalWidth > 0).length), 'procedural imgs (should be 0)', await ev(() => document.querySelectorAll('#artsheet img.pimg:not(.painted)').length));
  await shot('a01_portrait_sizes', { x: 0, y: 0, width: 620, height: 900 }); await ev(() => document.getElementById('artsheet').remove());
  // 2. a dialogue line with a painted portrait over the game, and a speech bubble in a document
  await click('[data-m="new"]'); await click('[data-gm="nudge"]'); await p.waitForSelector('[data-amb="magnate"]'); await click('[data-amb="magnate"]'); await p.waitForSelector('[data-sclose2]'); await p.waitForTimeout(400); await click('[data-sclose2]'); await p.waitForTimeout(1500);
  await shot('a02_dialogue_painted'); await skip();
  await ev(() => HSJ.dialogue([['leila', 'concerned', 'Same painting in every mood: a concerned line shows as an amber ring, not a different face.']], () => {})); await p.waitForTimeout(900); await shot('a03_dialogue_mood'); await skip();
  // 3. event reports: schedule real library events and let them strike
  const kinds = [['rain', 'flood'], ['rain', 'landslip'], ['hail', 'storm'], ['wind', 'storm']], seen = {};
  const cand = await ev(() => { const L = HSJ.ctx.lib, out = {}; for (const p of ['rain', 'hail', 'wind']) out[p] = L[p + 's'].map((e, i) => [i, e.s ?? e.sev ?? 0]).sort((a, b) => b[1] - a[1]).slice(0, 80).map(x => x[0]); return out; });
  for (const [peril, want] of kinds) { if (seen[want + peril]) continue;
    for (const idx of cand[peril]) {
      const r = await ev(([peril, idx]) => { const S = HSJ.S; S.events.push({ p: peril, lib: idx, day: S.day + 3, id: S.nextId++, state: 'scheduled' }); HSJ.runTo(6); return HSJ.inScene ? document.querySelector('#scene').innerText.slice(0, 160).replace(/\n/g, ' ') : null; }, [peril, idx]);
      await p.waitForTimeout(300); await skip();
      const info = await ev(() => { const s = document.querySelector('#scene'); if (!HSJ.inScene || !s) return null; const bg = getComputedStyle(s.querySelector('.sbg') || s).backgroundImage; return { kick: s.querySelector('.kick')?.innerText, title: s.querySelector('h1')?.innerText, note: s.querySelector('.artnote')?.innerText || null, art: (bg.match(/data:image\/webp/) ? 'webp' : 'none'), html: s.outerHTML.length }; });
      if (info && /ANNUAL REVIEW/i.test(info.kick || '')) { await click('#scene [data-sclose]'); await p.waitForTimeout(400); continue; }
      if (info) { const k = info.note && /lake road/.test(info.note) ? 'flood' : info.note && /left its mark/.test(info.note) ? 'landslip' : info.note && /ranges/.test(info.note) ? 'storm' : 'other'; log(peril, idx, k, info);
        if (!seen[k + peril]) { seen[k + peril] = 1; await shot(`a04_report_${peril}_${k}`); }
        await click('#scene [data-l="ok"]'); await p.waitForTimeout(500); await skip(); if (k === want) break; }
    } }
  log('reports seen', Object.keys(seen)); log('errors', errs.length); await b.close();
})().catch(e => { log('FAIL', e.stack); process.exit(1); });

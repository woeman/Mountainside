// Standalone the game has its own radio (Alpine Country); framed by a page that owns the OzBot radio it must use
// that one and configure no stations of its own. Also checks the goal banner and the weather chip are on screen.
//   node tests/e2e/polish_framed.cjs <web build folder>
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(process.argv[2] || 'dist/web');
const HOST = `<!doctype html><meta charset="utf-8"><title>hub stand-in</title><script type="module">import { OzUI } from './oz-ui.js';
OzUI.radio.configure({ hub: true, stations: [{ id: 'hubfm', name: 'Hub FM', tracks: [{ title: 'Hub track', src: 'assets/audio/music/title.mp3' }] }] }); window.hubReady = true;</script>
<iframe id="f" src="index.html?linked=1&mute=1" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`;
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/host.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(HOST); }
  const f = u === '/oz-ui.js' ? path.resolve(__dirname, '../../src/oz-ui.js') : path.join(root, u);
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.mp3') ? 'audio/mpeg' : 'application/octet-stream' }); r.end(d); }); });
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
(async () => {
  await new Promise(r => srv.listen(0, r)); const base = `http://127.0.0.1:${srv.address().port}`;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const init = () => localStorage.setItem('msv2-settings', JSON.stringify({ quality: 'low', sound: 0, reduced: true }));
  // standalone
  let p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(init);
  await p.goto(base + '/index.html?mute=1', { waitUntil: 'commit' }); await p.waitForFunction(() => window.HSJ && window.HSJ.ready, null, { timeout: 300000 });
  let s = await p.evaluate(() => { const U = HSJ.polish.OzUI; return { framed: U.framedByHub, stations: U.radio.stations.map(x => x.name), tracks: U.radio.stations[0]?.tracks.length, widget: !!document.querySelector('#ozradio .oz-radio'), own: HSJ.audio.radioOwnsMusic }; });
  ok(!s.framed && s.stations[0] === 'Alpine Country' && s.tracks === 5 && s.widget && s.own, 'standalone: Alpine Country with five tracks, widget mounted, generated chords off ' + JSON.stringify(s));
  const head = await p.evaluate(async () => { const t = HSJ.polish.OzUI.radio.stations[0].tracks; const rs = await Promise.all(t.map(x => fetch(x.src, { method: 'HEAD' }).then(r => r.status))); return rs; });
  ok(head.every(x => x === 200), 'every track is served beside the page ' + head.join(','));
  const vol = await p.evaluate(() => { HSJ.openSettings(); const mu = document.querySelector('#s_mu'), was = +mu.value; mu.value = 0.2; mu.dispatchEvent(new Event('input', { bubbles: true })); const v = HSJ.polish.OzUI.radio.volume; HSJ.closeModal(); return [was, v]; });
  ok(Math.abs(vol[1] - 0.2) < 1e-6, 'Settings: the Music slider shows and sets the radio volume ' + vol.join(' -> '));
  await p.evaluate(() => HSJ.newGame({ mode: 'sandbox', guide: 'mate' })); await p.waitForTimeout(4000);
  s = await p.evaluate(() => { document.querySelector('#dskip')?.click(); HSJ.runTo(3); return { goal: document.querySelector('#ozgoal .oz-goal__title')?.textContent, label: document.querySelector('#ozgoal .oz-goal__label')?.textContent, hidden: document.querySelector('#ozgoal').hidden, chip: document.querySelector('#wxChip')?.textContent, snow: HSJ.world.uSea.uSnow.value.y }; });
  ok(s.goal && /Jindabyne Score/.test(s.label) && /Summer/.test(s.chip) && /January/.test(s.chip), 'goal banner and season chip show ' + JSON.stringify(s));
  s = await p.evaluate(() => { HSJ.S.day = 200; HSJ.runTo(1); return { chip: document.querySelector('#wxChip')?.textContent, snowK: HSJ.world.uSea.uSnow.value.y, line: HSJ.world.uSea.uSnow.value.x }; });
  ok(/Winter/.test(s.chip) && /Ski season/i.test(s.chip) && s.snowK > 0.9 && s.line < 650 /* 800 in summer; about 380 in a normal July, up to about 550 in a thin snow year (the sandbox's year is random) */, 'July: winter chip, ski season, snow line down ' + JSON.stringify(s));
  ok(!errs.length, 'no page errors standalone ' + errs.slice(0, 3).join(' | ')); await p.close();
  // framed by a page that owns the radio
  p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs2 = []; p.on('pageerror', e => errs2.push(e.message)); await p.addInitScript(init);
  await p.goto(base + '/host.html', { waitUntil: 'commit' }); const fr = () => p.frames().find(f => /index\.html/.test(f.url()));
  await p.waitForFunction(() => document.querySelector('#f').contentWindow.HSJ?.ready, null, { timeout: 300000 });
  s = await fr().evaluate(() => { const U = HSJ.polish.OzUI; return { framed: U.framedByHub, same: U.radio === parent.OzUI.radio, stations: U.radio.stations.map(x => x.name), widget: document.querySelector('#ozradio .oz-radio__station')?.textContent, own: HSJ.audio.radioOwnsMusic, audioEls: document.querySelectorAll('audio').length }; });
  ok(s.framed && s.same && s.stations.join() === 'Hub FM' && s.own, 'framed: the widget is the hub radio, no stations of its own ' + JSON.stringify(s));
  ok(!errs2.length, 'no page errors framed ' + errs2.slice(0, 3).join(' | '));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });

const { chromium } = require('playwright'); const path = require('path');
(async () => { const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.addInitScript(() => localStorage.setItem('msv2-settings', JSON.stringify({ quality: 'low', sound: 0, reduced: true })));
  await p.goto('file://' + path.resolve(__dirname, '../../dist/index.html')); await p.waitForFunction(() => window.HSJ && HSJ.ready, null, { timeout: 180000 });
  await p.evaluate(() => HSJ.newGame({ mode: 'campaign', guide: 'mate', chapter: 6 })); await p.waitForTimeout(3000);
  console.log(await p.evaluate(async () => { document.querySelector('#dlg').classList.remove('on'); HSJ.inDlg = false; document.querySelectorAll('#scene [data-sclose],#scene [data-sclose2]').forEach(x => x.click());
    const S = HSJ.S; S.campaign.flags.sold = 1; HSJ.openSite('kalkite-slopes'); document.querySelector('#btnBuy')?.click();
    HSJ.ui.plan = null; HSJ.ui.planTab = 'design'; HSJ.openSite('kalkite-slopes', 'plan'); HSJ.ui.plan.type = 'apartments'; HSJ.ui.plan.units = 8; HSJ.ui.planTab = 'insure'; HSJ.render();
    document.querySelector('#btnAlex')?.click(); for (let i = 0; i < 100 && !document.querySelector('[data-cov]:not([disabled])'); i++) await new Promise(r => setTimeout(r, 300));
    const r = document.querySelector('[data-cov]:not([disabled])'); if (r) { r.checked = true; r.dispatchEvent(new Event('change')); }
    const btn = document.querySelector('#btnLodge'); const before = S.projects.length; btn?.click(); await new Promise(r => setTimeout(r, 500));
    return { cash: S.acc.dev.cash, cov: !!r, btn: btn && !btn.disabled, before, after: S.projects.length, est: HSJ.ui.est && { m: HSJ.ui.est.margin, eq: HSJ.ui.est.equity, tdc: HSJ.ui.est.tdc, debt: HSJ.ui.est.debt }, toasts: [...document.querySelectorAll('.toast')].map(t => t.innerText), step: S.campaign.step }; }));
  await b.close(); })();

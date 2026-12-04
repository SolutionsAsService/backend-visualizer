// Drives the workbench: opens each view on the sample, records console errors, saves screenshots.
const { chromium } = require('playwright'); const { spawn } = require('node:child_process'); const path = require('node:path'); const fs = require('node:fs');
(async () => {
  const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
  const srv = spawn('node', [path.join(__dirname, '../server/atlas.mjs'), 'serve', '--no-open', '--port', '4792', path.join(__dirname, '..')], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1500)); const b = await chromium.launch(); const res = [];
  for (const [name, vp, mob] of [['wide', { width: 1280, height: 800 }, false], ['phone', { width: 390, height: 844 }, true]]) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: mob, isMobile: mob }); const page = await ctx.newPage(); const errs = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); page.on('pageerror', (e) => errs.push('PAGEERR ' + String(e).slice(0, 200)));
    for (const v of ['overview', 'architecture', 'calls', 'api', 'data', 'dependencies', 'source', 'diagnostics']) {
      await page.goto(`http://127.0.0.1:4792/app/#/${v}?s=fastapi-template`); await page.waitForTimeout(v === 'overview' ? 1800 : 900);
      if (name === 'wide' && v === 'api') { await page.locator('tr.row').first().click().catch(() => {}); await page.waitForTimeout(400); }
      if (name === 'wide' && v === 'architecture') { await page.waitForTimeout(600); }
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, txt: document.body.innerText.length }));
      await page.screenshot({ path: `${out}/wb-${v}-${name}.png` }); res.push({ vp: name, v, ...m });
    }
    if (name === 'wide') { // drill: architecture -> component -> file
      await page.goto('http://127.0.0.1:4792/app/#/architecture?s=fastapi-template'); await page.waitForTimeout(1500);
      await page.locator('.gnode').first().dblclick().catch((e) => errs.push('dbl ' + e.message.slice(0, 80))); await page.waitForTimeout(1200);
      await page.screenshot({ path: `${out}/wb-arch-comp-wide.png` });
      await page.locator('.gnode').first().click().catch(() => {}); await page.waitForTimeout(900); await page.screenshot({ path: `${out}/wb-arch-sel-wide.png` });
    }
    res.push({ vp: name, errs }); await ctx.close();
  }
  await b.close(); srv.kill(); console.log(JSON.stringify(res));
})();

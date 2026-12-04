// Render the site at the two first-screen sizes, measure the landing graphic, save screenshots. usage: node scripts/shots.cjs <outdir> [path...]
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const path = require('node:path'); const fs = require('node:fs');
(async () => {
  const out = process.argv[2] || '/tmp/shots'; fs.mkdirSync(out, { recursive: true });
  const pages = process.argv.slice(3).length ? process.argv.slice(3) : ['/'];
  const srv = spawn('node', [path.join(__dirname, '../server/atlas.mjs'), 'serve', '--no-open', '--port', '4790', path.join(__dirname, '..')], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1500));
  const b = await chromium.launch(); const res = [];
  for (const [name, vp, mobile] of [['wide', { width: 1280, height: 800 }, false], ['phone', { width: 375, height: 812 }, true]]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile }); 
    for (const p of pages) {
      const page = await ctx.newPage(); const errs = [];
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', (e) => errs.push(String(e)));
      await page.goto('http://127.0.0.1:4790' + p, { waitUntil: 'load' }); await page.waitForTimeout(600);
      const slug = (p.replace(/[^a-z0-9]+/gi, '_') || 'home');
      await page.screenshot({ path: `${out}/${slug}-${name}.png` });
      const m = await page.evaluate(() => { const s = document.querySelector('svg.plate'); const r = s && s.getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, plate: r ? { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) } : null, vh: innerHeight }; });
      res.push({ page: p, vp: name, errs, ...m }); await page.close();
    }
    await ctx.close();
  }
  await b.close(); srv.kill(); console.log(JSON.stringify(res, null, 1));
})();

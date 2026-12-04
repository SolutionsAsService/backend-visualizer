// Renders PNG icons and the social card from the SVG mark and the live landing plate. usage: node scripts/make-icons.cjs
const { chromium } = require('playwright'); const { spawn } = require('node:child_process'); const path = require('node:path'); const fs = require('node:fs');
(async () => {
  const root = path.join(__dirname, '..'); const icons = path.join(root, 'web/public/icons');
  const svg = fs.readFileSync(path.join(icons, 'atlas.svg'), 'utf8');
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 512, height: 512 } }); const p = await ctx.newPage();
  for (const [name, size, pad] of [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['icon-maskable-512.png', 512, 0.18]]) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<body style="margin:0;background:#06121e;display:grid;place-items:center;height:100vh"><div style="width:${size * (1 - pad * 2)}px;height:${size * (1 - pad * 2)}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body>`);
    await p.screenshot({ path: path.join(icons, name) });
  }
  const srv = spawn('node', [path.join(root, 'server/atlas.mjs'), 'serve', '--no-open', '--port', '4793', root], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1500));
  const c2 = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }); const q = await c2.newPage();
  await q.goto('http://127.0.0.1:4793/'); await q.waitForSelector('svg.plate'); await q.waitForTimeout(600);
  const box = await q.locator('svg.plate').boundingBox();
  await q.setViewportSize({ width: 1200, height: 630 });
  await q.addStyleTag({ content: '.nav,.hero-head,.plate-cap,.band,.foot{display:none!important}body{min-height:630px}.hero{padding:16px 0!important}.wrap{max-width:1200px!important}' });
  await q.waitForTimeout(300); await q.screenshot({ path: path.join(icons, 'og.png'), clip: { x: 0, y: 0, width: 1200, height: 630 } });
  srv.kill(); await b.close(); console.log('icons written', box && Math.round(box.height));
})();

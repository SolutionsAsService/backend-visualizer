// End-to-end: local-host mode, browser folder mode, ZIP mode, GitHub-URL error path. Uses the built site served by atlas itself.
const { chromium } = require('playwright'); const { spawn, execFileSync } = require('node:child_process'); const path = require('node:path'); const fs = require('node:fs'); const os = require('node:os');
const root = path.join(__dirname, '..'); const sample = path.join(root, '.samples');
const results = []; const ok = (n, c, d = '') => { results.push({ n, ok: !!c, d }); console.log((c ? 'PASS ' : 'FAIL ') + n + (d ? ' :: ' + d : '')); };
(async () => {
  const srv = spawn('node', [path.join(root, 'server/atlas.mjs'), 'serve', '--no-open', '--port', '4794', sample], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1500));
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error' && !/404|403/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  // 1. local host
  await p.goto('http://127.0.0.1:4794/app/'); await p.waitForSelector('.rcard');
  ok('local host lists the repository', (await p.locator('.rcard').first().innerText()).includes('full-stack-fastapi-template'));
  await p.locator('.rcard').first().click(); await p.waitForSelector('.grid .stat', { timeout: 30000 });
  const stats = await p.locator('.grid .stat').allInnerTexts(); ok('local analysis shows stats', stats.some((s) => /157/.test(s)), stats.slice(0, 2).join('|').replace(/\n/g, ' '));
  ok('badge says local host', (await p.locator('.badge.local').count()) === 1);
  await p.goto('http://127.0.0.1:4794/app/#/source?f=backend/app/main.py&l=1'); await p.waitForSelector('.code .ln', { timeout: 15000 });
  ok('source served by local host', (await p.locator('.code .ln').count()) > 5);
  const hl = await p.locator('.code .ln .hljs-keyword').count(); ok('syntax highlighting present', hl > 0, String(hl));
  // path traversal refused
  const r = await p.evaluate(async () => { const repos = await (await fetch('/api/repos')).json(); const x = await fetch(`/api/file?id=${repos[0].id}&path=../../../etc/passwd`); return x.status; }); ok('traversal refused (403)', r === 403, String(r));
  // 2. browser folder mode
  const p2 = await ctx.newPage(); p2.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await p2.goto('http://127.0.0.1:4794/app/'); await p2.waitForSelector('.dropzone');
  await p2.setInputFiles('input[webkitdirectory]', path.join(root, 'core')); await p2.waitForSelector('.grid .stat', { timeout: 60000 });
  const t2 = await p2.locator('.grid .stat').allInnerTexts(); ok('browser folder analysis (core/)', t2.length > 5 && (await p2.locator('.badge.browser').count()) === 1, t2.slice(0, 3).join('|').replace(/\n/g, ' '));
  await p2.goto('http://127.0.0.1:4794/app/#/architecture'); await p2.waitForTimeout(1500); ok('architecture draws nodes from folder analysis', (await p2.locator('.gnode').count()) > 0, String(await p2.locator('.gnode').count()));
  // 3. ZIP mode
  const zip = path.join(os.tmpdir(), 'atlas-e2e.zip'); try { fs.unlinkSync(zip); } catch {} execFileSync('python3', ['-c', `import shutil;shutil.make_archive('${zip.replace(/\.zip$/, '')}','zip','${path.join(sample, 'full-stack-fastapi-template/backend')}')`]);
  const p3 = await ctx.newPage(); p3.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await p3.goto('http://127.0.0.1:4794/app/'); await p3.waitForSelector('.dropzone'); await p3.setInputFiles('input[type=file][accept]', zip); await p3.waitForSelector('.grid .stat', { timeout: 60000 });
  await p3.goto('http://127.0.0.1:4794/app/#/api'); await p3.waitForTimeout(800);
  const rows = await p3.locator('table.t tr.row').count(); ok('zip analysis finds routes in a ZIP', rows > 10, rows + ' routes');
  // 4. bad GitHub input gives a readable error, not a crash
  const p4 = await ctx.newPage(); await p4.goto('http://127.0.0.1:4794/app/'); await p4.waitForSelector('#ghurl'); await p4.fill('#ghurl', 'https://example.com/not-github'); await p4.press('#ghurl', 'Enter'); await p4.waitForSelector('.err', { timeout: 8000 });
  ok('bad GitHub URL shows an error', /GitHub URL/.test(await p4.locator('.err').innerText()));
  // 4b. anatomy and trace on a bundled example: many function nodes, and an ordered call trace with source beside it
  const p6 = await ctx.newPage(); p6.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await p6.goto('http://127.0.0.1:4794/app/#/anatomy?s=fastapi-template'); await p6.waitForSelector('.gnode', { timeout: 30000 }); await p6.waitForTimeout(800);
  const gn = await p6.locator('.gnode').count(); ok('anatomy draws a dense function graph', gn >= 150, gn + ' nodes');
  await p6.goto('http://127.0.0.1:4794/app/#/trace?s=fastapi-template'); await p6.waitForSelector('.step', { timeout: 15000 });
  const st = await p6.locator('.step').count(); ok('trace lists ordered call steps', st >= 3, st + ' steps');
  ok('trace shows source beside the step', (await p6.locator('.specimen .code, .specimen .empty, .specimen p').count()) > 0);
  // 5. download from the page
  const p5 = await ctx.newPage(); await p5.goto('http://127.0.0.1:4794/download/'); await p5.waitForSelector('a.btn[download]');
  const [dl] = await Promise.all([p5.waitForEvent('download'), p5.click('a.btn[download]')]); const f = await dl.path(); ok('download link serves the zip', fs.statSync(f).size > 1_000_000, fs.statSync(f).size + ' bytes');
  ok('no uncaught page errors', errs.length === 0, errs.join(' || '));
  await b.close(); srv.kill(); const bad = results.filter((x) => !x.ok); console.log(bad.length ? `${bad.length} FAILED` : 'ALL PASSED'); process.exit(bad.length ? 1 : 0);
})();

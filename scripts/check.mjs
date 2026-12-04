// Deploy-shape check: Shadw/Vercel files exist and agree; hero figures match a fresh read of the data.
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'); const bad = [];
const j = (p) => { try { return JSON.parse(fs.readFileSync(path.join(root, p), 'utf8')); } catch (e) { bad.push(`${p}: ${e.message}`); return {}; } };
const v = j('vercel.json'), sv = j('site/vercel.json'), f = j('fluid.json');
if (v.framework !== null || v.installCommand !== '' || v.buildCommand !== '' || v.cleanUrls !== true || v.fluid !== true) bad.push('vercel.json: framework/commands/cleanUrls/fluid');
if (v.outputDirectory !== 'site') bad.push('vercel.json outputDirectory must be site');
if (sv.outputDirectory !== '.') bad.push('site/vercel.json outputDirectory must be .');
if (f.static_dir !== 'site' || f.project !== 'backend-visualizer') bad.push('fluid.json project/static_dir');
if (JSON.stringify(f.routes) !== JSON.stringify([{ pattern: '/', target: 'static' }])) bad.push('fluid.json routes must be [{pattern:"/",target:"static"}]');
if (!fs.existsSync(path.join(root, 'index.html'))) bad.push('root index.html missing');
const ig = fs.existsSync(path.join(root, '.vercelignore')) ? fs.readFileSync(path.join(root, '.vercelignore'), 'utf8').split('\n').filter(Boolean) : (bad.push('.vercelignore missing'), []);
for (const l of ig) if (!l.startsWith('/')) bad.push(`.vercelignore entry not root-anchored: ${l}`);
for (const p of ['site/index.html', 'site/app/index.html', 'site/download/index.html', 'site/docs/index.html', 'site/download/atlas-0.1.0.zip']) if (!fs.existsSync(path.join(root, p))) bad.push(`missing ${p}`);
const html = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
if (!html.includes('https://backend-visualizer.shadw.app/') || !/og:image" content="https:\/\/backend-visualizer\.shadw\.app\//.test(html)) bad.push('og:image/url not absolute on the shadw.app address');
const dist = j('site/data/dist.json'); const zs = fs.statSync(path.join(root, 'site', dist.file || 'x')).size; if (zs !== dist.bytes) bad.push('dist.json bytes disagree with zip');
const hero = j('web/public/data/hero.json'), s = j('web/public/data/fastapi-template.json');
const m = s.model || s; if (hero.routes && m.endpoints && hero.routes.total !== m.endpoints.length) bad.push(`hero routes ${hero.routes.total} != model ${m.endpoints.length}`);
if (hero.scan && hero.pulse) { if (hero.pulse.functions !== hero.scan.total) bad.push('hero pulse and scan disagree on function count'); if (hero.scan.edges > (m.stats ? m.stats.callEdges : 1e9)) bad.push('hero scan edges exceed model call edges'); }
if (bad.length) { console.error('CHECK FAILED\n- ' + bad.join('\n- ')); process.exit(1); } console.log('check ok');

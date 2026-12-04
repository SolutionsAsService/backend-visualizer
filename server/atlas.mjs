#!/usr/bin/env node
// ATLAS local host. `atlas serve [dir ...]` lists the repositories under the folders you name and serves the workbench.
//   atlas serve ~/code            browse every repository under ~/code
//   atlas analyze ./repo -o x.json   write the analysis model as JSON
// Security: binds 127.0.0.1 by default, only reads inside the named roots, never follows symlinks out, never runs repo code.
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync, statSync, realpathSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { analyzeDir } from '../core/node.js';
import { redact } from '../core/walk.js';

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const VERSION = JSON.parse(await fs.readFile(path.join(ROOT, 'package.json'), 'utf8')).version;
const SITE = [path.join(ROOT, 'site'), path.join(ROOT, 'web-dist')].find(existsSync) || path.join(ROOT, 'site');

const WASM = [path.join(ROOT, 'wasm'), path.join(SITE, 'wasm')].find(existsSync);
const args = process.argv.slice(2);
const cmd = ['serve', 'analyze', 'help', '--help', '-h', 'version', '--version'].includes(args[0]) ? args.shift() : 'serve';
const opt = { port: 4777, host: '127.0.0.1', open: true, out: null, token: null };
const roots = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--port' || a === '-p') opt.port = +args[++i];
  else if (a === '--host') opt.host = args[++i];
  else if (a === '--no-open') opt.open = false;
  else if (a === '-o' || a === '--out') opt.out = args[++i];
  else if (a.startsWith('-')) { console.error('unknown option ' + a); process.exit(2); }
  else roots.push(path.resolve(a.replace(/^~(?=$|\/)/, os.homedir())));
}

if (cmd === 'help' || cmd === '--help' || cmd === '-h') {
  console.log(`ATLAS ${VERSION}: self-hosted codebase intelligence

  atlas serve [dir ...] [--port 4777] [--host 127.0.0.1] [--no-open]
      Serve the workbench and list the repositories found under each dir (default: current folder).
  atlas analyze <dir> [-o model.json]
      Analyse one repository and write the model (stdout when -o is omitted).
  Nothing in a repository is ever executed. The server reads only inside the folders you name.`);
  process.exit(0);
}
if (cmd === 'version' || cmd === '--version') { console.log(VERSION); process.exit(0); }

if (cmd === 'analyze') {
  if (!roots[0]) { console.error('usage: atlas analyze <dir> [-o file]'); process.exit(2); }
  const m = await analyzeDir(roots[0]);
  const json = JSON.stringify(m);
  if (opt.out) { await fs.writeFile(opt.out, json); console.error(`wrote ${opt.out} (${m.stats.files} files, ${m.stats.functions} functions, ${m.stats.ms} ms)`); } else process.stdout.write(json);
  process.exit(0);
}

// ---------------------------------------------------------------------------------------------------------------
if (!roots.length) roots.push(process.cwd());
const realRoots = roots.map((r) => { try { return realpathSync(r); } catch { console.error('no such folder: ' + r); process.exit(2); } });
const loopback = ['127.0.0.1', 'localhost', '::1'].includes(opt.host);
if (!loopback) opt.token = crypto.randomBytes(18).toString('base64url');

const inside = (p) => { try { const rp = realpathSync(p); return realRoots.some((r) => rp === r || rp.startsWith(r + path.sep)); } catch { return false; } };
const CACHE = path.join(os.homedir(), '.atlas', 'cache'); await fs.mkdir(CACHE, { recursive: true });

async function git(dir, ...a) { try { return (await run('git', ['-C', dir, ...a], { timeout: 8000, maxBuffer: 4_000_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } })).stdout.trim(); } catch { return null; } }

async function findRepos() {
  const found = [];
  async function scan(dir, depth) {
    let ents; try { ents = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    const names = new Set(ents.map((e) => e.name));
    const isGit = names.has('.git'); const isProject = ['package.json', 'pyproject.toml', 'go.mod', 'Cargo.toml', 'pom.xml', 'requirements.txt', 'composer.json', 'Gemfile'].some((m) => names.has(m));
    if (isGit || (isProject && depth === 0)) { found.push(dir); if (isGit) return; }
    if (depth >= 3) return;
    for (const e of ents) if (e.isDirectory() && !e.isSymbolicLink() && !e.name.startsWith('.') && !['node_modules', 'target', 'dist', 'build', 'vendor', '__pycache__'].includes(e.name)) await scan(path.join(dir, e.name), depth + 1);
  }
  for (const r of realRoots) await scan(r, 0);
  const out = [];
  for (const d of [...new Set(found)]) {
    const rec = { id: crypto.createHash('sha1').update(d).digest('hex').slice(0, 12), name: path.basename(d), path: d };
    if (existsSync(path.join(d, '.git'))) { rec.branch = await git(d, 'rev-parse', '--abbrev-ref', 'HEAD'); rec.commit = await git(d, 'rev-parse', '--short', 'HEAD'); rec.last = await git(d, 'log', '-1', '--format=%cI'); rec.dirty = !!(await git(d, 'status', '--porcelain')); }
    out.push(rec);
  }
  return out;
}

let repoCache = null;
async function repos() { return (repoCache ||= await findRepos()); }
async function repoById(id) { return (await repos()).find((r) => r.id === id); }

async function modelFor(repo) {
  const stamp = repo.commit ? `${repo.commit}${repo.dirty ? '-dirty-' + Date.now() : ''}` : String(Date.now());
  const cf = path.join(CACHE, `${repo.id}-${stamp}.json`);
  if (!repo.dirty && repo.commit && existsSync(cf)) return JSON.parse(await fs.readFile(cf, 'utf8'));
  const m = await analyzeDir(repo.path, { name: repo.name, meta: { branch: repo.branch, commit: repo.commit, lastCommit: repo.last, source: 'local', description: null } });
  if (!repo.dirty && repo.commit) fs.writeFile(cf, JSON.stringify(m)).catch(() => {});
  return m;
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.zip': 'application/zip', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };
const SECRET = /(AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{36,}|xox[baprs]-[A-Za-z0-9-]{10,}|sk_live_[0-9a-zA-Z]{20,}|sk-[A-Za-z0-9_-]{32,}|AIza[0-9A-Za-z_-]{35})/g;
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const host = (req.headers.host || '').replace(/:\d+$/, '');
    if (loopback && !['127.0.0.1', 'localhost', '[::1]'].includes(host)) return send(res, 403, { error: 'bad host' }); // DNS-rebinding guard
    if (opt.token) {
      const cookie = /atlas_token=([^;]+)/.exec(req.headers.cookie || '')?.[1];
      if (url.searchParams.get('token') === opt.token) { res.setHeader('set-cookie', `atlas_token=${opt.token}; HttpOnly; SameSite=Strict; Path=/`); }
      else if (cookie !== opt.token) return send(res, 401, { error: 'token required: open the URL printed by atlas' });
    }
    const p = url.pathname;
    if (p === '/api/ping') return send(res, 200, { atlas: true, version: VERSION, roots: realRoots.map((r) => path.basename(r)) });
    if (p === '/api/repos') { repoCache = url.searchParams.get('refresh') ? null : repoCache; return send(res, 200, (await repos()).map(({ path: _p, ...r }) => r)); }
    if (p === '/api/analyze') {
      const repo = await repoById(url.searchParams.get('id')); if (!repo) return send(res, 404, { error: 'unknown repository' });
      return send(res, 200, await modelFor(repo));
    }
    if (p === '/api/file') {
      const repo = await repoById(url.searchParams.get('id')); const rel = url.searchParams.get('path') || '';
      if (!repo || rel.includes('\0')) return send(res, 404, { error: 'unknown' });
      const abs = path.resolve(repo.path, rel); if (!abs.startsWith(repo.path + path.sep) || !inside(abs)) return send(res, 403, { error: 'outside repository' });
      const st = statSync(abs); if (!st.isFile() || st.size > 2_000_000) return send(res, 413, { error: 'not a readable file' });
      return send(res, 200, (await fs.readFile(abs, 'utf8')).replace(SECRET, (m) => redact(m)), 'text/plain; charset=utf-8');
    }
    if (p === '/api/history') {
      const repo = await repoById(url.searchParams.get('id')); const rel = url.searchParams.get('path') || '';
      if (!repo) return send(res, 404, { error: 'unknown' });
      const abs = path.resolve(repo.path, rel); if (!abs.startsWith(repo.path + path.sep) || !inside(abs)) return send(res, 403, { error: 'outside repository' });
      const out = await git(repo.path, 'log', '-n', '25', '--follow', '--format=%h%x09%an%x09%cI%x09%s', '--', rel);
      return send(res, 200, (out || '').split('\n').filter(Boolean).map((l) => { const [hash, author, date, subject] = l.split('\t'); return { hash, author, date, subject }; }));
    }
    // static site (clean URLs: /app -> /app/index.html)
    let rel = decodeURIComponent(p); if (rel.endsWith('/')) rel += 'index.html';
    let abs = path.join(SITE, rel); if (!abs.startsWith(SITE)) return send(res, 403, 'forbidden', 'text/plain');
    if (rel.startsWith('/wasm/') && WASM) { abs = path.join(WASM, rel.slice(6)); if (!abs.startsWith(WASM)) return send(res, 403, 'forbidden', 'text/plain'); }
    if (!existsSync(abs) && existsSync(abs + '.html')) abs += '.html';
    else if (existsSync(abs) && statSync(abs).isDirectory()) abs = path.join(abs, 'index.html');
    if (!existsSync(abs)) return send(res, 404, 'not found', 'text/plain');
    res.writeHead(200, { 'content-type': MIME[path.extname(abs)] || 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' });
    res.end(await fs.readFile(abs));
  } catch (e) { send(res, 500, { error: String(e.message || e) }); }
});

server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `port ${opt.port} is in use: try --port ${opt.port + 1}` : e.message); process.exit(1); });
server.listen(opt.port, opt.host, async () => {
  const base = `http://${opt.host === '0.0.0.0' ? 'localhost' : opt.host}:${opt.port}/app/${opt.token ? `?token=${opt.token}` : ''}`;
  const n = (await repos()).length;
  console.log(`\n  ATLAS ${VERSION}\n  serving ${n} repositor${n === 1 ? 'y' : 'ies'} found under:\n${realRoots.map((r) => '    ' + r).join('\n')}\n\n  open  ${base}\n  Ctrl-C to stop. Analysis reads files only; nothing in a repository is executed.\n`);
  if (opt.open) { const o = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open'; execFile(o, process.platform === 'win32' ? ['/c', 'start', '', base] : [base], () => {}); }
});

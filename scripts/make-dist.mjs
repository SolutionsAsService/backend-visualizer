// Packages the downloadable local host: atlas-<version>.zip. Pure JS plus wasm, so one archive serves every OS (needs Node 20+).
// Contents: server/, core/, site/ (the built workbench), wasm/ (grammars), node_modules/web-tree-sitter (vendored), launchers, Docker files.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { zipSync } from 'fflate';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const V = pkg.version; const top = `atlas-${V}`;
const files = {};
const add = (rel, data, mode = 0o644) => { files[`${top}/${rel}`] = [typeof data === 'string' ? new TextEncoder().encode(data) : data, { os: 3, attrs: ((0o100000 | mode) << 16) >>> 0, level: 9 }]; };
function addDir(src, dest, skip = () => false) {
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const p = path.join(src, e.name), r = `${dest}/${e.name}`;
    if (skip(r)) continue;
    if (e.isDirectory()) addDir(p, r, skip); else add(r, fs.readFileSync(p), e.name.endsWith('.mjs') && dest === 'server' ? 0o755 : 0o644);
  }
}
addDir(path.join(ROOT, 'server'), 'server');
addDir(path.join(ROOT, 'core'), 'core', (r) => r.includes('/test'));
addDir(path.join(ROOT, 'site'), 'site', (r) => r === 'site/download' || r === 'site/data/dist.json' || r.startsWith('site/wasm'));
// grammars live once, at wasm/ (the server reads ../wasm; the site's copies under site/wasm are served by the same files)
addDir(path.join(ROOT, 'site/wasm'), 'wasm');
for (const f of ['package.json', 'LICENSE', 'tree-sitter.js', 'tree-sitter.wasm']) { const p = path.join(ROOT, 'node_modules/web-tree-sitter', f); if (fs.existsSync(p)) add(`node_modules/web-tree-sitter/${f}`, fs.readFileSync(p)); }
add('package.json', JSON.stringify({ name: 'atlas', version: V, type: 'module', private: true, bin: { atlas: 'server/atlas.mjs' }, engines: { node: '>=20' }, dependencies: { 'web-tree-sitter': pkg.dependencies['web-tree-sitter'] } }, null, 2) + '\n');
add('atlas', '#!/bin/sh\n# ATLAS launcher (macOS, Linux). Usage: ./atlas serve ~/code\nDIR="$(cd "$(dirname "$0")" && pwd)"\nexec node "$DIR/server/atlas.mjs" "$@"\n', 0o755);
add('atlas.cmd', '@echo off\r\nrem ATLAS launcher (Windows). Usage: atlas.cmd serve %USERPROFILE%\\code\r\nnode "%~dp0server\\atlas.mjs" %*\r\n');
add('Dockerfile', fs.readFileSync(path.join(ROOT, 'Dockerfile')));
add('compose.yml', fs.readFileSync(path.join(ROOT, 'compose.yml')));
add('README.txt', `ATLAS ${V}: self-hosted codebase intelligence\n\nNeeds Node 20 or newer (tested on 22). Nothing to install.\n\n  ./atlas serve ~/code      list and explore every repository under ~/code (macOS, Linux)\n  atlas.cmd serve %USERPROFILE%\\code   (Windows)\n  ./atlas analyze ./repo -o model.json\n\nThe host listens on 127.0.0.1:4777, reads files only inside the folders you name, and never runs repository code.\nDocs: site/docs/index.html (or /docs/ once it is running). Docker: docker compose up -d\n`);
const zip = Buffer.from(zipSync(files));
const out = path.join(ROOT, 'site/download'); fs.mkdirSync(out, { recursive: true });
const name = `atlas-${V}.zip`; fs.writeFileSync(path.join(out, name), zip);
const sha = crypto.createHash('sha256').update(zip).digest('hex');
fs.mkdirSync(path.join(ROOT, 'site/data'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'site/data/dist.json'), JSON.stringify({ version: V, file: `/download/${name}`, bytes: zip.length, sha256: sha }, null, 1));
console.log(`${name}: ${zip.length} bytes, ${Object.keys(files).length} entries, sha256 ${sha.slice(0, 16)}…`);

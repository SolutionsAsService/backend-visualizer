// Node-side adapter: read a directory safely, build a Tree-sitter parser factory, run analysis.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Parser, Language } from 'web-tree-sitter';
import { langOf, SKIP_DIRS, LIMITS, GRAMMAR, MANIFESTS } from './langs.js';
import { analyze } from './analyze.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let ready = null;
export function wasmDir() {
  for (const p of [path.join(here, '..', 'wasm'), path.join(here, '..', 'node_modules', 'tree-sitter-wasms', 'out')]) { try { if (fsSyncExists(p)) return p; } catch { /* next */ } }
  throw new Error('grammar wasm directory not found');
}
import { existsSync as fsSyncExists } from 'node:fs';

export function makeParserFactory() {
  const langs = new Map(); const parsers = new Map();
  ready ||= Parser.init();
  return async (lang) => {
    await ready;
    const g = GRAMMAR[lang]; if (!g) throw new Error('no grammar for ' + lang);
    if (parsers.has(g)) return parsers.get(g);
    const L = await Language.load(path.join(wasmDir(), `tree-sitter-${g}.wasm`));
    langs.set(g, L); const p = new Parser(); p.setLanguage(L); parsers.set(g, p); return p;
  };
}

// Walk a directory. Symlinks are never followed; files over the size cap are listed but not read.
export async function readTree(root, { onSkip, extraSkip } = {}) {
  const files = []; let total = 0;
  const base = path.resolve(root);
  async function walk(dir, rel) {
    let ents; try { ents = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    ents.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of ents) {
      if (e.isSymbolicLink()) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (SKIP_DIRS.has(e.name) || (extraSkip && extraSkip.has(r))) continue; await walk(path.join(dir, e.name), r); continue; }
      if (!e.isFile()) continue;
      const isSrc = langOf(r) || MANIFESTS.has(e.name) || /^\.env(\.|$)/.test(e.name);
      if (!isSrc) continue;
      if (files.length >= LIMITS.maxFiles) { onSkip?.('file limit'); return; }
      const st = await fs.stat(path.join(dir, e.name));
      if (st.size > LIMITS.maxFileBytes || total + st.size > LIMITS.maxTotalBytes) { files.push({ path: r, size: st.size, text: null }); continue; }
      total += st.size;
      const buf = await fs.readFile(path.join(dir, e.name));
      if (buf.includes(0)) { files.push({ path: r, size: st.size, text: null }); continue; }
      files.push({ path: r, size: st.size, text: buf.toString('utf8') });
    }
  }
  await walk(base, '');
  return files;
}

export async function analyzeDir(dir, { name, meta, onProgress, extraSkip, keepFiles } = {}) {
  const files = await readTree(dir, { extraSkip });
  const model = await analyze({ name: name || path.basename(path.resolve(dir)), files, getParser: makeParserFactory(), meta, onProgress });
  if (keepFiles) model._files = files;
  return model;
}

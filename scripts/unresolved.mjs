// dev aid: list import specs that did not resolve (usage: node scripts/unresolved.mjs <dir>)
import { readTree, makeParserFactory } from '../core/node.js';
import { extractFile } from '../core/walk.js';
import { makeResolver } from '../core/resolve.js';
import { parseManifest } from '../core/manifests.js';
import { langOf } from '../core/langs.js';
const files = await readTree(process.argv[2]); const set = new Set(files.map((f) => f.path));
const mans = files.filter((f) => /(package\.json|Cargo\.toml|go\.mod)$/.test(f.path) && f.text).map((f) => parseManifest(f.path, f.text)).filter(Boolean);
const res = makeResolver(set, mans); const gp = makeParserFactory(); const bad = new Map();
for (const f of files) { const l = langOf(f.path); if (!l || !f.text) continue; let ex; try { ex = await extractFile({ text: f.text, lang: l, getParser: gp }); } catch { continue; } for (const im of ex.imports) { const r = res(l, f.path, im.spec); if (!r.files.length && !r.ext && !r.builtin) { const k = im.spec; bad.set(k, (bad.get(k) || 0) + 1); } } }
console.log([...bad].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${v}\t${k}`).join('\n'));

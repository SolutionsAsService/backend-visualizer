// Build-time data for the site: two real analyses (a public backend and ATLAS itself) and the figures the landing plate prints.
// Every number on the landing page comes from these files; scripts/check.mjs re-derives them.
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { analyzeDir } from '../core/node.js';
import { forceSimulation, forceLink, forceManyBody, forceCollide, forceX, forceY } from 'd3-force';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'web', 'public', 'data');
const FS = process.argv[2] || path.join(ROOT, '.samples', 'full-stack-fastapi-template');
await fs.mkdir(OUT, { recursive: true });

async function sample(id, dir, meta, extraSkip) {
  const m = await analyzeDir(dir, { name: meta.name, meta, extraSkip, keepFiles: true });
  const files = {}; for (const f of m._files) if (f.text != null && m.files.find((x) => x.path === f.path && x.lang)) files[f.path] = f.text;
  delete m._files;
  await fs.writeFile(path.join(OUT, `${id}.json`), JSON.stringify({ model: m, files }));
  return { m, files };
}

let fsMeta = { name: 'full-stack-fastapi-template', source: 'sample', license: 'MIT', url: 'https://github.com/fastapi/full-stack-fastapi-template', description: 'A FastAPI + React template (public, MIT). Analysed by ATLAS at build time.' };
try { fsMeta.commit = execFileSync('git', ['-C', FS, 'rev-parse', '--short', 'HEAD']).toString().trim(); fsMeta.branch = 'master'; } catch { throw new Error('sample repository missing: clone ' + fsMeta.url + ' into ' + FS); }
const A = await sample('fastapi-template', FS, fsMeta);
let selfCommit = null; try { selfCommit = execFileSync('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD']).toString().trim(); } catch {}
const S = await sample('atlas-self', ROOT, { name: 'atlas (this project)', source: 'sample', commit: selfCommit, description: 'ATLAS analysing its own source.' }, new Set(['site', 'wasm', '.samples', 'web/public']));

// ---- hero figures from the FastAPI sample -------------------------------------------------------------------------------
const m = A.m; const fileComp = new Map(m.files.map((f) => [f.path, f.component]));
const compName = new Map(m.components.map((c) => [c.key, c.name]));
const pair = new Map();
for (const e of m.edges) if (e.type === 'IMPORTS') { const a = fileComp.get(e.s.slice(2)), b = fileComp.get(e.t.slice(2)); if (a && b && a !== b) { const k = a + '\u0000' + b; pair.set(k, (pair.get(k) || 0) + 1); } }
const comps = m.components.slice(0, 7).map((c) => ({ key: c.key, name: c.name, files: c.files, lines: c.lines, symbols: c.symbols, langs: c.langs }));
const keys = new Set(comps.map((c) => c.key));
const links = [...pair].map(([k, n]) => { const [a, b] = k.split('\u0000'); return { a, b, n }; }).filter((l) => keys.has(l.a) && keys.has(l.b));

const callOut = new Map(); for (const e of m.edges) if (e.type === 'CALLS' && e.s !== e.t) (callOut.get(e.s) || callOut.set(e.s, []).get(e.s)).push(e.t);
const symById = new Map(m.symbols.map((s) => [s.id, s]));
const reachOf = (id) => { const outs = callOut.get(id) || []; const r = new Set(outs); for (const o of outs) for (const x of callOut.get(o) || []) r.add(x); return r.size; };
// the trace starts at a real route handler (non-test) with the widest two-hop reach, so the plate's routes tile and call tile tell one story
const handlerEps = m.endpoints.filter((e) => e.handlerId && !m.files.find((f) => f.path === e.file)?.test && (callOut.get(e.handlerId) || []).length >= 2);
handlerEps.sort((x, y) => reachOf(y.handlerId) - reachOf(x.handlerId));
const root = (handlerEps[0] || {}).handlerId || [...callOut.keys()].filter((id) => !m.files.find((f) => f.path === symById.get(id).file)?.test).sort((x, y) => reachOf(y) - reachOf(x))[0];
const sy = (id) => { const s = symById.get(id); return { id, name: s.name, file: s.file, line: s.line }; };
const trace = { root: sy(root), kids: (callOut.get(root) || []).slice(0, 4).map((k) => ({ ...sy(k), kids: (callOut.get(k) || []).slice(0, 2).map(sy) })) };

const eps = [...m.endpoints].sort((x, y) => (y.handlerId === root) - (x.handlerId === root)).slice(0, 40);
const handlerEp = eps[0];
const srcLines = A.files[handlerEp.file].split('\n'); const hs = symById.get(handlerEp.handlerId);
const from = handlerEp.line, to = Math.min(srcLines.length, from + 9);
const excerpt = { file: handlerEp.file, from, hl: [handlerEp.line, hs ? Math.min(hs.endLine, handlerEp.line + 6) : handlerEp.line + 2], lines: srcLines.slice(from - 1, to) };

const pk = m.externals.filter((x) => x.users).slice(0, 6).map((x) => ({ name: x.name, eco: x.eco, users: x.users }));
const hero = {
  repo: { name: m.name, commit: m.meta.commit, license: m.meta.license, url: m.meta.url },
  stats: m.stats, comps, links, trace,
  routes: { total: m.endpoints.length, items: eps.slice(0, 7).map((e) => ({ method: e.method, path: e.path, file: e.file, line: e.line, handler: e.handler })) },
  data: { databases: m.databases.map((d) => ({ kind: d.kind, via: d.evidence[0]?.via })), env: m.env.length, envNames: m.env.slice(0, 5).map((v) => v.name), hosts: m.services.length },
  packages: pk, excerpt,
  health: { score: m.diagnostics.score.value, cycles: m.diagnostics.cycles.length, orphans: m.diagnostics.orphans.length, big: m.diagnostics.largeModules.length, importConf: m.diagnostics.confidence.imports, callConf: m.diagnostics.confidence.callsRatio },
  atlas: { files: S.m.stats.files, lines: S.m.stats.lines, functions: S.m.stats.functions, commit: selfCommit },
};

// ---- scan: the most connected functions of the sample, laid out once at build time (deterministic), for the landing plate ----------
const testFile = new Set(m.files.filter((f) => f.test).map((f) => f.path));
const fnSyms = m.symbols.filter((x) => (x.kind === 'function' || x.kind === 'method') && !testFile.has(x.file));
const fnSet = new Set(fnSyms.map((x) => x.id)); const deg = new Map(), fin = new Map(); const callEdges = m.edges.filter((e) => e.type === 'CALLS' && e.s !== e.t && fnSet.has(e.s) && fnSet.has(e.t));
for (const e of callEdges) { deg.set(e.s, (deg.get(e.s) || 0) + 1); deg.set(e.t, (deg.get(e.t) || 0) + 1); fin.set(e.t, (fin.get(e.t) || 0) + 1); }
const top = fnSyms.filter((x) => deg.has(x.id)).sort((a, b) => deg.get(b.id) - deg.get(a.id) || (a.id < b.id ? -1 : 1)).slice(0, 260);
const pathSet = new Set([root]); for (const k of trace.kids) { pathSet.add(k.id); for (const kk of k.kids) pathSet.add(kk.id); }
for (const id of pathSet) if (!top.find((x) => x.id === id) && symById.get(id)) top.push(symById.get(id));
const compIdx = new Map(m.components.map((c, i) => [c.key, i])); const fcomp = new Map(m.files.map((f) => [f.path, f.component]));
const sn = top.map((x, i) => ({ id: x.id, name: x.name, c: compIdx.get(fcomp.get(x.file)) ?? 0, fi: fin.get(x.id) || 0, d: deg.get(x.id) || 0, path: pathSet.has(x.id), x: Math.cos(i * 2.4) * (10 + i), y: Math.sin(i * 2.4) * (10 + i) }));
const sIdx = new Map(sn.map((x, i) => [x.id, i])); const sl = [];
for (const e of callEdges) if (sIdx.has(e.s) && sIdx.has(e.t)) sl.push({ source: sIdx.get(e.s), target: sIdx.get(e.t), path: pathSet.has(e.s) && pathSet.has(e.t) });
const sim = forceSimulation(sn).randomSource(() => 0.5).force('link', forceLink(sl).distance(22).strength(0.45)).force('charge', forceManyBody().strength(-30)).force('collide', forceCollide((d) => 3 + Math.sqrt(d.fi) * 1.6)).force('x', forceX(0).strength(0.05)).force('y', forceY(0).strength(0.07)).stop();
for (let i = 0; i < 320; i++) sim.tick();
const xs = sn.map((d) => d.x), ys = sn.map((d) => d.y); const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
hero.scan = { total: fnSyms.length, edges: callEdges.length, shown: sn.length, root: symById.get(root).name,
  nodes: sn.map((d) => ({ i: sIdx.get(d.id), name: d.name, c: d.c, fi: d.fi, d: d.d, path: d.path, x: +((d.x - x0) / (x1 - x0)).toFixed(4), y: +((d.y - y0) / (y1 - y0)).toFixed(4) })),
  links: sl.map((l) => [l.source.index ?? l.source, l.target.index ?? l.target, l.path ? 1 : 0]) };
// complexity pulse: the largest cyclomatic complexity per bucket of functions, in file then line order (a real signal of the code, not decoration)
const ordered = fnSyms.slice().sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line)); const B = 4; const pulse = [];
for (let i = 0; i < ordered.length; i += B) pulse.push(Math.max(...ordered.slice(i, i + B).map((x) => x.cx || 1)));
hero.pulse = { values: pulse, buckets: B, max: Math.max(...pulse), functions: ordered.length };
await fs.writeFile(path.join(OUT, 'hero.json'), JSON.stringify(hero, null, 1));
// ---- examples: open-source repositories from the owner's profile, analysed by the same analyzer -------------------------------
// Each is a shallow clone in .samples/<dir>. Source text is bundled (licences below permit it) up to a byte budget, smallest files first.
const EXAMPLES = [
  { id: 'windirstat', dir: 'windirstat', name: 'WinDirStat', lang: 'C++', license: 'GPL-3.0', blurb: 'Disk-usage treemap for Windows: MFC views, a scanner, a treemap renderer.' },
  { id: 'supabase-mcp', dir: 'supabase-mcp', name: 'supabase-mcp', lang: 'TypeScript', license: 'Apache-2.0', blurb: 'An MCP server that exposes Supabase to AI clients: a pnpm workspace of TypeScript packages.' },
  { id: 'postgres-mcp', dir: 'postgres-mcp', name: 'postgres-mcp', lang: 'Python', license: 'MIT', blurb: 'A Postgres MCP server: index tuning, health checks and query tools.' },
  { id: 'iroh', dir: 'iroh', name: 'iroh', lang: 'Rust', license: 'MIT OR Apache-2.0', blurb: 'Peer-to-peer QUIC connections by node id: endpoint, relay and discovery crates.' },
  { id: 'laboon', dir: 'laboon', name: 'laboon', lang: 'Go', license: 'Apache-2.0', blurb: 'A Go project with cmd/, internal/ and examples/, read as packages and call edges.' },
  { id: 'nginx', dir: 'nginx', name: 'nginx', lang: 'C', license: 'BSD-2-Clause', blurb: 'The web server: core, event, http and mail modules in C.' },
];
const BUDGET = 1_400_000; const exOut = [];
for (const ex of EXAMPLES) {
  const dir = path.join(ROOT, '.samples', ex.dir);
  try { await fs.access(dir); } catch { console.warn('skip example (no clone):', ex.id); continue; }
  const url = `https://github.com/SolutionsAsService/${ex.dir}`; let commit = ''; try { commit = execFileSync('git', ['-C', dir, 'rev-parse', '--short', 'HEAD']).toString().trim(); } catch {}
  const meta = { name: ex.name, source: 'sample', license: ex.license, url, commit, description: ex.blurb };
  const m = await analyzeDir(dir, { name: ex.name, meta, keepFiles: true });
  const parsed = new Set(m.files.filter((x) => x.lang).map((x) => x.path));
  const cand = m._files.filter((f) => f.text != null && parsed.has(f.path)).sort((a, b) => a.text.length - b.text.length);
  const files = {}; let used = 0; for (const f of cand) { if (used + f.text.length > BUDGET) continue; files[f.path] = f.text; used += f.text.length; }
  delete m._files; m.meta.bundled = Object.keys(files).length; m.meta.parsed = parsed.size;
  await fs.writeFile(path.join(OUT, `${ex.id}.json`), JSON.stringify({ model: m, files }));
  exOut.push({ id: ex.id, name: ex.name, blurb: ex.blurb, stats: m.stats, license: ex.license, url, commit, lang: ex.lang, example: true, bundled: Object.keys(files).length, parsed: parsed.size });
  console.log(`example ${ex.id}: ${m.stats.files} files ${m.stats.lines} lines, ${m.stats.endpoints} routes, ${m.stats.functions} fn, bundled ${Object.keys(files).length}/${parsed.size} (${(used / 1e6).toFixed(2)} MB)`);
}
await fs.writeFile(path.join(OUT, 'samples.json'), JSON.stringify([
  { id: 'fastapi-template', name: m.name, blurb: 'A public FastAPI + React backend: routes, an ORM layer, env vars, 49 packages.', stats: m.stats, license: 'MIT', url: fsMeta.url, lang: 'Python + TS' },
  { id: 'atlas-self', name: 'ATLAS (this project)', blurb: 'The analyzer, the local server and this site, read by themselves.', stats: S.m.stats, lang: 'JS + Vue' },
  ...exOut,
], null, 1));
console.log(`samples: ${m.name} ${m.stats.files} files, ${m.stats.endpoints} routes; atlas-self ${S.m.stats.files} files`);

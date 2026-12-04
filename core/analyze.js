// ATLAS analysis pipeline: files in, one evidence-tagged graph model out.
// Runs unchanged in Node (server, CLI) and in a browser worker. Never executes repository code.
import { langOf, LANG_NAME, GRAMMAR, MANIFESTS, isTestPath, LIMITS } from './langs.js';
import { extractFile } from './walk.js';
import { parseManifest } from './manifests.js';
import { makeResolver, dirname } from './resolve.js';
import { sccs } from './graph.js';

export const MODEL_VERSION = 1;
const DB_KINDS = [
  ['PostgreSQL', ['pg', 'pg-promise', 'postgres', 'psycopg2', 'psycopg', 'asyncpg', 'lib/pq', 'jackc/pgx', 'tokio-postgres', '@neondatabase', 'org.postgresql']],
  ['MySQL', ['mysql', 'mysql2', 'mysqlclient', 'pymysql', 'go-sql-driver/mysql', 'mysql_async', 'mysql-connector']],
  ['SQLite', ['sqlite3', 'better-sqlite3', 'sqlite', 'aiosqlite', 'go-sqlite3', 'rusqlite', 'org.sqlite']],
  ['MongoDB', ['mongodb', 'mongoose', 'pymongo', 'motor', 'go.mongodb.org']],
  ['Redis', ['redis', 'ioredis', 'aioredis', 'go-redis', 'jedis', '@upstash/redis']],
  ['Supabase', ['@supabase/supabase-js', 'supabase']],
  ['ORM / query layer', ['@prisma/client', 'prisma', 'typeorm', 'sequelize', 'drizzle-orm', 'sqlalchemy', 'diesel', 'gorm.io', 'sqlx', 'knex', 'hibernate', 'django']],
];
const QUEUE_KINDS = [['Message queue', ['amqplib', 'pika', 'kafkajs', 'confluent-kafka', 'bullmq', 'bull', 'celery', 'sidekiq', 'nats', 'rabbitmq', 'aws-sdk/sqs', 'rdkafka']]];
const WORKER_NAME = /(worker|consumer|scheduler|cron|queue|job|task)s?(\.|_|-|\/|$)/i;
const ENTRY_NAME = /(^|\/)(main|index|app|server|cli|__main__|manage|wsgi|asgi|lib)\.[a-z]+$/;

function classify(name, table) {
  const n = name.toLowerCase();
  for (const [kind, keys] of table) for (const k of keys) if (n === k || n.startsWith(k + '/') || n.startsWith(k + '-') || n.startsWith(k + '.') || n.includes('/' + k) ) return kind;
  return null;
}

function pickComponents(paths, manifests) {
  // component = directory of the nearest manifest; a lone root manifest is split by top-level source directory
  const mdirs = [...new Set(manifests.map((m) => m.dir))].sort((a, b) => b.length - a.length);
  const nameOfDir = (d) => (manifests.find((m) => m.dir === d && m.name)?.name || d.split('/').pop() || '(root)');
  const out = new Map();
  const distinct = mdirs.filter((d) => d !== '');
  const useManifest = distinct.length >= 2 || (distinct.length === 1 && paths.some((p) => !p.startsWith(distinct[0] + '/')));
  const WRAP = new Set(['src', 'lib', 'app', 'apps', 'packages', 'crates', 'services', 'cmd', 'internal', 'pkg']);
  for (const p of paths) {
    let comp = null;
    if (useManifest) { const d = mdirs.find((x) => x !== '' && p.startsWith(x + '/')); if (d) comp = { id: d, name: nameOfDir(d) }; }
    if (!comp) {
      const segs = p.split('/');
      if (segs.length === 1) comp = { id: '(root)', name: '(root files)' };
      else { let k = 1; if (WRAP.has(segs[0]) && segs.length > 2) k = 2; const id = segs.slice(0, k).join('/'); comp = { id, name: id }; }
    }
    out.set(p, comp);
  }
  // one folder holding most of a large repository is not an architecture: split it by its next directory level (at most twice)
  for (let pass = 0; pass < 2 && paths.length >= 40; pass++) {
    const count = new Map(); for (const c of out.values()) count.set(c.id, (count.get(c.id) || 0) + 1);
    const [big, n] = [...count].filter(([id]) => id !== '(root)').sort((a, b) => b[1] - a[1])[0] || [];
    if (!big || n < paths.length * 0.75) break;
    const next = new Map(); for (const [f, c] of out) if (c.id === big && f.startsWith(big + '/')) { const rest = f.slice(big.length + 1).split('/'); if (rest.length > 1) next.set(f, `${big}/${rest[0]}`); }
    if (new Set(next.values()).size < 2) break;
    for (const [f, id] of next) out.set(f, { id, name: id });
  }
  return out;
}

export async function analyze({ name, files, getParser, meta = {}, onProgress = () => {} }) {
  const t0 = Date.now();
  const byPath = new Map(files.map((f) => [f.path, f]));
  const fileSet = new Set(files.map((f) => f.path));

  // 1. manifests
  const manifests = [];
  for (const f of files) if (MANIFESTS.has(f.path.split('/').pop()) && f.text != null) { const m = parseManifest(f.path, f.text); if (m) manifests.push(m); }
  const resolve = makeResolver(fileSet, manifests);
  const compOf = pickComponents(files.map((f) => f.path), manifests);

  // 2. parse every supported file
  const model = {
    v: MODEL_VERSION, name: name || meta.name || 'repository', meta, files: [], symbols: [], edges: [], endpoints: [], env: [], externals: [], databases: [], services: [], components: [], manifests: [],
    secrets: [], unparsed: {}, skipped: [], diagnostics: {}, stats: {},
  };
  const parsedBy = new Map(); // path -> extraction
  const todo = files.filter((f) => langOf(f.path));
  let done = 0;
  for (const f of todo) {
    const lang = langOf(f.path);
    const rec = { path: f.path, lang, lines: f.text ? f.text.split('\n').length : 0, bytes: f.size ?? (f.text ? f.text.length : 0), component: compOf.get(f.path).id, test: isTestPath(f.path), parsed: false };
    if (f.text == null) { rec.skipped = 'too large or binary'; model.skipped.push({ path: f.path, why: rec.skipped }); }
    else if (GRAMMAR[lang] === null) { model.unparsed[lang] = (model.unparsed[lang] || 0) + 1; }
    else {
      const ex = await extractFile({ text: f.text, lang, getParser });
      rec.parsed = !ex.error; if (ex.error) rec.error = ex.error;
      parsedBy.set(f.path, ex);
    }
    model.files.push(rec);
    if (++done % 25 === 0) { onProgress({ phase: 'parse', done, total: todo.length }); await new Promise((r) => setTimeout(r, 0)); }
  }
  const fileRec = new Map(model.files.map((f) => [f.path, f]));

  // 3. symbols
  const symId = (p, s) => `s:${p}:${s.line}:${s.name}`;
  const symsOfFile = new Map(); // path -> [symbol objects]
  for (const [p, ex] of parsedBy) {
    const list = [];
    ex.symbols.forEach((s, i) => { const rec = { id: symId(p, s), file: p, kind: s.kind, name: s.name, params: s.params, line: s.line, endLine: s.endLine, exported: s.exported, cx: s.complexity, owner: s.owner }; list.push(rec); model.symbols.push(rec); s._rec = rec; });
    symsOfFile.set(p, list);
  }
  const symByName = new Map(); // path -> Map(name -> [sym])
  const globalByName = new Map();
  for (const [p, list] of symsOfFile) {
    const m = new Map();
    for (const s of list) { (m.get(s.name) || m.set(s.name, []).get(s.name)).push(s); (globalByName.get(s.name) || globalByName.set(s.name, []).get(s.name)).push(s); }
    symByName.set(p, m);
  }

  // 4. imports -> edges (file->file, file->external, test->file)
  const importsOf = new Map(); // path -> Set(paths)
  const extNodes = new Map();
  const edge = (s, t, type, o = {}) => model.edges.push({ s, t, type, ...o });
  let importTotal = 0; let importUnresolved = 0;
  const dbHits = new Map(); const qHits = new Map();
  for (const [p, ex] of parsedBy) {
    const lang = fileRec.get(p).lang; const set = importsOf.get(p) || new Set(); importsOf.set(p, set);
    for (const im of ex.imports) {
      const r = resolve(lang, p, im.spec); importTotal++;
      if (r.files.length) {
        for (const t of r.files) { if (t === p || !fileRec.has(t)) continue; set.add(t); edge(`f:${p}`, `f:${t}`, fileRec.get(p).test && !fileRec.get(t).test ? 'TESTS' : 'IMPORTS', { line: im.line, m: 'ast-import', c: r.conf === 'static' ? 'static' : 'inferred', spec: im.spec }); }
      } else if (r.ext) {
        const key = `${r.ext.eco}:${r.ext.name}`; let x = extNodes.get(key);
        if (!x) { x = { id: `x:${key}`, eco: r.ext.eco, name: r.ext.name, declared: null, users: 0 }; extNodes.set(key, x); }
        x.users++; edge(`f:${p}`, x.id, 'DEPENDS_ON', { line: im.line, m: 'ast-import', c: 'static' });
        const dk = classify(r.ext.name, DB_KINDS) || classify(im.spec, DB_KINDS); if (dk) { const a = dbHits.get(dk) || dbHits.set(dk, []).get(dk); a.push({ file: p, line: im.line, via: r.ext.name }); }
        const qk = classify(r.ext.name, QUEUE_KINDS); if (qk) { const a = qHits.get(r.ext.name) || qHits.set(r.ext.name, []).get(r.ext.name); a.push({ file: p, line: im.line, via: r.ext.name }); }
      } else if (!r.builtin) { importUnresolved++; }
    }
  }

  // 5. declared dependencies from manifests
  const declared = new Map();
  for (const m of manifests) for (const d of m.deps) {
    if (d.local) continue; const key = `${m.eco}:${m.eco === 'cargo' ? d.name : d.name}`; declared.set(key, { ...d, eco: m.eco, manifest: m.path });
  }
  for (const [key, d] of declared) {
    let x = extNodes.get(key); if (!x) { x = { id: `x:${key}`, eco: d.eco, name: d.name, declared: null, users: 0 }; extNodes.set(key, x); }
    x.declared = { version: d.version, dev: !!d.dev, manifest: d.manifest };
    const dk = classify(d.name, DB_KINDS); if (dk && !dbHits.has(dk)) dbHits.set(dk, [{ file: d.manifest, line: 1, via: d.name, manifestOnly: true }]);
  }
  model.externals = [...extNodes.values()].sort((a, b) => b.users - a.users || a.name.localeCompare(b.name));
  for (const [kind, hits] of dbHits) model.databases.push({ id: `d:${kind}`, kind, evidence: hits.slice(0, 20), files: [...new Set(hits.map((h) => h.file))].length, basis: 'client library import or manifest entry (inferred, not a live connection)' });
  for (const [via, hits] of qHits) model.databases.push({ id: `d:queue:${via}`, kind: 'Message queue / jobs', evidence: hits.slice(0, 20), files: [...new Set(hits.map((h) => h.file))].length, basis: `client library ${via}` });
  for (const d of model.databases) for (const h of d.evidence) if (!h.manifestOnly && fileRec.has(h.file)) edge(`f:${h.file}`, d.id, 'CONNECTS_TO', { line: h.line, m: 'library-import', c: 'inferred' });

  // 6. calls -> CALLS edges
  const COMMON = new Set(['get', 'set', 'add', 'map', 'push', 'pop', 'run', 'init', 'new', 'len', 'log', 'print', 'then', 'catch', 'text', 'json', 'find', 'has', 'delete', 'close', 'open', 'read', 'write', 'next', 'call', 'done', 'main', 'test', 'start', 'stop', 'size', 'keys', 'values', 'join', 'split', 'trim', 'from', 'to', 'of', 'is', 'on', 'emit', 'send', 'update', 'create', 'clone', 'default', 'into', 'unwrap', 'expect', 'format', 'error', 'info', 'warn', 'debug']);
  const callStats = { total: 0, resolved: 0, inferred: 0, unresolved: 0, recursive: 0 };
  const seenCall = new Set();
  for (const [p, ex] of parsedBy) {
    const local = symByName.get(p); const imps = [...(importsOf.get(p) || [])];
    for (const c of ex.calls) {
      if (c.from == null) continue; callStats.total++;
      const caller = ex.symbols[c.from]._rec;
      let target = null; let conf = 'static';
      const pick = (arr) => (arr.length === 1 ? arr[0] : arr.find((s) => s.owner && c.qual && c.qual.split(/[.:]/).pop() === s.owner) || arr[0]);
      const selfish = !c.qual || /^(this|self|cls|super|\$this)$/.test(c.qual);
      const localHit = local.get(c.name);
      if (localHit && (selfish || localHit.some((s) => s.kind === 'function' || s.kind === 'method'))) {
        const cand = localHit.filter((s) => s.kind === 'function' || s.kind === 'method' || s.kind === 'class');
        if (cand.length && (selfish || !c.qual)) target = pick(cand);
        else if (cand.length && c.qual) { const q = c.qual.split(/[.:]/).pop(); const owned = cand.find((s) => s.owner === q); if (owned) target = owned; }
      }
      if (!target) { for (const ip of imps) { const hit = symByName.get(ip)?.get(c.name); if (hit) { const cand = hit.filter((s) => s.kind !== 'struct' || c.isNew); if (cand.length) { target = pick(cand); conf = cand.length > 1 ? 'ambiguous' : 'static'; break; } } } }
      if (!target && c.name.length > 3 && !COMMON.has(c.name)) { const g = globalByName.get(c.name); if (g && g.length === 1 && (g[0].kind === 'function' || g[0].kind === 'method' || g[0].kind === 'class')) { target = g[0]; conf = 'inferred'; } }
      if (!target) { callStats.unresolved++; continue; }
      if (target.id === caller.id) callStats.recursive++;
      if (conf === 'inferred') callStats.inferred++; else callStats.resolved++;
      const k = caller.id + '>' + target.id; if (seenCall.has(k)) continue; seenCall.add(k);
      edge(caller.id, target.id, 'CALLS', { line: c.line, m: 'ast-call', c: conf, file: p });
    }
  }

  // 7. endpoints, env vars, external services, secrets
  const envMap = new Map(); const hostMap = new Map();
  for (const [p, ex] of parsedBy) {
    for (const e of ex.endpoints) {
      let h = null;
      if (e.handler) { const cands = [symByName.get(p)?.get(e.handler), ...[...(importsOf.get(p) || [])].map((ip) => symByName.get(ip)?.get(e.handler))].find(Boolean); h = cands ? cands[0] : null; }
      const ep = { id: `e:${e.method} ${e.path}@${p}:${e.line}`, method: e.method, path: e.path, file: p, line: e.line, handler: e.handler, handlerId: h ? h.id : null, framework: e.framework, basis: 'syntax pattern (inferred: framework conventions, not a runtime route table)' };
      model.endpoints.push(ep); if (h) edge(ep.id, h.id, 'ROUTES_TO', { line: e.line, m: 'ast-route', c: 'inferred' });
    }
    for (const v of ex.env) { const x = envMap.get(v.name) || envMap.set(v.name, { id: `v:${v.name}`, name: v.name, uses: [] }).get(v.name); if (x.uses.length < 12) x.uses.push({ file: p, line: v.line }); edge(`f:${p}`, `v:${v.name}`, 'CONFIGURES', { line: v.line, m: 'ast-env', c: 'static' }); }
    for (const u of ex.urls) { const x = hostMap.get(u.host) || hostMap.set(u.host, { id: `h:${u.host}`, host: u.host, uses: [] }).get(u.host); if (x.uses.length < 12) x.uses.push({ file: p, line: u.line }); edge(`f:${p}`, x.id, 'CONNECTS_TO', { line: u.line, m: 'url-literal', c: 'inferred' }); }
    for (const s of ex.secrets) model.secrets.push({ file: p, ...s });
  }
  // env var names that only appear in dotenv templates (names only, values never read)
  for (const f of files) if (/(^|\/)\.env(\.[\w.-]+)?$/.test(f.path) && f.text) for (const line of f.text.split('\n')) { const m = line.match(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]+)\s*=/); if (m && !envMap.has(m[1])) envMap.set(m[1], { id: `v:${m[1]}`, name: m[1], uses: [], declaredIn: f.path }); }
  model.env = [...envMap.values()].sort((a, b) => a.name.localeCompare(b.name));
  model.services = [...hostMap.values()].sort((a, b) => b.uses.length - a.uses.length);

  // 8. components, workers, entry points
  const comps = new Map();
  for (const f of model.files) { const c = compOf.get(f.path); const x = comps.get(c.id) || comps.set(c.id, { id: `c:${c.id}`, key: c.id, name: c.name, files: 0, lines: 0, langs: {}, symbols: 0 }).get(c.id); x.files++; x.lines += f.lines; x.langs[f.lang] = (x.langs[f.lang] || 0) + f.lines; }
  for (const s of model.symbols) { const c = comps.get(fileRec.get(s.file).component); if (c) c.symbols++; }
  model.components = [...comps.values()].sort((a, b) => b.lines - a.lines);
  model.manifests = manifests.map(({ path, dir, eco, name, description, main, bins, goModule }) => ({ path, dir, eco, name, description, main, bins, goModule }));
  const workers = [];
  for (const f of model.files) if (!f.test && WORKER_NAME.test(f.path)) workers.push({ id: `w:${f.path}`, file: f.path, basis: 'file name (heuristic)' });
  const entries = [];
  for (const f of model.files) if (!f.test && ENTRY_NAME.test(f.path)) entries.push({ file: f.path, basis: 'conventional entry file name (heuristic)' });
  for (const s of model.symbols) if (s.name === 'main' && (s.kind === 'function' || s.kind === 'method') && !fileRec.get(s.file).test) entries.push({ file: s.file, line: s.line, symbol: s.id, basis: 'function named main' });
  for (const m of manifests) for (const b of [m.main, ...(m.bins || [])]) if (b) { const q = fileSet.has(b.replace(/^\.\//, '')) ? b.replace(/^\.\//, '') : fileSet.has(m.dir ? `${m.dir}/${b.replace(/^\.\//, '')}` : '') ? `${m.dir}/${b.replace(/^\.\//, '')}` : null; if (q) entries.push({ file: q, basis: `declared in ${m.path}` }); }
  model.workers = workers; model.entries = entries;

  // 9. diagnostics (candidates, never verdicts)
  const fileIn = new Map(); const fileOut = new Map();
  const fileEdges = model.edges.filter((e) => e.type === 'IMPORTS');
  for (const e of fileEdges) { fileOut.set(e.s, (fileOut.get(e.s) || 0) + 1); fileIn.set(e.t, (fileIn.get(e.t) || 0) + 1); }
  const adj = new Map(); for (const e of fileEdges) (adj.get(e.s) || adj.set(e.s, []).get(e.s)).push(e.t);
  const cycles = sccs(adj).filter((c) => c.length > 1).map((c) => c.map((x) => x.slice(2)));
  const testedFiles = new Set(model.edges.filter((e) => e.type === 'TESTS').map((e) => e.t.slice(2)));
  const nonTest = model.files.filter((f) => !f.test && f.parsed);
  const entrySet = new Set(entries.map((e) => e.file));
  const orphans = nonTest.filter((f) => !fileIn.get(`f:${f.path}`) && !fileOut.get(`f:${f.path}`) && !entrySet.has(f.path) && !ENTRY_NAME.test(f.path)).map((f) => f.path);
  const big = [...nonTest].sort((a, b) => b.lines - a.lines).slice(0, 12).filter((f) => f.lines >= 300).map((f) => ({ file: f.path, lines: f.lines }));
  const hot = model.symbols.filter((s) => s.cx > 15 && (s.kind === 'function' || s.kind === 'method')).sort((a, b) => b.cx - a.cx).slice(0, 15).map((s) => ({ id: s.id, name: s.name, file: s.file, line: s.line, cx: s.cx }));
  const fanIn = [...fileIn].map(([k, v]) => ({ file: k.slice(2), n: v })).sort((a, b) => b.n - a.n).slice(0, 12);
  const fanOut = [...fileOut].map(([k, v]) => ({ file: k.slice(2), n: v })).sort((a, b) => b.n - a.n).slice(0, 12);
  const unusedDeclared = model.externals.filter((x) => x.declared && x.users === 0 && !x.declared.dev).map((x) => ({ name: x.name, eco: x.eco, manifest: x.declared.manifest }));
  const apiFilesTested = model.endpoints.filter((e) => !testedFiles.has(e.file)).length;
  const importConf = importTotal ? 1 - importUnresolved / importTotal : 1;
  const callConf = callStats.total ? (callStats.resolved + callStats.inferred) / callStats.total : 1;
  const nF = Math.max(1, nonTest.length); const nFn = Math.max(1, model.symbols.filter((s) => s.kind === 'function' || s.kind === 'method').length);
  const inCycle = new Set(cycles.flat()).size;
  const p90out = [...fileOut.values()].sort((a, b) => a - b)[Math.floor(fileOut.size * 0.9)] || 0;
  const pen = {
    cycles: 25 * Math.min(1, inCycle / Math.max(1, nF * 0.1)),
    largeModules: 20 * Math.min(1, nonTest.filter((f) => f.lines > 600).length / Math.max(1, nF * 0.05)),
    coupling: 20 * Math.min(1, p90out / 20),
    complexity: 20 * Math.min(1, model.symbols.filter((s) => s.cx > 15).length / Math.max(1, nFn * 0.03)),
    unresolved: 15 * (1 - importConf),
  };
  model.diagnostics = {
    cycles, orphans: orphans.slice(0, 80), largeModules: big, complexFunctions: hot, fanIn, fanOut, unusedDeclared,
    untestedEndpoints: apiFilesTested, testFiles: model.files.filter((f) => f.test).length, testedModules: testedFiles.size,
    score: { value: Math.max(0, Math.round(100 - Object.values(pen).reduce((a, b) => a + b, 0))), penalties: Object.fromEntries(Object.entries(pen).map(([k, v]) => [k, +v.toFixed(1)])), formula: 'start at 100; subtract: cycles (max 25), modules over 600 lines (max 20), 90th-percentile import fan-out (max 20), functions over complexity 15 (max 20), unresolved imports (max 15). A reading aid, not a verdict.' },
    confidence: { imports: +importConf.toFixed(3), calls: +callConf.toFixed(3), importsTotal: importTotal, importsUnresolved: importUnresolved, calls: callStats },
  };
  model.diagnostics.confidence.callsRatio = +callConf.toFixed(3);

  // 10. stats
  const langs = {};
  for (const f of model.files) { const l = langs[f.lang] || (langs[f.lang] = { name: LANG_NAME[f.lang], files: 0, lines: 0, parsed: GRAMMAR[f.lang] !== null }); l.files++; l.lines += f.lines; }
  const merged = {}; // tsx/typescript share a display name
  for (const [k, v] of Object.entries(langs)) { const m = merged[v.name] || (merged[v.name] = { name: v.name, files: 0, lines: 0, parsed: v.parsed }); m.files += v.files; m.lines += v.lines; }
  model.stats = {
    files: model.files.length, lines: model.files.reduce((a, f) => a + f.lines, 0), components: model.components.length,
    functions: model.symbols.filter((s) => s.kind === 'function' || s.kind === 'method').length,
    classes: model.symbols.filter((s) => ['class', 'interface', 'struct', 'enum', 'trait'].includes(s.kind)).length,
    endpoints: model.endpoints.length, databases: model.databases.length, externalServices: model.services.length,
    dependencies: model.externals.filter((x) => x.declared).length, importedPackages: model.externals.filter((x) => x.users).length,
    languages: Object.values(merged).sort((a, b) => b.lines - a.lines), callEdges: model.edges.filter((e) => e.type === 'CALLS').length, importEdges: fileEdges.length,
    analyzedAt: new Date().toISOString(), ms: Date.now() - t0,
  };
  return model;
}

export { LIMITS };

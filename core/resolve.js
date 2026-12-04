// Import resolution: maps an import specifier in one file to a file in the repository, or to an external package.
// Result: { files:[paths], ext:{eco,name}|null, builtin:boolean, conf:'static'|'alias-guess'|'suffix-match' }

const posix = {
  dirname: (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''),
  join(...parts) {
    const out = [];
    for (const seg of parts.join('/').split('/')) { if (!seg || seg === '.') continue; if (seg === '..') out.pop(); else out.push(seg); }
    return out.join('/');
  },
};
export const dirname = posix.dirname;
export const join = posix.join;

const NODE_BUILTIN = new Set(['fs', 'path', 'os', 'http', 'https', 'crypto', 'stream', 'util', 'events', 'child_process', 'url', 'zlib', 'net', 'tls', 'assert', 'buffer', 'readline', 'worker_threads', 'module', 'process', 'timers', 'dns', 'cluster', 'vm', 'v8', 'perf_hooks', 'querystring', 'string_decoder', 'http2', 'tty', 'dgram', 'fs/promises', 'stream/promises', 'util/types', 'async_hooks', 'diagnostics_channel', 'inspector', 'punycode', 'constants', 'sys', 'test']);
const PY_STDLIB = new Set('abc argparse ast asyncio base64 collections contextlib copy csv dataclasses datetime decimal difflib enum errno fnmatch functools glob gzip hashlib heapq hmac html http importlib inspect io itertools json logging math multiprocessing operator os pathlib pickle platform queue random re secrets select shlex shutil signal socket sqlite3 ssl stat string struct subprocess sys tempfile textwrap threading time timeit traceback types typing unittest urllib uuid warnings weakref xml zipfile zlib __future__ builtins codecs configparser ctypes getpass gettext locale numbers pprint site statistics tarfile tomllib unicodedata zoneinfo'.split(' '));
const JS_EXT = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.vue', '.json'];

export function makeResolver(fileSet, manifests) {
  const byTail = new Map(); // last two path segments -> [paths]
  for (const p of fileSet) { const segs = p.split('/'); for (let k = 1; k <= Math.min(4, segs.length); k++) { const key = segs.slice(-k).join('/'); (byTail.get(key) || byTail.set(key, []).get(key)).push(p); } }
  const goMods = manifests.filter((m) => m.goModule).map((m) => ({ mod: m.goModule, dir: m.dir }));
  const crates = new Map(); // crate name (underscored) -> src root
  for (const m of manifests) if (m.eco === 'cargo' && m.name) crates.set(m.name.replace(/-/g, '_'), join(m.dir, 'src'));
  const has = (p) => fileSet.has(p);
  const firstExisting = (cands) => cands.find(has) || null;
  const closest = (list, from) => {
    if (!list || !list.length) return null;
    const fs = from.split('/'); let best = list[0]; let bs = -1;
    for (const c of list) { const cs = c.split('/'); let k = 0; while (k < cs.length && k < fs.length && cs[k] === fs[k]) k++; if (k > bs || (k === bs && c.length < best.length)) { best = c; bs = k; } }
    return best;
  };
  const dirFiles = new Map();
  for (const p of fileSet) { const d = dirname(p); (dirFiles.get(d) || dirFiles.set(d, []).get(d)).push(p); }

  function js(from, spec) {
    if (spec.startsWith('.') || spec.startsWith('/')) {
      const base = join(spec.startsWith('/') ? '' : dirname(from), spec);
      const stripped = base.replace(/\.(m|c)?js$/, '');
      const cands = [...JS_EXT.map((e) => base + e), ...JS_EXT.slice(1).map((e) => base + '/index' + e), ...['.ts', '.tsx', '.mts'].map((e) => stripped + e)];
      const hit = firstExisting(cands);
      return hit ? { files: [hit], conf: 'static' } : { files: [], unresolved: true };
    }
    if (/\.(svg|png|jpe?g|gif|webp|avif|css|scss|sass|less|woff2?|ico|mp4|webm|mp3|wasm)(\?.*)?$/i.test(spec)) return { files: [], builtin: true };
    if (/^[@~]\//.test(spec)) { // bundler alias (tsconfig paths / vite alias): guessed from the nearest ancestor `src`, marked as a guess
      const rest = spec.slice(2); let d = dirname(from);
      for (;;) {
        for (const root of ['src', 'app', '']) { const b = join(d, root, rest); const hit = firstExisting(JS_EXT.map((e) => b + e).concat(JS_EXT.slice(1).map((e) => b + '/index' + e))); if (hit) return { files: [hit], conf: 'alias-guess' }; }
        if (!d) break; d = dirname(d);
      }
      return { files: [], unresolved: true };
    }
    const bare = spec.replace(/^node:/, '');
    if (spec.startsWith('node:') || NODE_BUILTIN.has(bare)) return { files: [], builtin: true };
    const parts = spec.split('/'); const name = spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
    return { files: [], ext: { eco: 'npm', name } };
  }

  function py(from, spec) {
    if (spec.startsWith('.')) {
      const dots = spec.match(/^\.+/)[0].length; let dir = dirname(from); for (let i = 1; i < dots; i++) dir = dirname(dir);
      const rest = spec.slice(dots).replace(/\./g, '/');
      const base = rest ? join(dir, rest) : dir;
      const hit = firstExisting([base + '.py', base + '/__init__.py', base + '.pyi']);
      return hit ? { files: [hit], conf: 'static' } : { files: [], unresolved: true };
    }
    const rel = spec.replace(/\./g, '/');
    for (const cand of [rel + '.py', rel + '/__init__.py']) {
      const list = cand.split('/').length <= 4 ? byTail.get(cand) : null;
      if (has(cand)) return { files: [cand], conf: 'static' };
      if (list) { const hit = closest(list, from); if (hit) return { files: [hit], conf: 'suffix-match' }; }
    }
    // try a shorter prefix: `import a.b.c` where only a/b.py exists
    const segs = rel.split('/');
    for (let k = segs.length - 1; k >= 1; k--) { const cand = segs.slice(0, k).join('/'); const list = byTail.get(cand + '.py') || byTail.get(cand + '/__init__.py'); if (list) return { files: [closest(list, from)], conf: 'suffix-match' }; }
    const top = spec.split('.')[0];
    if (PY_STDLIB.has(top)) return { files: [], builtin: true };
    return { files: [], ext: { eco: 'pypi', name: top.toLowerCase() } };
  }

  function go(from, spec) {
    for (const g of goMods) if (spec === g.mod || spec.startsWith(g.mod + '/')) {
      const dir = join(g.dir, spec.slice(g.mod.length));
      const files = (dirFiles.get(dir) || []).filter((p) => p.endsWith('.go') && !p.endsWith('_test.go')).sort();
      return files.length ? { files: files.slice(0, 6), conf: 'static', aggregate: files.length > 6 } : { files: [], unresolved: true };
    }
    const first = spec.split('/')[0];
    if (!first.includes('.')) return { files: [], builtin: true };
    return { files: [], ext: { eco: 'go', name: spec.split('/').slice(0, 3).join('/') } };
  }

  function rust(from, spec) {
    if (spec.startsWith('mod:')) {
      const name = spec.slice(4); const d = dirname(from); const stem = from.split('/').pop();
      const base = ['mod.rs', 'lib.rs', 'main.rs'].includes(stem) ? d : join(d, stem.replace(/\.rs$/, ''));
      const hit = firstExisting([join(base, name + '.rs'), join(base, name, 'mod.rs')]);
      return hit ? { files: [hit], conf: 'static' } : { files: [], unresolved: true };
    }
    const segs = spec.replace(/^pub\s+/, '').split('::').filter(Boolean);
    const head = segs[0];
    let root = null; let rest = segs.slice(1);
    if (head === 'crate') { const m = from.match(/^(.*?\/?src)\//); root = m ? m[1] : 'src'; }
    else if (head === 'self' || head === 'super') { root = dirname(from); if (head === 'super') root = dirname(root); }
    else if (crates.has(head)) root = crates.get(head);
    else if (['std', 'core', 'alloc'].includes(head)) return { files: [], builtin: true };
    else return { files: [], ext: { eco: 'cargo', name: head.replace(/_/g, '-') } };
    for (let k = rest.length; k >= 0; k--) {
      const p = join(root, ...rest.slice(0, k));
      const hit = firstExisting(k === 0 ? [join(root, 'lib.rs'), join(root, 'main.rs'), join(root, 'mod.rs')] : [p + '.rs', join(p, 'mod.rs')]);
      if (hit) return { files: [hit], conf: 'static' };
    }
    return { files: [], unresolved: true };
  }

  function java(from, spec) {
    const rel = spec.replace(/\.\*$/, '').replace(/\./g, '/');
    const segs = rel.split('/');
    for (let k = segs.length; k >= 2; k--) { const cand = segs.slice(0, k).join('/') + '.java'; const list = byTail.get(cand.split('/').slice(-4).join('/')) || []; const hit = list.find((p) => p.endsWith(cand)); if (hit) return { files: [hit], conf: 'static' }; }
    if (/^(java|javax|jakarta\.servlet)\./.test(spec)) return { files: [], builtin: true };
    return { files: [], ext: { eco: 'maven', name: spec.split('.').slice(0, 3).join('.') } };
  }

  function c(from, spec) {
    if (spec.startsWith('sys:')) return { files: [], builtin: true };
    const hit = firstExisting([join(dirname(from), spec), spec]) || closest(byTail.get(spec.split('/').slice(-3).join('/')) || byTail.get(spec.split('/').pop()), from);
    return hit ? { files: [hit], conf: 'static' } : { files: [], unresolved: true };
  }

  function relFile(from, spec, exts) {
    const base = join(dirname(from), spec);
    const hit = firstExisting([base, ...exts.map((e) => base + e)]);
    return hit ? { files: [hit], conf: 'static' } : { files: [], unresolved: true };
  }

  return function resolve(lang, from, spec) {
    switch (lang) {
      case 'javascript': case 'typescript': case 'tsx': case 'vue': return js(from, spec);
      case 'python': return py(from, spec);
      case 'go': return go(from, spec);
      case 'rust': return rust(from, spec);
      case 'java': return java(from, spec);
      case 'c': case 'cpp': return c(from, spec);
      case 'ruby': return spec.startsWith('.') ? relFile(from, spec, ['.rb']) : (firstExisting(['lib/' + spec + '.rb']) ? { files: [`lib/${spec}.rb`], conf: 'static' } : { files: [], ext: { eco: 'rubygems', name: spec.split('/')[0] } });
      case 'php': return spec.startsWith('ns:') ? { files: [], unresolved: true, namespace: true } : relFile(from, spec, ['.php']);
      case 'c_sharp': return { files: [], unresolved: true, namespace: true };
      default: return { files: [], unresolved: true };
    }
  };
}

// Workbench state: one analysed repository at a time, plus derived indexes. The model is read-only data from the analyzer.
import { reactive, shallowRef, computed } from 'vue';
import AnalysisWorker from './worker.js?worker';
import { fromFileList, fromDrop, fromZip, fromGitHub } from './ingest.js';

export const S = reactive({ status: '', progress: null, error: '', local: null, repos: [], samples: [], source: null, srcId: null, name: '' });
export const model = shallowRef(null);
export const texts = shallowRef(null); // Map(path -> text) for browser and sample sources

export async function boot() {
  S.samples = await fetch('/data/samples.json').then((r) => r.json()).catch(() => []);
  try { const p = await fetch('/api/ping'); if (p.ok && (await p.json()).atlas) { S.local = true; S.repos = await fetch('/api/repos').then((r) => r.json()); } } catch { /* no local host: browser mode only */ }
}

export function clear() { model.value = null; texts.value = null; S.source = null; S.srcId = null; S.name = ''; S.error = ''; S.status = ''; S.progress = null; }

function runWorker({ name, files, meta }) {
  return new Promise((resolve, reject) => {
    const w = new AnalysisWorker();
    w.onmessage = (e) => { const d = e.data; if (d.type === 'progress') S.progress = d; else if (d.type === 'done') { w.terminate(); resolve(d.model); } else if (d.type === 'error') { w.terminate(); reject(new Error(d.message)); } };
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message || 'worker failed')); };
    w.postMessage({ name, files, meta });
  });
}

async function finish(m, txt, source, srcId) {
  model.value = m; texts.value = txt; S.source = source; S.srcId = srcId; S.name = m.name; S.status = ''; S.progress = null;
}

export async function openSample(id) {
  S.error = ''; S.status = 'Loading sample'; S.progress = null;
  try { const d = await fetch(`/data/${id}.json`).then((r) => r.json()); await finish(d.model, new Map(Object.entries(d.files)), 'sample', id); }
  catch (e) { S.error = String(e.message || e); S.status = ''; }
}

export async function openLocal(id) {
  S.error = ''; S.status = 'Analysing on the local host'; S.progress = null;
  try { const m = await fetch(`/api/analyze?id=${id}`).then((r) => { if (!r.ok) throw new Error('local host answered ' + r.status); return r.json(); }); await finish(m, null, 'local', id); }
  catch (e) { S.error = String(e.message || e); S.status = ''; }
}

async function openIngested(p) {
  S.error = ''; S.status = `Parsing ${p.files.length} files in a worker`;
  try {
    if (!p.files.length) throw new Error('No source files found. ATLAS reads TypeScript, JavaScript, Python, Go, Rust, Java, C, C++, C#, PHP, Ruby, Vue, HTML and CSS.');
    const m = await runWorker({ name: p.name, files: p.files, meta: { source: 'browser', ...(p.meta || {}) } });
    const t = new Map(); for (const f of p.files) if (f.text != null) t.set(f.path, f.text);
    await finish(m, t, 'browser', p.name);
  } catch (e) { S.error = String(e.message || e); S.status = ''; S.progress = null; }
}
export async function openFolder(list) { S.status = 'Reading files'; try { await openIngested(await fromFileList(list)); } catch (e) { S.error = String(e.message || e); S.status = ''; } }
export async function openDrop(dt) { S.status = 'Reading files'; try { const p = await fromDrop(dt); if (p) await openIngested(p); else { S.error = 'Drop a folder or a .zip file.'; S.status = ''; } } catch (e) { S.error = String(e.message || e); S.status = ''; } }
export async function openZip(file) { S.status = 'Unpacking ' + file.name; try { await openIngested(await fromZip(await file.arrayBuffer(), file.name)); } catch (e) { S.error = String(e.message || e); S.status = ''; } }
export async function openGitHub(url) { try { await openIngested(await fromGitHub(url, (s) => { S.status = s; })); } catch (e) { S.error = String(e.message || e); S.status = ''; } }

export async function getSource(path) {
  if (texts.value) return texts.value.get(path) ?? null;
  if (S.source === 'local') { const r = await fetch(`/api/file?id=${S.srcId}&path=${encodeURIComponent(path)}`); return r.ok ? r.text() : null; }
  return null;
}

// ---- derived indexes ------------------------------------------------------------------------------------------------
export const ix = computed(() => {
  const m = model.value; if (!m) return null;
  const symById = new Map(m.symbols.map((s) => [s.id, s]));
  const fileBy = new Map(m.files.map((f) => [f.path, f]));
  const symsOf = new Map(); for (const s of m.symbols) (symsOf.get(s.file) || symsOf.set(s.file, []).get(s.file)).push(s);
  const callsOut = new Map(), callsIn = new Map(), impOut = new Map(), impIn = new Map(), touch = new Map(), envOf = new Map();
  const push = (mp, k, v) => (mp.get(k) || mp.set(k, []).get(k)).push(v);
  for (const e of m.edges) {
    if (e.type === 'CALLS') { push(callsOut, e.s, e); push(callsIn, e.t, e); }
    else if (e.type === 'IMPORTS' || e.type === 'TESTS') { push(impOut, e.s.slice(2), e); push(impIn, e.t.slice(2), e); }
    else if (e.type === 'CONNECTS_TO' || e.type === 'DEPENDS_ON') push(touch, e.s.slice(2), e);
    else if (e.type === 'CONFIGURES') push(envOf, e.s.slice(2), e);
  }
  const compByKey = new Map(m.components.map((c) => [c.key, c]));
  const endpointBy = new Map(m.endpoints.map((e) => [e.id, e]));
  const cycleFiles = new Set(m.diagnostics.cycles.flat());
  return { symById, fileBy, symsOf, callsOut, callsIn, impOut, impIn, touch, envOf, compByKey, endpointBy, cycleFiles };
});

export const LANG_COLOR = { TypeScript: '#3178c6', JavaScript: '#f1e05a', Python: '#3572a5', Go: '#00add8', Rust: '#dea584', Java: '#b07219', 'C++': '#f34b7d', C: '#aaaaaa', 'C#': '#178600', PHP: '#4f5d95', Ruby: '#701516', Vue: '#41b883', HTML: '#e34c26', CSS: '#563d7c', Perl: '#0298c3', SQL: '#e38c00' };
export const EVIDENCE = { static: { label: 'static', dash: '' }, ambiguous: { label: 'ambiguous', dash: '8 5' }, inferred: { label: 'name match / guess', dash: '2 5' } };
export const evOf = (e) => (e.c === 'static' ? EVIDENCE.static : e.c === 'ambiguous' ? EVIDENCE.ambiguous : EVIDENCE.inferred);
export const fmt = (n) => Number(n).toLocaleString('en-US');

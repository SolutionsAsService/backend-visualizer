<script setup>
// Progressive disclosure: components -> files -> symbols. Every node and edge is read from the analysis model.
import { ref, computed, watch } from 'vue';
import { model, ix } from '../store.js';
import { ui, select } from '../ui.js';
import { sccs } from '../../../../core/graph.js';
import Graph from '../components/Graph.vue';

const level = ref({ t: 'comps' });
const q = ref(''); const lang = ref(''); const showData = ref(true); const showPk = ref(false); const isolate = ref(false); const charge = ref(-260); const dist = ref(70);
const g = ref(null); const narrow = typeof matchMedia === 'function' && matchMedia('(max-width: 860px)').matches;
const C = { component: 'var(--c-component)', file: 'var(--c-module)', fn: 'var(--c-function)', db: 'var(--c-database)', ext: 'var(--c-external)', pkg: 'var(--c-package)', ep: 'var(--c-endpoint)' };
const sr = (n, k, lo, hi) => Math.max(lo, Math.min(hi, lo + Math.sqrt(n) / k));
const evidence = (cs) => (cs.includes('static') ? '' : '2 5'); // aggregated edge: solid if any static evidence, dotted if all guesses

const graph = computed(() => {
  const m = model.value; const I = ix.value; const nodes = []; const links = []; const lv = level.value;
  if (lv.t === 'comps') {
    const cmap = new Map(m.files.map((f) => [f.path, f.component]));
    for (const c of m.components) nodes.push({ id: c.id, label: c.name, r: sr(c.lines, 6, 12, 40), kind: 'component', shape: 'circle', color: C.component });
    const agg = new Map();
    for (const e of m.edges) if (e.type === 'IMPORTS') { const a = cmap.get(e.s.slice(2)), b = cmap.get(e.t.slice(2)); if (a && b && a !== b) { const k = a + '\0' + b; const x = agg.get(k) || agg.set(k, { n: 0, cs: [] }).get(k); x.n++; x.cs.push(e.c); } }
    const adj = new Map(); for (const k of agg.keys()) { const [a, b] = k.split('\0'); (adj.get('c:' + a) || adj.set('c:' + a, []).get('c:' + a)).push('c:' + b); }
    const cyc = new Set(sccs(adj).filter((c) => c.length > 1).flat());
    nodes.forEach((n) => { if (cyc.has(n.id)) n.cycle = true; });
    for (const [k, v] of agg) { const [a, b] = k.split('\0'); links.push({ s: 'c:' + a, t: 'c:' + b, w: 1 + Math.log2(1 + v.n), dash: evidence(v.cs), dir: true, color: cyc.has('c:' + a) && cyc.has('c:' + b) ? 'var(--c-signal)' : null }); }
    if (showData.value) {
      const added = new Set();
      for (const d of m.databases) { nodes.push({ id: d.id, label: d.kind, r: 14, kind: 'database', shape: 'hex', color: C.db }); added.add(d.id); }
      for (const h of m.services.slice(0, 8)) { nodes.push({ id: h.id, label: h.host, r: 11, kind: 'external host', shape: 'hex', color: C.ext }); added.add(h.id); }
      const ag2 = new Map();
      for (const e of m.edges) if (e.type === 'CONNECTS_TO' && added.has(e.t)) { const k = cmap.get(e.s.slice(2)) + '\0' + e.t; ag2.set(k, (ag2.get(k) || 0) + 1); }
      for (const [k, n] of ag2) { const [a, b] = k.split('\0'); links.push({ s: 'c:' + a, t: b, w: 1 + Math.log2(1 + n), dash: '2 5', dir: true }); }
    }
    if (showPk.value) {
      const top = m.externals.filter((x) => x.users).slice(0, 10);
      for (const x of top) nodes.push({ id: x.id, label: x.name, r: 9, kind: 'package', shape: 'rect', color: C.pkg });
      const ids = new Set(top.map((x) => x.id)); const ag3 = new Map();
      for (const e of m.edges) if (e.type === 'DEPENDS_ON' && ids.has(e.t)) { const k = cmap.get(e.s.slice(2)) + '\0' + e.t; ag3.set(k, (ag3.get(k) || 0) + 1); }
      for (const [k, n] of ag3) { const [a, b] = k.split('\0'); links.push({ s: 'c:' + a, t: b, w: 1 + Math.log2(1 + n), dir: true, color: 'var(--c-package)' }); }
    }
  } else if (lv.t === 'comp') {
    let files = m.files.filter((f) => f.component === lv.key && (!lang.value || f.lang === lang.value || (lang.value === 'typescript' && f.lang === 'tsx'))).sort((a, b) => b.lines - a.lines).slice(0, 220);
    const set = new Set(files.map((f) => f.path));
    for (const f of files) nodes.push({ id: 'f:' + f.path, label: f.path.split('/').pop(), r: sr(f.lines, 4, 6, 24), kind: f.test ? 'test file' : 'file', shape: f.test ? 'diamond' : 'rect', color: C.file, cycle: I.cycleFiles.has(f.path) });
    const stubs = new Map(); const stubOf = (p) => { const c = I.fileBy.get(p)?.component; return c ? 'c:' + c : null; };
    for (const f of files) for (const e of I.impOut.get(f.path) || []) {
      const t = e.t.slice(2); const cyc = I.cycleFiles.has(f.path) && I.cycleFiles.has(t);
      if (set.has(t)) links.push({ s: 'f:' + f.path, t: e.t, dir: true, dash: e.c === 'static' ? '' : '2 5', color: cyc ? 'var(--c-signal)' : null, w: e.type === 'TESTS' ? 1 : 1.6 });
      else { const sid = stubOf(t); if (sid && sid !== 'c:' + lv.key) { stubs.set(sid, true); links.push({ s: 'f:' + f.path, t: sid, dir: true, dash: '6 4' }); } }
    }
    for (const f of files) for (const e of I.impIn.get(f.path) || []) { const sid = stubOf(e.s.slice(2)); if (sid && sid !== 'c:' + lv.key && !set.has(e.s.slice(2))) { stubs.set(sid, true); links.push({ s: sid, t: 'f:' + f.path, dir: true, dash: '6 4' }); } }
    for (const sid of stubs.keys()) { const c = I.compByKey.get(sid.slice(2)); nodes.push({ id: sid, label: c ? c.name : sid, r: 14, kind: 'other component', shape: 'circle', color: C.component }); }
  } else if (lv.t === 'file') {
    const syms = (I.symsOf.get(lv.path) || []).filter((s) => s.kind !== 'impl').slice(0, 90); const set = new Set(syms.map((s) => s.id));
    for (const s of syms) nodes.push({ id: s.id, label: s.name, r: sr(s.endLine - s.line, 3, 7, 22), kind: s.kind, shape: ['class', 'interface', 'struct', 'enum', 'trait'].includes(s.kind) ? 'diamond' : 'circle', color: C.fn });
    const out = new Map();
    for (const s of syms) {
      for (const e of I.callsOut.get(s.id) || []) { const style = { dir: true, dash: e.c === 'static' ? '' : e.c === 'ambiguous' ? '8 5' : '2 5' }; if (set.has(e.t)) links.push({ s: s.id, t: e.t, ...style }); else if (out.size < 30) { out.set(e.t, 1); links.push({ s: s.id, t: e.t, ...style }); } }
      for (const e of I.callsIn.get(s.id) || []) if (!set.has(e.s) && out.size < 30) { out.set(e.s, 1); links.push({ s: e.s, t: s.id, dir: true, dash: e.c === 'static' ? '' : '2 5' }); }
    }
    for (const id of out.keys()) { const s = I.symById.get(id); if (s) nodes.push({ id, label: s.name, r: 7, kind: 'outside ' + s.kind, shape: 'circle', color: C.pkg }); }
  }
  return { nodes, links };
});
watch(level, () => { q.value = ''; isolate.value = false; });
const match = computed(() => { const s = q.value.trim().toLowerCase(); if (!s) return null; return new Set(graph.value.nodes.filter((n) => n.label.toLowerCase().includes(s)).map((n) => n.id)); });
const selId = computed(() => { const s = ui.sel; if (!s) return null; return s.type === 'component' ? 'c:' + s.id : s.type === 'file' ? 'f:' + s.id : s.id; });
const iso = computed(() => { if (!isolate.value || !selId.value) return null; const set = new Set([selId.value]); for (const l of graph.value.links) { if (l.s === selId.value) set.add(l.t); if (l.t === selId.value) set.add(l.s); } return set.size > 1 ? set : null; });
const langs = computed(() => [...new Set(model.value.files.filter((f) => level.value.t === 'comp' && f.component === level.value.key).map((f) => f.lang === 'tsx' ? 'typescript' : f.lang))]);

function onSelect(id) {
  const p = id.slice(0, 2);
  if (p === 'c:') select('component', id.slice(2)); else if (p === 'f:') select('file', id.slice(2)); else if (p === 's:') select('symbol', id);
  else if (p === 'd:') select('db', id); else if (p === 'h:') select('host', id); else if (p === 'x:') select('ext', id);
}
function onOpen(id) {
  if (id.startsWith('c:')) level.value = { t: 'comp', key: id.slice(2) };
  else if (id.startsWith('f:')) level.value = { t: 'file', path: id.slice(2) };
  else onSelect(id);
}
const crumbs = computed(() => { const lv = level.value; const c = [{ label: model.value.name, to: { t: 'comps' } }]; if (lv.t === 'comp' || lv.t === 'file') { const k = lv.t === 'comp' ? lv.key : ix.value.fileBy.get(lv.path)?.component; c.push({ label: k, to: { t: 'comp', key: k } }); } if (lv.t === 'file') c.push({ label: lv.path.split('/').pop(), to: lv }); return c; });
const empty = computed(() => !graph.value.nodes.length);
const tooBig = computed(() => level.value.t === 'comp' && model.value.files.filter((f) => f.component === level.value.key).length > 220);
</script>

<template>
  <div class="tools">
    <nav class="crumbs" aria-label="Level"><template v-for="(c, i) in crumbs" :key="i"><span v-if="i" aria-hidden="true">›</span><button @click="level = c.to" :aria-current="i === crumbs.length - 1 ? 'location' : null">{{ c.label }}</button></template></nav>
    <span style="flex:1"></span>
    <details class="tmenu" :open="!narrow"><summary class="tbtn">Search, filters, layout</summary><div class="tmenu-in">
    <input v-model="q" type="search" placeholder="Search nodes" aria-label="Search and highlight nodes" style="width:150px">
    <select v-if="level.t === 'comp'" v-model="lang" aria-label="Filter by language"><option value="">all languages</option><option v-for="l in langs" :key="l" :value="l">{{ l }}</option></select>
    <label v-if="level.t === 'comps'"><input v-model="showData" type="checkbox"> data and hosts</label>
    <label v-if="level.t === 'comps'"><input v-model="showPk" type="checkbox"> top packages</label>
    <label><input v-model="isolate" type="checkbox" :disabled="!selId"> isolate selection</label>
    <label>spread <input v-model.number="charge" type="range" min="-700" max="-60" step="20" aria-label="Layout spread"></label>
    <button class="tbtn" @click="g && g.fit()">Fit</button>
    <button class="tbtn" @click="g && g.reheat()">Re-layout</button>
    <button class="tbtn" :class="{ on: ui.legend }" @click="ui.legend = !ui.legend" :aria-pressed="ui.legend">Legend</button>
    </div></details>
  </div>
  <div class="graphwrap">
    <Graph v-if="!empty" ref="g" :nodes="graph.nodes" :links="graph.links" :selected-id="selId" :match="match" :isolate="iso" :charge="charge" :distance="dist" label="Architecture graph" @select="onSelect" @open="onOpen" />
    <p v-else class="empty" style="margin:20px">Nothing to draw at this level.</p>
    <div v-if="ui.legend" class="legend">
      <div><i style="border-color:var(--c-component);border-radius:50%"></i>component</div><div><i style="border-color:var(--c-module)"></i>file</div><div><i style="border-color:var(--c-function);border-radius:50%"></i>function · <i style="border-color:var(--c-function);transform:rotate(45deg);width:9px;height:9px"></i>type</div>
      <div><i style="border-color:var(--c-database)"></i>database (inferred)</div><div><i style="border-color:var(--c-external)"></i>external host (inferred)</div>
      <div>─── static · ╌╌╌ ambiguous · ····· guess</div><div><span style="color:var(--c-signal)">◌ dashed ring</span> = in an import cycle</div>
      <div class="muted">click: details · double-click or Enter: drill in</div>
    </div>
    <p v-if="tooBig" class="legend" style="left:auto;right:10px;bottom:10px">Showing the 220 largest files of this component. Use the Source view for the rest.</p>
  </div>
</template>

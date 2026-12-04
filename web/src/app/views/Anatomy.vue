<script setup>
// Anatomy: every function and method as a node, calls as edges. The default opens on the most connected few hundred
// so the picture is dense but readable; the sliders add or remove tissue. Edge style carries the evidence grade.
import { ref, computed } from 'vue';
import { model, ix, fmt } from '../store.js';
import { select } from '../ui.js';
import { go } from '../route.js';
import Graph from '../components/Graph.vue';

const HUES = ['--c-component', '--c-module', '--c-function', '--c-endpoint', '--c-database', '--c-external', '--c-package', '--c-signal'];
const cap = ref(260); const comp = ref(''); const tests = ref(false); const q = ref(''); const g = ref(null);
const compIdx = computed(() => new Map(model.value.components.map((c, i) => [c.key, i])));
const fileComp = computed(() => new Map(model.value.files.map((f) => [f.path, f])));
const eligible = computed(() => model.value.symbols.filter((s) => (s.kind === 'function' || s.kind === 'method') && (tests.value || !fileComp.value.get(s.file)?.test) && (!comp.value || fileComp.value.get(s.file)?.component === comp.value)));
const degrees = computed(() => {
  const ok = new Set(eligible.value.map((s) => s.id)); const deg = new Map(); const cin = new Map();
  for (const e of model.value.edges) if (e.type === 'CALLS' && e.s !== e.t && ok.has(e.s) && ok.has(e.t)) { deg.set(e.s, (deg.get(e.s) || 0) + 1); deg.set(e.t, (deg.get(e.t) || 0) + 1); cin.set(e.t, (cin.get(e.t) || 0) + 1); }
  return { deg, cin };
});
const connected = computed(() => eligible.value.filter((s) => degrees.value.deg.has(s.id)).sort((a, b) => degrees.value.deg.get(b.id) - degrees.value.deg.get(a.id)));
const maxCap = computed(() => Math.max(40, Math.min(900, connected.value.length)));
const graph = computed(() => {
  const chosen = connected.value.slice(0, Math.min(cap.value, maxCap.value)); const set = new Set(chosen.map((s) => s.id));
  const nodes = chosen.map((s) => { const c = fileComp.value.get(s.file)?.component; const i = compIdx.value.get(c) ?? 0; const fi = degrees.value.cin.get(s.id) || 0;
    return { id: s.id, label: s.name, r: Math.min(22, 4 + Math.sqrt(fi) * 3.2), kind: s.kind, shape: s.kind === 'method' ? 'diamond' : 'circle', color: `var(${HUES[i % HUES.length]})`, comp: c }; });
  const links = []; for (const e of model.value.edges) if (e.type === 'CALLS' && e.s !== e.t && set.has(e.s) && set.has(e.t)) links.push({ s: e.s, t: e.t, dir: true, w: 1, dash: e.c === 'static' ? '' : e.c === 'ambiguous' ? '8 5' : '2 5' });
  return { nodes, links };
});
const match = computed(() => { const s = q.value.trim().toLowerCase(); if (!s) return null; return new Set(graph.value.nodes.filter((n) => n.label.toLowerCase().includes(s)).map((n) => n.id)); });
const legend = computed(() => model.value.components.slice(0, 8).map((c, i) => ({ key: c.key, name: c.name, color: `var(${HUES[i]})`, n: graph.value.nodes.filter((x) => x.comp === c.key).length })).filter((x) => x.n));
const wide = typeof window !== 'undefined' && window.innerWidth > 860;
</script>
<template>
  <div class="tools">
    <strong class="mono" style="font-size:13px">ANATOMY</strong>
    <span class="mono muted" style="font-size:12px">{{ fmt(graph.nodes.length) }} of {{ fmt(connected.length) }} connected functions · {{ fmt(graph.links.length) }} calls</span>
    <span style="flex:1"></span>
    <details class="tmenu" open><summary class="tbtn">Tissue controls</summary><div class="tmenu-in">
      <input v-model="q" type="search" placeholder="Find a function" aria-label="Find and highlight a function" style="width:150px">
      <select v-model="comp" aria-label="Limit to a component"><option value="">whole repository</option><option v-for="c in model.components" :key="c.key" :value="c.key">{{ c.name }}</option></select>
      <label>nodes {{ Math.min(cap, maxCap) }} <input v-model.number="cap" type="range" min="40" :max="maxCap" step="20" aria-label="How many functions to draw"></label>
      <label><input v-model="tests" type="checkbox"> include tests</label>
      <button class="tbtn" @click="g && g.fit()">Fit</button><button class="tbtn" @click="g && g.reheat()">Re-layout</button>
    </div></details>
  </div>
  <div class="graphwrap">
    <i class="scan" aria-hidden="true"></i>
    <Graph v-if="graph.nodes.length" ref="g" :key="comp + tests" :nodes="graph.nodes" :links="graph.links" :match="match" :charge="-90" :distance="38" label="Function anatomy graph" @select="(id) => select('symbol', id)" @open="(id) => go('trace', { fn: id })" />
    <p v-else class="empty" style="margin:20px">No resolved calls between functions in this selection. Name-based resolution found nothing to connect.</p>
    <details class="legend" :open="wide"><summary class="mono" style="min-height:32px;cursor:pointer;display:flex;align-items:center">Legend</summary><div v-for="l in legend" :key="l.key"><i :style="{ borderColor: l.color, borderRadius: '50%' }"></i>{{ l.name }} <span class="muted">{{ l.n }}</span></div>
      <div>◆ method · ● function · size = how often it is called</div><div>─── static · ╌╌╌ ambiguous · ····· name match</div><div class="muted">click: details · double-click: trace a request from here</div></details>
  </div>
</template>
